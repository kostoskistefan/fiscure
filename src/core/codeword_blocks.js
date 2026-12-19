import { SYMBOL_SPECIFICATION, get_error_correction_codewords_per_block } from "./symbol_specification.js";

/**
 * Interleaving: data codeword i belongs to block (i mod block_count); parity
 * codeword j (counted from the first parity codeword) to block (j mod block_count).
 * Returns, per block, the global codeword indices ordered data first, then parity.
 */
export function build_block_index_lists(specification = SYMBOL_SPECIFICATION) {
  const parity_per_block = get_error_correction_codewords_per_block(specification);
  const blocks = [];
  for (let block_index = 0; block_index < specification.block_count; block_index++) {
    const indices = [];
    for (let index = block_index; index < specification.data_codeword_count; index += specification.block_count) {
      indices.push(index);
    }
    for (let parity_index = 0; parity_index < parity_per_block; parity_index++) {
      indices.push(specification.data_codeword_count + block_index + parity_index * specification.block_count);
    }
    blocks.push(indices);
  }
  return blocks;
}
