import { exponent_of, multiply, inverse, divide } from "./galois_field.js";
import {
  evaluate_polynomial, add_polynomials, scale_polynomial, shift_polynomial_up,
  multiply_polynomials, get_polynomial_degree,
} from "./polynomial.js";

const FIRST_GENERATOR_ROOT_EXPONENT = 1;

function build_generator_polynomial(parity_count) {
  let generator = [1];
  for (let root_index = 0; root_index < parity_count; root_index++) {
    generator = multiply_polynomials(generator, [exponent_of(FIRST_GENERATOR_ROOT_EXPONENT + root_index), 1]);
  }
  return generator;
}

export function compute_parity_codewords(data_codewords, parity_count) {
  const generator = build_generator_polynomial(parity_count);
  const parity = new Uint8Array(parity_count);
  for (const data_codeword of data_codewords) {
    const feedback = data_codeword ^ parity[0];
    for (let index = 0; index < parity_count - 1; index++) {
      parity[index] = parity[index + 1] ^ multiply(feedback, generator[parity_count - 1 - index]);
    }
    parity[parity_count - 1] = multiply(feedback, generator[0]);
  }
  return parity;
}

function compute_syndromes(block_codewords, parity_count) {
  const syndromes = [];
  for (let root_index = 0; root_index < parity_count; root_index++) {
    const root = exponent_of(FIRST_GENERATOR_ROOT_EXPONENT + root_index);
    let syndrome = 0;
    for (const codeword of block_codewords) {
      syndrome = multiply(syndrome, root) ^ codeword;
    }
    syndromes.push(syndrome);
  }
  return syndromes;
}

function build_erasure_locator(erasure_powers) {
  let locator = [1];
  for (const power of erasure_powers) {
    locator = multiply_polynomials(locator, [1, exponent_of(power)]);
  }
  return locator;
}

function find_locator_with_erasures(syndromes, parity_count, erasure_locator) {
  const erasure_count = get_polynomial_degree(erasure_locator);
  let locator = erasure_locator.slice();
  let previous = erasure_locator.slice();
  let locator_degree = erasure_count;
  for (let step = erasure_count + 1; step <= parity_count; step++) {
    let discrepancy = 0;
    for (let term_index = 0; term_index <= locator_degree; term_index++) {
      const syndrome_number = step - term_index;
      if (syndrome_number >= 1 && term_index < locator.length) {
        discrepancy ^= multiply(locator[term_index], syndromes[syndrome_number - 1]);
      }
    }
    const shifted_previous = shift_polynomial_up(previous);
    if (discrepancy === 0) {
      previous = shifted_previous;
      continue;
    }
    const updated_locator = add_polynomials(locator, scale_polynomial(shifted_previous, discrepancy));
    if (2 * locator_degree <= step + erasure_count - 1) {
      previous = scale_polynomial(locator, inverse(discrepancy));
      locator_degree = step - locator_degree + erasure_count;
    } else {
      previous = shifted_previous;
    }
    locator = updated_locator;
  }
  return locator;
}

function find_root_powers(locator, block_length) {
  const root_powers = [];
  for (let power = 0; power < block_length; power++) {
    if (evaluate_polynomial(locator, exponent_of(-power)) === 0) {
      root_powers.push(power);
    }
  }
  return root_powers;
}

function compute_error_evaluator(syndromes, locator, parity_count) {
  const product = multiply_polynomials(syndromes, locator);
  return product.slice(0, parity_count);
}

function evaluate_formal_derivative(polynomial, point) {
  let result = 0;
  for (let degree = 1; degree < polynomial.length; degree += 2) {
    let point_power = 1;
    for (let step = 0; step < degree - 1; step++) {
      point_power = multiply(point_power, point);
    }
    result ^= multiply(polynomial[degree], point_power);
  }
  return result;
}

export const MAXIMUM_FALSE_ACCEPTANCE_LOG2 = -40;

function log_base2_of_binomial(total, chosen) {
  let result = 0;
  for (let step = 1; step <= chosen; step++) {
    result += Math.log2((total - chosen + step) / step);
  }
  return result;
}

/**
 * log2 of the chance that a random block would be accepted with this many
 * erasures and corrected errors. Erasures consume parity, so a decode that uses
 * all of it proves nothing; this bound makes that visible.
 */
export function estimate_false_acceptance_log2(block_length, parity_count, erasure_count, error_count) {
  const remaining_parity = parity_count - erasure_count;
  return log_base2_of_binomial(block_length - erasure_count, error_count) + 8 * error_count - 8 * remaining_parity;
}

/**
 * Reed-Solomon decoding over GF(256) with errors and erasures.
 * block_codewords holds data followed by parity; erasure_indices are indices into it.
 * Success is only reported when all syndromes of the corrected block are zero.
 */
export function decode_reed_solomon_block(block_codewords, parity_count, erasure_indices = []) {
  const corrected = Uint8Array.from(block_codewords);
  const block_length = corrected.length;
  const failure = { success: false, codewords: corrected, corrected_indices: [] };
  const syndromes = compute_syndromes(corrected, parity_count);
  if (erasure_indices.length === 0 && syndromes.every((syndrome) => syndrome === 0)) {
    return { success: true, codewords: corrected, corrected_indices: [] };
  }
  if (erasure_indices.length > parity_count) {
    return failure;
  }
  const erasure_powers = erasure_indices.map((index) => block_length - 1 - index);
  const locator = find_locator_with_erasures(syndromes, parity_count, build_erasure_locator(erasure_powers));
  const locator_degree = get_polynomial_degree(locator);
  const root_powers = find_root_powers(locator, block_length);
  if (root_powers.length === 0 || root_powers.length < locator_degree) {
    return failure;
  }
  const evaluator = compute_error_evaluator(syndromes, locator, parity_count);
  const corrected_indices = [];
  for (const power of root_powers) {
    const locator_point = exponent_of(-power);
    const derivative_value = evaluate_formal_derivative(locator, locator_point);
    if (derivative_value === 0) {
      return failure;
    }
    const magnitude = divide(evaluate_polynomial(evaluator, locator_point), derivative_value);
    if (magnitude > 0) {
      const index = block_length - 1 - power;
      corrected[index] ^= magnitude;
      corrected_indices.push(index);
    }
  }
  const residual_syndromes = compute_syndromes(corrected, parity_count);
  const is_clean = residual_syndromes.every((syndrome) => syndrome === 0);
  const erasure_set = new Set(erasure_indices);
  const error_count = corrected_indices.filter((index) => erasure_set.has(index) === false).length;
  const false_acceptance_log2 = estimate_false_acceptance_log2(block_length, parity_count, erasure_indices.length, error_count);
  const is_convincing = false_acceptance_log2 <= MAXIMUM_FALSE_ACCEPTANCE_LOG2;
  return { success: is_clean && is_convincing, codewords: corrected, corrected_indices, false_acceptance_log2 };
}
