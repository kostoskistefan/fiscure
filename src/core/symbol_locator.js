import { downscale_gray_image } from "./gray_image.js";
import { build_adaptive_dark_mask } from "./thresholding.js";

const WORKING_SIDE_PIXELS = 800;
const ADAPTIVE_RADIUS_FRACTION = 0.025;
const ADAPTIVE_OFFSET = 8;
const DENSITY_RADIUS_FRACTION = 0.015;
const DENSITY_THRESHOLD_FRACTION = 0.6;
const MINIMUM_SQUARENESS = 0.7;
const MINIMUM_AREA_FRACTION = 0.004;
const ROTATION_SEARCH_DEGREES = 45;
const ROTATION_STEP_DEGREES = 0.5;
const EDGE_TRIM_FRACTION = 0.002;
const MAXIMUM_FIT_POINTS = 4000;

/** Number of dark/light changes between horizontal and vertical neighbours, per pixel. */
function build_transition_map(mask, width, height) {
  const transitions = new Float32Array(width * height);
  for (let row = 0; row < height - 1; row++) {
    for (let column = 0; column < width - 1; column++) {
      const offset = row * width + column;
      transitions[offset] = (mask[offset] ^ mask[offset + 1]) + (mask[offset] ^ mask[offset + width]);
    }
  }
  return transitions;
}

function box_average(values, width, height, radius) {
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let row = 0; row < height; row++) {
    let row_sum = 0;
    for (let column = 0; column < width; column++) {
      row_sum += values[row * width + column];
      integral[(row + 1) * (width + 1) + column + 1] = integral[row * (width + 1) + column + 1] + row_sum;
    }
  }
  const averages = new Float32Array(width * height);
  for (let row = 0; row < height; row++) {
    const top = Math.max(0, row - radius);
    const bottom = Math.min(height, row + radius + 1);
    for (let column = 0; column < width; column++) {
      const left = Math.max(0, column - radius);
      const right = Math.min(width, column + radius + 1);
      const sum = integral[bottom * (width + 1) + right] - integral[top * (width + 1) + right]
        - integral[bottom * (width + 1) + left] + integral[top * (width + 1) + left];
      averages[row * width + column] = sum / ((right - left) * (bottom - top));
    }
  }
  return averages;
}

function label_components(active, width, height) {
  const labels = new Int32Array(width * height);
  const components = [];
  const stack = [];
  for (let start = 0; start < active.length; start++) {
    if (active[start] === 0 || labels[start] > 0) {
      continue;
    }
    const label = components.length + 1;
    const members = [];
    labels[start] = label;
    stack.push(start);
    while (stack.length > 0) {
      const offset = stack.pop();
      members.push(offset);
      const column = offset % width;
      const neighbours = [
        column > 0 ? offset - 1 : -1, column < width - 1 ? offset + 1 : -1,
        offset >= width ? offset - width : -1, offset < active.length - width ? offset + width : -1,
      ];
      for (const neighbour of neighbours) {
        if (neighbour >= 0 && active[neighbour] === 1 && labels[neighbour] === 0) {
          labels[neighbour] = label;
          stack.push(neighbour);
        }
      }
    }
    components.push(members);
  }
  return components;
}

function score_component(members, width) {
  let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
  for (const offset of members) {
    const column = offset % width;
    const row = Math.floor(offset / width);
    left = Math.min(left, column); right = Math.max(right, column);
    top = Math.min(top, row); bottom = Math.max(bottom, row);
  }
  const box_width = right - left + 1;
  const box_height = bottom - top + 1;
  const fill = members.length / (box_width * box_height);
  const squareness = Math.min(box_width, box_height) / Math.max(box_width, box_height);
  return members.length * fill * squareness * squareness;
}

function percentile_of(sorted_values, fraction) {
  return sorted_values[Math.min(sorted_values.length - 1, Math.max(0, Math.floor(fraction * sorted_values.length)))];
}

function evenly_subsample(items, maximum_count) {
  const stride = Math.max(1, Math.floor(items.length / maximum_count));
  return items.filter((item, index) => index % stride === 0);
}

/** Approximate percentile of non-negative values through a fine histogram, avoiding a full sort. */
function histogram_percentile(values, fraction) {
  let maximum = 0;
  for (const value of values) {
    maximum = Math.max(maximum, value);
  }
  const bin_count = 2000;
  const histogram = new Uint32Array(bin_count);
  for (const value of values) {
    histogram[Math.min(bin_count - 1, Math.floor((value / (maximum + 1e-9)) * bin_count))]++;
  }
  let cumulative = 0;
  for (let bin = 0; bin < bin_count; bin++) {
    cumulative += histogram[bin];
    if (cumulative >= fraction * values.length) {
      return ((bin + 1) / bin_count) * maximum;
    }
  }
  return maximum;
}

/** Smallest-area rotated rectangle around the points, with a little outlier trimming. Corners clockwise from top-left. */
function fit_rotated_rectangle(points) {
  let best = null;
  for (let degrees = -ROTATION_SEARCH_DEGREES; degrees <= ROTATION_SEARCH_DEGREES; degrees += ROTATION_STEP_DEGREES) {
    const radians = (degrees * Math.PI) / 180;
    const cosine = Math.cos(radians);
    const sine = Math.sin(radians);
    const rotated_x = points.map((point) => point.x * cosine + point.y * sine).sort((first, second) => first - second);
    const rotated_y = points.map((point) => -point.x * sine + point.y * cosine).sort((first, second) => first - second);
    const minimum_x = percentile_of(rotated_x, EDGE_TRIM_FRACTION);
    const maximum_x = percentile_of(rotated_x, 1 - EDGE_TRIM_FRACTION);
    const minimum_y = percentile_of(rotated_y, EDGE_TRIM_FRACTION);
    const maximum_y = percentile_of(rotated_y, 1 - EDGE_TRIM_FRACTION);
    const area = (maximum_x - minimum_x) * (maximum_y - minimum_y);
    if (best === null || area < best.area) {
      best = { area, cosine, sine, minimum_x, maximum_x, minimum_y, maximum_y };
    }
  }
  const unrotate = (x, y) => ({ x: x * best.cosine - y * best.sine, y: x * best.sine + y * best.cosine });
  return [
    unrotate(best.minimum_x, best.minimum_y), unrotate(best.maximum_x, best.minimum_y),
    unrotate(best.maximum_x, best.maximum_y), unrotate(best.minimum_x, best.maximum_y),
  ];
}

/** Orders four corners clockwise starting from the one nearest the top-left of the image. */
function order_corners_clockwise(corners) {
  const center_x = corners.reduce((sum, corner) => sum + corner.x, 0) / 4;
  const center_y = corners.reduce((sum, corner) => sum + corner.y, 0) / 4;
  const clockwise = [...corners].sort((first, second) => Math.atan2(first.y - center_y, first.x - center_x) - Math.atan2(second.y - center_y, second.x - center_x));
  const top_left_index = clockwise.reduce((best, corner, index) => (corner.x + corner.y < clockwise[best].x + clockwise[best].y ? index : best), 0);
  return [0, 1, 2, 3].map((step) => clockwise[(top_left_index + step) % 4]);
}

/**
 * Finds the densest square-ish textured region (a Data Matrix looks like that)
 * in a photo. Returns four corners in image pixels, or null when nothing
 * plausible is found. The corners are a first guess for refine_corners.
 */
export function locate_symbol(image) {
  const { image: small, scale } = downscale_gray_image(image, WORKING_SIDE_PIXELS);
  const longest_side = Math.max(small.width, small.height);
  const dark_mask = build_adaptive_dark_mask(small, Math.max(6, Math.round(longest_side * ADAPTIVE_RADIUS_FRACTION)), ADAPTIVE_OFFSET);
  const transitions = build_transition_map(dark_mask, small.width, small.height);
  const density = box_average(transitions, small.width, small.height, Math.max(4, Math.round(longest_side * DENSITY_RADIUS_FRACTION)));
  const threshold = DENSITY_THRESHOLD_FRACTION * histogram_percentile(density, 0.995);
  const active = density.map((value) => (value > threshold ? 1 : 0));
  const minimum_area = small.width * small.height * MINIMUM_AREA_FRACTION;
  const components = label_components(active, small.width, small.height).filter((members) => members.length >= minimum_area);
  if (components.length === 0) {
    return null;
  }
  const best = components.reduce((winner, members) => (score_component(members, small.width) > score_component(winner, small.width) ? members : winner));
  const density_radius = Math.max(4, Math.round(longest_side * DENSITY_RADIUS_FRACTION));
  const core_mask = new Uint8Array(small.width * small.height);
  best.forEach((offset) => { core_mask[offset] = 1; });
  const grown_core = box_average(core_mask, small.width, small.height, density_radius);
  const candidate_offsets = [];
  for (let offset = 0; offset < dark_mask.length; offset++) {
    if (grown_core[offset] > 0 && dark_mask[offset] === 1) {
      candidate_offsets.push(offset);
    }
  }
  const dark_offsets = evenly_subsample(candidate_offsets, MAXIMUM_FIT_POINTS);
  const dark_points = dark_offsets.map((offset) => ({ x: offset % small.width, y: Math.floor(offset / small.width) }));
  if (dark_points.length < 50) {
    return null;
  }
  const corners = order_corners_clockwise(fit_rotated_rectangle(dark_points));
  const side_a = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
  const side_b = Math.hypot(corners[3].x - corners[0].x, corners[3].y - corners[0].y);
  if (Math.min(side_a, side_b) / Math.max(side_a, side_b) < MINIMUM_SQUARENESS) {
    return null;
  }
  return corners.map((corner) => ({ x: (corner.x + 0.5) / scale, y: (corner.y + 0.5) / scale }));
}
