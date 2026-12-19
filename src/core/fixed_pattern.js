import { SYMBOL_SPECIFICATION } from "./symbol_specification.js";

/**
 * Modules whose value is dictated by the standard: a solid L (left, bottom)
 * and an alternating pattern (top, right) around every data region.
 * Returns is_fixed (0/1) and expected_dark (0/1) grids, row-major.
 */
export function build_fixed_pattern(specification = SYMBOL_SPECIFICATION) {
  const side = specification.modules_per_side;
  const region_side = specification.region_data_size + 2;
  const is_fixed = new Uint8Array(side * side);
  const expected_dark = new Uint8Array(side * side);
  const set_module = (row, column, dark) => {
    is_fixed[row * side + column] = 1;
    expected_dark[row * side + column] = dark;
  };
  for (let region = 0; region < specification.regions_per_side; region++) {
    const first = region * region_side;
    const last = first + region_side - 1;
    for (let index = 0; index < side; index++) {
      set_module(index, first, 1);
      set_module(index, last, index % 2 === 1 ? 1 : 0);
      set_module(last, index, 1);
      set_module(first, index, index % 2 === 0 ? 1 : 0);
    }
  }
  return { is_fixed, expected_dark };
}
