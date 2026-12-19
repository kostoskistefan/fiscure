import { ModuleState } from "./module_state.js";
import { SYMBOL_SPECIFICATION, get_error_correction_codewords_per_block } from "./symbol_specification.js";
import { build_block_index_lists } from "./codeword_blocks.js";
import { extract_codewords, render_codewords } from "./symbol_codec.js";
import { decode_reed_solomon_block } from "./reed_solomon.js";
import { decode_data_codewords } from "./data_decoder.js";

const PARITY_RESERVED_FOR_VERIFICATION = 20;

function limit_erasures_per_block(candidate_codewords, block_index_lists, capacity, priority_of) {
  const block_of_codeword = new Map();
  block_index_lists.forEach((indices, block_index) => indices.forEach((codeword_index) => block_of_codeword.set(codeword_index, block_index)));
  const kept_per_block = block_index_lists.map(() => []);
  const sorted_by_priority = [...candidate_codewords].sort((first, second) => priority_of(first) - priority_of(second));
  for (const codeword_index of sorted_by_priority) {
    const block_codewords = kept_per_block[block_of_codeword.get(codeword_index)];
    if (block_codewords.length < capacity) {
      block_codewords.push(codeword_index);
    }
  }
  return new Set(kept_per_block.flat());
}

/**
 * Decodes a module-state grid. UNKNOWN modules turn their codewords into
 * erasures (least stable first, capped at the per-block parity capacity).
 * module_stability is optional and only used to prioritise erasures.
 */
export function decode_module_states(module_states, options = {}) {
  const specification = options.specification ?? SYMBOL_SPECIFICATION;
  const { codewords, codewords_with_unknown_modules } = extract_codewords(module_states, specification);
  const block_index_lists = build_block_index_lists(specification);
  const parity_per_block = get_error_correction_codewords_per_block(specification);
  const module_stability = options.codeword_priority ?? (() => 0);
  const erasure_set = limit_erasures_per_block(
    codewords_with_unknown_modules, block_index_lists, parity_per_block - PARITY_RESERVED_FOR_VERIFICATION, module_stability,
  );
  const corrected_codewords = Uint8Array.from(codewords);
  const block_reports = [];
  let all_blocks_valid = true;
  block_index_lists.forEach((indices, block_index) => {
    const block_values = indices.map((codeword_index) => codewords[codeword_index]);
    const erasure_indices = [];
    indices.forEach((codeword_index, position) => {
      if (erasure_set.has(codeword_index)) {
        erasure_indices.push(position);
      }
    });
    const result = decode_reed_solomon_block(block_values, parity_per_block, erasure_indices);
    all_blocks_valid = all_blocks_valid && result.success;
    indices.forEach((codeword_index, position) => { corrected_codewords[codeword_index] = result.codewords[position]; });
    block_reports.push({
      block_index,
      success: result.success,
      erasure_count: erasure_indices.length,
      corrected_codeword_count: result.corrected_indices.length,
      false_acceptance_log2: result.false_acceptance_log2,
    });
  });
  if (all_blocks_valid === false) {
    return { success: false, block_reports, codewords: corrected_codewords };
  }
  const data_part = corrected_codewords.slice(0, specification.data_codeword_count);
  const decoded_data = decode_data_codewords(data_part);
  if (decoded_data.bytes.length === 0) {
    return { success: false, block_reports, codewords: corrected_codewords, reason: "empty_payload" };
  }
  return {
    success: true,
    block_reports,
    codewords: corrected_codewords,
    repaired_states: render_codewords(corrected_codewords, specification),
    payload_bytes: decoded_data.bytes,
    unsupported_modes: decoded_data.unsupported_modes,
  };
}

export function count_states(module_states, state) {
  let count = 0;
  for (const value of module_states) {
    count += value === state ? 1 : 0;
  }
  return count;
}

export { ModuleState };
