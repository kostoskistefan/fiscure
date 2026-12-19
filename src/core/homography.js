import { create_gray_image, sample_bilinear } from "./gray_image.js";

function solve_linear_system(matrix, vector) {
  const size = vector.length;
  const augmented = matrix.map((row, row_index) => [...row, vector[row_index]]);
  for (let pivot_index = 0; pivot_index < size; pivot_index++) {
    let best_row = pivot_index;
    for (let row = pivot_index + 1; row < size; row++) {
      if (Math.abs(augmented[row][pivot_index]) > Math.abs(augmented[best_row][pivot_index])) {
        best_row = row;
      }
    }
    [augmented[pivot_index], augmented[best_row]] = [augmented[best_row], augmented[pivot_index]];
    const pivot = augmented[pivot_index][pivot_index];
    if (Math.abs(pivot) < 1e-12) {
      throw new Error("Corner points are degenerate");
    }
    for (let row = 0; row < size; row++) {
      if (row === pivot_index) {
        continue;
      }
      const factor = augmented[row][pivot_index] / pivot;
      for (let column = pivot_index; column <= size; column++) {
        augmented[row][column] -= factor * augmented[pivot_index][column];
      }
    }
  }
  return augmented.map((row, index) => row[size] / row[index]);
}

/** Solves the 3x3 homography mapping each source point onto its destination point. */
export function compute_homography(source_points, destination_points) {
  const matrix = [];
  const vector = [];
  source_points.forEach((source, index) => {
    const destination = destination_points[index];
    matrix.push([source.x, source.y, 1, 0, 0, 0, -destination.x * source.x, -destination.x * source.y]);
    vector.push(destination.x);
    matrix.push([0, 0, 0, source.x, source.y, 1, -destination.y * source.x, -destination.y * source.y]);
    vector.push(destination.y);
  });
  return [...solve_linear_system(matrix, vector), 1];
}

export function apply_homography(homography, x, y) {
  const denominator = homography[6] * x + homography[7] * y + homography[8];
  return {
    x: (homography[0] * x + homography[1] * y + homography[2]) / denominator,
    y: (homography[3] * x + homography[4] * y + homography[5]) / denominator,
  };
}

/** corners: top-left, top-right, bottom-right, bottom-left in source pixel coordinates. */
export function warp_to_square(source_image, corners, output_size) {
  const square_corners = [
    { x: 0, y: 0 }, { x: output_size, y: 0 }, { x: output_size, y: output_size }, { x: 0, y: output_size },
  ];
  const output_to_source = compute_homography(square_corners, corners);
  const output = create_gray_image(output_size, output_size);
  for (let row = 0; row < output_size; row++) {
    for (let column = 0; column < output_size; column++) {
      const source = apply_homography(output_to_source, column + 0.5, row + 0.5);
      output.data[row * output_size + column] = Math.round(sample_bilinear(source_image, source.x - 0.5, source.y - 0.5));
    }
  }
  return output;
}

/** Bounding box of the dark region, as four corners; a starting point for manual adjustment. */
export function detect_symbol_corners(image, dark_mask) {
  const column_darkness = new Float32Array(image.width);
  const row_darkness = new Float32Array(image.height);
  for (let row = 0; row < image.height; row++) {
    for (let column = 0; column < image.width; column++) {
      const is_dark = dark_mask[row * image.width + column];
      column_darkness[column] += is_dark / image.height;
      row_darkness[row] += is_dark / image.width;
    }
  }
  const minimum_darkness = 0.2;
  const first = (values) => values.findIndex((value) => value > minimum_darkness);
  const last = (values) => values.length - 1 - [...values].reverse().findIndex((value) => value > minimum_darkness);
  const left = Math.max(0, first(column_darkness));
  const right = Math.min(image.width, last(column_darkness) + 1);
  const top = Math.max(0, first(row_darkness));
  const bottom = Math.min(image.height, last(row_darkness) + 1);
  return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
}
