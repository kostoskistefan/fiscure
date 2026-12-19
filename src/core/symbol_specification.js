/**
 * Verified layout of the supported symbol. Other ECC200 sizes need one more
 * entry here (capacity numbers from the ISO/IEC 16022 table).
 */
export const SYMBOL_SPECIFICATION = Object.freeze({
  modules_per_side: 48,
  regions_per_side: 2,
  region_data_size: 22,
  mapping_size: 44,
  data_codeword_count: 174,
  error_correction_codeword_count: 68,
  block_count: 1,
});

export function get_error_correction_codewords_per_block(specification = SYMBOL_SPECIFICATION) {
  return specification.error_correction_codeword_count / specification.block_count;
}

export function get_total_codeword_count(specification = SYMBOL_SPECIFICATION) {
  return specification.data_codeword_count + specification.error_correction_codeword_count;
}

export function mapping_index_to_symbol_index(mapping_index, specification = SYMBOL_SPECIFICATION) {
  return mapping_index + 2 * Math.floor(mapping_index / specification.region_data_size) + 1;
}
