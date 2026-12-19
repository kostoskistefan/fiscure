import { create_gray_image } from "./gray_image.js";

function clamp_to_byte(value) {
  return Math.min(255, Math.max(0, Math.round(value)));
}

export function compute_histogram(image) {
  const histogram = new Uint32Array(256);
  for (const value of image.data) {
    histogram[value]++;
  }
  return histogram;
}

export function compute_otsu_threshold(image) {
  const histogram = compute_histogram(image);
  const total_pixels = image.data.length;
  let weighted_total = 0;
  histogram.forEach((count, level) => { weighted_total += level * count; });
  let background_count = 0;
  let background_sum = 0;
  let best_variance = -1;
  let best_threshold = 0;
  for (let level = 0; level < 256; level++) {
    background_count += histogram[level];
    const foreground_count = total_pixels - background_count;
    if (background_count === 0 || foreground_count === 0) {
      continue;
    }
    background_sum += level * histogram[level];
    const background_mean = background_sum / background_count;
    const foreground_mean = (weighted_total - background_sum) / foreground_count;
    const variance = background_count * foreground_count * (background_mean - foreground_mean) ** 2;
    if (variance > best_variance) {
      best_variance = variance;
      best_threshold = level;
    }
  }
  return best_threshold;
}

export function adjust_brightness_contrast(image, brightness, contrast) {
  const data = image.data.map((value) => clamp_to_byte((value - 128) * contrast + 128 + brightness));
  return create_gray_image(image.width, image.height, data);
}

export function adjust_gamma(image, gamma) {
  const lookup = Uint8Array.from({ length: 256 }, (unused, level) => clamp_to_byte(255 * (level / 255) ** (1 / gamma)));
  return create_gray_image(image.width, image.height, image.data.map((value) => lookup[value]));
}

export function equalize_histogram(image) {
  const histogram = compute_histogram(image);
  const cumulative = new Uint32Array(256);
  let running_total = 0;
  histogram.forEach((count, level) => { running_total += count; cumulative[level] = running_total; });
  const first_non_zero = cumulative.find((count) => count > 0);
  const denominator = Math.max(1, image.data.length - first_non_zero);
  const lookup = Uint8Array.from(cumulative, (count) => clamp_to_byte(((count - first_non_zero) / denominator) * 255));
  return create_gray_image(image.width, image.height, image.data.map((value) => lookup[value]));
}

/** Dark mask (1 = dark) from one global threshold. */
export function build_global_dark_mask(image, threshold) {
  return image.data.map((value) => (value < threshold ? 1 : 0));
}

/** Dark mask where a pixel is dark if it is below its local mean minus an offset. */
export function build_adaptive_dark_mask(image, block_radius, offset) {
  const { width, height, data } = image;
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let row = 0; row < height; row++) {
    let row_sum = 0;
    for (let column = 0; column < width; column++) {
      row_sum += data[row * width + column];
      integral[(row + 1) * (width + 1) + column + 1] = integral[row * (width + 1) + column + 1] + row_sum;
    }
  }
  const mask = new Uint8Array(width * height);
  for (let row = 0; row < height; row++) {
    const top = Math.max(0, row - block_radius);
    const bottom = Math.min(height, row + block_radius + 1);
    for (let column = 0; column < width; column++) {
      const left = Math.max(0, column - block_radius);
      const right = Math.min(width, column + block_radius + 1);
      const sum = integral[bottom * (width + 1) + right] - integral[top * (width + 1) + right]
        - integral[bottom * (width + 1) + left] + integral[top * (width + 1) + left];
      const local_mean = sum / ((right - left) * (bottom - top));
      mask[row * width + column] = data[row * width + column] < local_mean - offset ? 1 : 0;
    }
  }
  return mask;
}
