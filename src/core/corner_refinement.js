import { SYMBOL_SPECIFICATION } from "./symbol_specification.js";
import { build_fixed_pattern } from "./fixed_pattern.js";
import { compute_homography, apply_homography } from "./homography.js";
import { sample_bilinear } from "./gray_image.js";
import { rotate_grid } from "./module_sampler.js";

const SAMPLE_OFFSETS = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]];
const SEARCH_DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const MINIMUM_STEP_PIXELS = 0.2;
const MAXIMUM_PASSES_PER_STEP = 6;

function build_rotated_patterns(side, fixed_pattern) {
  return [0, 1, 2, 3].map((turns) => ({
    is_fixed: rotate_grid(fixed_pattern.is_fixed, side, turns),
    expected_dark: rotate_grid(fixed_pattern.expected_dark, side, turns),
  }));
}

function list_fixed_offsets(fixed_pattern) {
  const offsets = [];
  fixed_pattern.is_fixed.forEach((flag, offset) => { if (flag === 1) { offsets.push(offset); } });
  return offsets;
}

function measure_intensities(image, corners, side, fixed_offsets) {
  const square_corners = [{ x: 0, y: 0 }, { x: side, y: 0 }, { x: side, y: side }, { x: 0, y: side }];
  const homography = compute_homography(square_corners, corners);
  const intensities = new Map();
  for (const offset of fixed_offsets) {
    const center_column = (offset % side) + 0.5;
    const center_row = Math.floor(offset / side) + 0.5;
    let sum = 0;
    for (const [column_shift, row_shift] of SAMPLE_OFFSETS) {
      const source = apply_homography(homography, center_column + column_shift, center_row + row_shift);
      sum += sample_bilinear(image, source.x - 0.5, source.y - 0.5);
    }
    intensities.set(offset, sum / SAMPLE_OFFSETS.length);
  }
  return intensities;
}

function percentile(sorted_values, fraction) {
  return sorted_values[Math.min(sorted_values.length - 1, Math.floor(fraction * sorted_values.length))];
}

/** Contrast-weighted agreement with the fixed pattern; damaged modules saturate instead of dominating. */
function score_corners(image, corners, side, fixed_offsets, rotated_patterns) {
  const intensities = measure_intensities(image, corners, side, fixed_offsets);
  const sorted = [...intensities.values()].sort((first, second) => first - second);
  const dark = percentile(sorted, 0.15);
  const light = percentile(sorted, 0.85);
  const threshold = (dark + light) / 2;
  const half_range = Math.max((light - dark) / 2, 1);
  let best_score = -Infinity;
  for (const pattern of rotated_patterns) {
    let score = 0;
    for (const offset of fixed_offsets) {
      const margin = (intensities.get(offset) - threshold) / half_range;
      const clamped = Math.max(-1, Math.min(1, margin));
      score += pattern.expected_dark[offset] === 1 ? -clamped : clamped;
    }
    best_score = Math.max(best_score, score);
  }
  return best_score;
}

/**
 * Fine-tunes four corner points by maximizing agreement with the finder and
 * timing pattern, whose module positions are known. Deterministic coordinate
 * search from coarse to fine steps. Corners: top-left, top-right, bottom-right, bottom-left.
 */
export function refine_corners(image, initial_corners, options = {}) {
  const specification = options.specification ?? SYMBOL_SPECIFICATION;
  const initial_step_pitches = options.initial_step_pitches ?? 0.5;
  const side = specification.modules_per_side;
  const fixed_pattern = build_fixed_pattern(specification);
  const fixed_offsets = list_fixed_offsets(fixed_pattern);
  const rotated_patterns = build_rotated_patterns(side, fixed_pattern);
  const evaluate = (corners) => score_corners(image, corners, side, fixed_offsets, rotated_patterns);
  let corners = initial_corners.map((corner) => ({ ...corner }));
  let best_score = evaluate(corners);
  const pitch = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y) / side;
  for (let step = pitch * initial_step_pitches; step >= MINIMUM_STEP_PIXELS; step /= 2) {
    let improved = true;
    for (let pass = 0; improved && pass < MAXIMUM_PASSES_PER_STEP; pass++) {
      improved = false;
      for (let corner_index = 0; corner_index < corners.length; corner_index++) {
        for (const [direction_x, direction_y] of SEARCH_DIRECTIONS) {
          const candidate = corners.map((corner) => ({ ...corner }));
          candidate[corner_index].x += direction_x * step;
          candidate[corner_index].y += direction_y * step;
          const candidate_score = evaluate(candidate);
          if (candidate_score > best_score + 1e-9) {
            corners = candidate;
            best_score = candidate_score;
            improved = true;
          }
        }
      }
    }
  }
  return { corners, score: best_score, score_fraction: best_score / fixed_offsets.length };
}

const DEFAULT_START_STEPS_IN_PITCHES = [0.5, 1.5, 3, 4.5];

/**
 * Runs refine_corners with several initial step sizes and keeps the best fit.
 * A larger first step lets a rough detection that misses part of the symbol
 * still reach the true edge; the score tells the candidates apart.
 */
export function refine_corners_from_several_starts(image, initial_corners, start_steps = DEFAULT_START_STEPS_IN_PITCHES) {
  let best = null;
  for (const initial_step_pitches of start_steps) {
    const candidate = refine_corners(image, initial_corners, { initial_step_pitches });
    if (best === null || candidate.score > best.score) {
      best = candidate;
    }
  }
  return best;
}
