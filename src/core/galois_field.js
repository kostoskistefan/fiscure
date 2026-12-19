const PRIMITIVE_POLYNOMIAL = 0x12d;
const NONZERO_ELEMENT_COUNT = 255;
const exponent_table = new Uint8Array(NONZERO_ELEMENT_COUNT * 2);
const logarithm_table = new Uint8Array(NONZERO_ELEMENT_COUNT + 1);

function build_tables() {
  let value = 1;
  for (let exponent = 0; exponent < NONZERO_ELEMENT_COUNT; exponent++) {
    exponent_table[exponent] = value;
    exponent_table[exponent + NONZERO_ELEMENT_COUNT] = value;
    logarithm_table[value] = exponent;
    value <<= 1;
    if (value > 255) {
      value ^= PRIMITIVE_POLYNOMIAL;
    }
  }
}
build_tables();

export function exponent_of(exponent) {
  const wrapped_exponent = ((exponent % NONZERO_ELEMENT_COUNT) + NONZERO_ELEMENT_COUNT) % NONZERO_ELEMENT_COUNT;
  return exponent_table[wrapped_exponent];
}

export function multiply(left, right) {
  if (left === 0 || right === 0) {
    return 0;
  }
  return exponent_table[logarithm_table[left] + logarithm_table[right]];
}

export function inverse(value) {
  if (value === 0) {
    throw new Error("Zero has no multiplicative inverse");
  }
  return exponent_table[NONZERO_ELEMENT_COUNT - logarithm_table[value]];
}

export function divide(dividend, divisor) {
  return multiply(dividend, inverse(divisor));
}
