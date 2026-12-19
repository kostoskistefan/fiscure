const ASCII_PAD = 129;
const LATCH_BASE256 = 231;
const FNC1 = 232;
const UPPER_SHIFT = 235;
const LATCH_NAMES = Object.freeze({ 230: "C40", 238: "X12", 239: "Text", 240: "EDIFACT" });

function derandomize_base256(randomized_value, one_based_position) {
  const pseudo_random = ((149 * one_based_position) % 255) + 1;
  const value = randomized_value - pseudo_random;
  return value >= 0 ? value : value + 256;
}

function read_base256_segment(codewords, start_index, output) {
  let index = start_index;
  const first_length_byte = derandomize_base256(codewords[index], index + 1);
  index++;
  let length = first_length_byte;
  if (first_length_byte === 0) {
    length = codewords.length - index;
  } else if (first_length_byte >= 250) {
    const second_length_byte = derandomize_base256(codewords[index], index + 1);
    index++;
    length = 250 * (first_length_byte - 249) + second_length_byte;
  }
  for (let count = 0; count < length && index < codewords.length; count++) {
    output.push(derandomize_base256(codewords[index], index + 1));
    index++;
  }
  return index;
}

/**
 * Decodes ECC200 data codewords. ASCII and Base256 are implemented; a latch to
 * C40, Text, X12 or EDIFACT stops decoding and is reported in unsupported_modes.
 */
export function decode_data_codewords(data_codewords) {
  const bytes = [];
  const unsupported_modes = [];
  let index = 0;
  while (index < data_codewords.length) {
    const codeword = data_codewords[index++];
    if (codeword >= 1 && codeword <= 128) {
      bytes.push(codeword - 1);
    } else if (codeword === ASCII_PAD) {
      break;
    } else if (codeword >= 130 && codeword <= 229) {
      const pair_value = codeword - 130;
      bytes.push(48 + Math.floor(pair_value / 10), 48 + (pair_value % 10));
    } else if (codeword === LATCH_BASE256) {
      index = read_base256_segment(data_codewords, index, bytes);
    } else if (codeword === FNC1) {
      bytes.push(29);
    } else if (codeword === UPPER_SHIFT) {
      bytes.push(data_codewords[index++] - 1 + 128);
    } else if (LATCH_NAMES[codeword]) {
      unsupported_modes.push(LATCH_NAMES[codeword]);
      break;
    } else {
      unsupported_modes.push(`codeword ${codeword}`);
      break;
    }
  }
  return { bytes: Uint8Array.from(bytes), unsupported_modes };
}
