import { ModuleState } from "./module_state.js";
import { build_codeword_layout } from "./codeword_layout.js";
import { build_fixed_pattern } from "./fixed_pattern.js";
import {
  SYMBOL_SPECIFICATION, mapping_index_to_symbol_index, get_total_codeword_count,
} from "./symbol_specification.js";

const layout_cache = new Map();

export function get_codeword_layout(specification = SYMBOL_SPECIFICATION) {
  if (layout_cache.has(specification) === false) {
    layout_cache.set(specification, build_codeword_layout(specification.mapping_size, specification.mapping_size));
  }
  return layout_cache.get(specification);
}

function to_symbol_offset(position, specification) {
  const row = mapping_index_to_symbol_index(position.row, specification);
  const column = mapping_index_to_symbol_index(position.column, specification);
  return row * specification.modules_per_side + column;
}

/** Reads codewords from a module-state grid; UNKNOWN modules read as 0 and flag their codeword. */
export function extract_codewords(module_states, specification = SYMBOL_SPECIFICATION) {
  const layout = get_codeword_layout(specification);
  const codewords = new Uint8Array(get_total_codeword_count(specification));
  const codewords_with_unknown_modules = [];
  layout.forEach((positions, codeword_index) => {
    let value = 0;
    let has_unknown_module = false;
    for (const position of positions) {
      const state = module_states[to_symbol_offset(position, specification)];
      has_unknown_module = has_unknown_module || state === ModuleState.UNKNOWN;
      value = (value << 1) | (state === ModuleState.BLACK ? 1 : 0);
    }
    codewords[codeword_index] = value;
    if (has_unknown_module) {
      codewords_with_unknown_modules.push(codeword_index);
    }
  });
  return { codewords, codewords_with_unknown_modules };
}

/** Builds a clean symbol (finder, timing and data modules) from codewords. */
export function render_codewords(codewords, specification = SYMBOL_SPECIFICATION) {
  const { is_fixed, expected_dark } = build_fixed_pattern(specification);
  const states = new Uint8Array(specification.modules_per_side ** 2);
  for (let offset = 0; offset < states.length; offset++) {
    states[offset] = is_fixed[offset] === 1 && expected_dark[offset] === 1 ? ModuleState.BLACK : ModuleState.WHITE;
  }
  get_codeword_layout(specification).forEach((positions, codeword_index) => {
    positions.forEach((position, bit_index) => {
      const bit = (codewords[codeword_index] >> (7 - bit_index)) & 1;
      states[to_symbol_offset(position, specification)] = bit === 1 ? ModuleState.BLACK : ModuleState.WHITE;
    });
  });
  return states;
}

/** Maps every module offset to the codeword index that owns it (-1 for fixed modules). */
export function build_module_to_codeword_map(specification = SYMBOL_SPECIFICATION) {
  const map = new Int16Array(specification.modules_per_side ** 2).fill(-1);
  get_codeword_layout(specification).forEach((positions, codeword_index) => {
    positions.forEach((position) => { map[to_symbol_offset(position, specification)] = codeword_index; });
  });
  return map;
}
