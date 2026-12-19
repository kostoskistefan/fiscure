import { ModuleState } from "./module_state.js";
import { SYMBOL_SPECIFICATION } from "./symbol_specification.js";
import { build_fixed_pattern } from "./fixed_pattern.js";
import { build_module_to_codeword_map } from "./symbol_codec.js";
import { decode_module_states } from "./matrix_decoder.js";
import { compute_otsu_threshold, build_global_dark_mask, build_adaptive_dark_mask,
  adjust_brightness_contrast, adjust_gamma, equalize_histogram } from "./thresholding.js";
import { sample_dark_fractions, rotate_grid } from "./module_sampler.js";
import { detect_quarter_turns } from "./orientation.js";
import { build_consensus, classify_modules, find_suspicious_lines } from "./confidence.js";

const range = (first, last, step) => Array.from({ length: Math.floor((last - first) / step) + 1 }, (unused, index) => first + index * step);

export const DEFAULT_REPAIR_SETTINGS = Object.freeze({
  threshold_offsets: range(-40, 60, 5),
  window_fractions: [0.15, 0.2, 0.25, 0.3, 0.35],
  adaptive_block_modules: 3,
  adaptive_offsets: [4, 8, 12],
  unknown_stability_cutoffs: [0.95, 0.9, 0.8, 0.7],
  preprocessing: { brightness: 0, contrast: 1, gamma: 1, equalize_histogram: false },
});

export function preprocess_image(image, preprocessing) {
  let result = image;
  if (preprocessing.equalize_histogram === true) {
    result = equalize_histogram(result);
  }
  const is_gamma_neutral = preprocessing.gamma === 1;
  if (is_gamma_neutral === false) {
    result = adjust_gamma(result, preprocessing.gamma);
  }
  const is_level_neutral = preprocessing.brightness === 0 && preprocessing.contrast === 1;
  if (is_level_neutral === false) {
    result = adjust_brightness_contrast(result, preprocessing.brightness, preprocessing.contrast);
  }
  return result;
}

function build_mask_providers(image, settings, side) {
  const otsu_threshold = compute_otsu_threshold(image);
  const pitch = image.width / side;
  const global_providers = settings.threshold_offsets.map((offset) => ({
    label: `global ${otsu_threshold + offset}`,
    build: () => build_global_dark_mask(image, otsu_threshold + offset),
  }));
  const block_radius = Math.round(pitch * settings.adaptive_block_modules);
  const adaptive_providers = settings.adaptive_offsets.map((offset) => ({
    label: `adaptive offset ${offset}`,
    build: () => build_adaptive_dark_mask(image, block_radius, offset),
  }));
  return { otsu_threshold, providers: [...global_providers, ...adaptive_providers] };
}

function sample_configurations(image, providers, window_fractions, side, quarter_turns) {
  const samples = [];
  for (const provider of providers) {
    const mask = provider.build();
    for (const window_fraction of window_fractions) {
      const fractions = sample_dark_fractions(mask, image.width, side, window_fraction);
      samples.push({ label: `${provider.label}, window ${window_fraction}`, fractions: rotate_grid(fractions, side, quarter_turns) });
    }
  }
  return samples;
}

function to_hard_states(dark_fractions, fixed_pattern) {
  const states = new Uint8Array(dark_fractions.length);
  for (let offset = 0; offset < states.length; offset++) {
    const is_dark = fixed_pattern.is_fixed[offset] === 1 ? fixed_pattern.expected_dark[offset] === 1 : dark_fractions[offset] > 0.5;
    states[offset] = is_dark ? ModuleState.BLACK : ModuleState.WHITE;
  }
  return states;
}

const hex_of = (bytes) => Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
const total_corrections = (decoded) => decoded.block_reports.reduce((sum, report) => sum + report.corrected_codeword_count, 0);

function run_hard_attempts(samples, fixed_pattern) {
  const decoded_attempts = [];
  for (const sample of samples) {
    const decoded = decode_module_states(to_hard_states(sample.fractions, fixed_pattern));
    if (decoded.success === true) {
      decoded_attempts.push({ label: sample.label, decoded });
    }
  }
  return decoded_attempts;
}

function build_codeword_priority(stability) {
  const module_to_codeword = build_module_to_codeword_map();
  const codeword_stability = new Map();
  module_to_codeword.forEach((codeword_index, offset) => {
    if (codeword_index >= 0) {
      codeword_stability.set(codeword_index, Math.min(codeword_stability.get(codeword_index) ?? 1, stability[offset]));
    }
  });
  return (codeword_index) => codeword_stability.get(codeword_index) ?? 1;
}

function run_erasure_attempts(consensus, fixed_pattern, cutoffs) {
  const codeword_priority = build_codeword_priority(consensus.stability);
  for (const cutoff of cutoffs) {
    const states = classify_modules(consensus, fixed_pattern, cutoff);
    const decoded = decode_module_states(states, { codeword_priority });
    if (decoded.success === true) {
      return { label: `erasure decoding, stability cutoff ${cutoff}`, decoded };
    }
  }
  return null;
}

function pick_winner(decoded_attempts) {
  const attempts_by_payload = new Map();
  for (const attempt of decoded_attempts) {
    const key = hex_of(attempt.decoded.payload_bytes);
    attempts_by_payload.set(key, [...(attempts_by_payload.get(key) ?? []), attempt]);
  }
  const groups = [...attempts_by_payload.values()].sort((first, second) => second.length - first.length);
  const best_attempt = groups[0].reduce((best, attempt) => (total_corrections(attempt.decoded) < total_corrections(best.decoded) ? attempt : best));
  return { best_attempt, distinct_payload_count: groups.length, supporting_attempts: groups[0].length };
}

/**
 * Full repair of a perspective-corrected, square grayscale image of the symbol.
 * Verification means: a Reed-Solomon check passed for the whole symbol.
 */
export function repair_symbol(corrected_image, user_settings = {}) {
  const settings = { ...DEFAULT_REPAIR_SETTINGS, ...user_settings };
  const side = SYMBOL_SPECIFICATION.modules_per_side;
  const fixed_pattern = build_fixed_pattern();
  const prepared = preprocess_image(corrected_image, settings.preprocessing);
  const { otsu_threshold, providers } = build_mask_providers(prepared, settings, side);
  const reference_fractions = sample_dark_fractions(build_global_dark_mask(prepared, otsu_threshold), prepared.width, side, 0.25);
  const orientation = detect_quarter_turns(reference_fractions, side, fixed_pattern);
  const samples = sample_configurations(prepared, providers, settings.window_fractions, side, orientation.quarter_turns);
  const consensus = build_consensus(samples.map((sample) => sample.fractions));
  const warnings = [];
  const decoded_attempts = run_hard_attempts(samples, fixed_pattern);
  let winner = null;
  let method = "";
  let supporting_attempts = 0;
  if (decoded_attempts.length > 0) {
    const picked = pick_winner(decoded_attempts);
    winner = picked.best_attempt;
    supporting_attempts = picked.supporting_attempts;
    method = "threshold sweep";
    if (picked.distinct_payload_count > 1) {
      warnings.push("conflicting_payloads");
    }
  } else {
    winner = run_erasure_attempts(consensus, fixed_pattern, settings.unknown_stability_cutoffs);
    method = "erasure decoding";
  }
  const base = {
    quarter_turns: orientation.quarter_turns,
    fixed_pattern_agreement: orientation.fixed_pattern_agreement,
    otsu_threshold,
    attempts_total: samples.length,
    attempts_decoded: decoded_attempts.length,
    consensus,
    consensus_states: classify_modules(consensus, fixed_pattern, settings.unknown_stability_cutoffs[1]),
    suspicious_lines: find_suspicious_lines(consensus.stability, side),
    warnings,
  };
  if (winner === null || winner.decoded.success === false) {
    return { ...base, verified: false, method: "none" };
  }
  return {
    ...base,
    verified: true,
    method,
    supporting_attempts,
    attempt_label: winner.label,
    block_reports: winner.decoded.block_reports,
    corrected_codeword_count: total_corrections(winner.decoded),
    payload_bytes: winner.decoded.payload_bytes,
    unsupported_modes: winner.decoded.unsupported_modes,
    repaired_states: winner.decoded.repaired_states,
    codewords: winner.decoded.codewords,
  };
}
