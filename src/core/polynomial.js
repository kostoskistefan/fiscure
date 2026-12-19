import { multiply } from "./galois_field.js";

/** Polynomials are arrays of coefficients, lowest degree first. */

export function evaluate_polynomial(polynomial, point) {
  let result = 0;
  for (let degree = polynomial.length - 1; degree >= 0; degree--) {
    result = multiply(result, point) ^ polynomial[degree];
  }
  return result;
}

export function add_polynomials(left, right) {
  const sum = new Array(Math.max(left.length, right.length)).fill(0);
  left.forEach((coefficient, degree) => { sum[degree] ^= coefficient; });
  right.forEach((coefficient, degree) => { sum[degree] ^= coefficient; });
  return sum;
}

export function scale_polynomial(polynomial, scalar) {
  return polynomial.map((coefficient) => multiply(coefficient, scalar));
}

export function shift_polynomial_up(polynomial) {
  return [0, ...polynomial];
}

export function multiply_polynomials(left, right) {
  const product = new Array(left.length + right.length - 1).fill(0);
  left.forEach((left_coefficient, left_degree) => {
    right.forEach((right_coefficient, right_degree) => {
      product[left_degree + right_degree] ^= multiply(left_coefficient, right_coefficient);
    });
  });
  return product;
}

export function get_polynomial_degree(polynomial) {
  let degree = polynomial.length - 1;
  while (degree > 0 && polynomial[degree] === 0) {
    degree--;
  }
  return degree;
}
