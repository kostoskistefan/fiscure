/**
 * Samples a module grid from a square image of the symbol. For every module the
 * central window (window_fraction of the module pitch, each side of the center)
 * is inspected; the result is the fraction of dark pixels in it.
 */
export function sample_dark_fractions(dark_mask, image_size, modules_per_side, window_fraction) {
  const pitch = image_size / modules_per_side;
  const half_window = Math.max(1, Math.floor(pitch * window_fraction));
  const fractions = new Float32Array(modules_per_side * modules_per_side);
  for (let row = 0; row < modules_per_side; row++) {
    const center_y = Math.floor((row + 0.5) * pitch);
    for (let column = 0; column < modules_per_side; column++) {
      const center_x = Math.floor((column + 0.5) * pitch);
      let dark_count = 0;
      let pixel_count = 0;
      for (let y = center_y - half_window; y <= center_y + half_window; y++) {
        for (let x = center_x - half_window; x <= center_x + half_window; x++) {
          if (x >= 0 && y >= 0 && x < image_size && y < image_size) {
            dark_count += dark_mask[y * image_size + x];
            pixel_count++;
          }
        }
      }
      fractions[row * modules_per_side + column] = pixel_count > 0 ? dark_count / pixel_count : 0;
    }
  }
  return fractions;
}

/** Rotates a square grid clockwise by quarter_turns * 90 degrees. */
export function rotate_grid(values, side, quarter_turns) {
  let current = values;
  for (let turn = 0; turn < ((quarter_turns % 4) + 4) % 4; turn++) {
    const rotated = new values.constructor(values.length);
    for (let row = 0; row < side; row++) {
      for (let column = 0; column < side; column++) {
        rotated[row * side + column] = current[(side - 1 - column) * side + row];
      }
    }
    current = rotated;
  }
  return current;
}
