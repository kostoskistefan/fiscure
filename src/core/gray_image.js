/** Platform-neutral image: { width, height, data: Uint8Array } with one byte per pixel. */

export function create_gray_image(width, height, data = new Uint8Array(width * height)) {
  return { width, height, data };
}

export function rgba_to_gray_image(rgba_bytes, width, height) {
  const data = new Uint8Array(width * height);
  for (let pixel_index = 0; pixel_index < data.length; pixel_index++) {
    const offset = pixel_index * 4;
    data[pixel_index] = Math.round(0.299 * rgba_bytes[offset] + 0.587 * rgba_bytes[offset + 1] + 0.114 * rgba_bytes[offset + 2]);
  }
  return create_gray_image(width, height, data);
}

export function sample_bilinear(image, x, y) {
  const clamped_x = Math.min(Math.max(x, 0), image.width - 1);
  const clamped_y = Math.min(Math.max(y, 0), image.height - 1);
  const left = Math.floor(clamped_x);
  const top = Math.floor(clamped_y);
  const right = Math.min(left + 1, image.width - 1);
  const bottom = Math.min(top + 1, image.height - 1);
  const fraction_x = clamped_x - left;
  const fraction_y = clamped_y - top;
  const read = (column, row) => image.data[row * image.width + column];
  const upper = read(left, top) * (1 - fraction_x) + read(right, top) * fraction_x;
  const lower = read(left, bottom) * (1 - fraction_x) + read(right, bottom) * fraction_x;
  return upper * (1 - fraction_y) + lower * fraction_y;
}

/** Area-averaging downscale so that the longest side is at most maximum_side. Returns the image and the scale (output / input). */
export function downscale_gray_image(image, maximum_side) {
  const scale = Math.min(1, maximum_side / Math.max(image.width, image.height));
  if (scale === 1) {
    return { image, scale };
  }
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const output = create_gray_image(width, height);
  for (let row = 0; row < height; row++) {
    const source_top = Math.floor(row / scale);
    const source_bottom = Math.min(image.height, Math.max(source_top + 1, Math.floor((row + 1) / scale)));
    for (let column = 0; column < width; column++) {
      const source_left = Math.floor(column / scale);
      const source_right = Math.min(image.width, Math.max(source_left + 1, Math.floor((column + 1) / scale)));
      let sum = 0;
      for (let y = source_top; y < source_bottom; y++) {
        for (let x = source_left; x < source_right; x++) {
          sum += image.data[y * image.width + x];
        }
      }
      output.data[row * width + column] = Math.round(sum / ((source_bottom - source_top) * (source_right - source_left)));
    }
  }
  return { image: output, scale };
}
