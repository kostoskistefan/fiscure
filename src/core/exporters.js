import { ModuleState } from "./module_state.js";
import { create_gray_image } from "./gray_image.js";
import { SYMBOL_SPECIFICATION, get_error_correction_codewords_per_block } from "./symbol_specification.js";

export function bytes_to_hex(bytes) {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

export function bytes_to_printable_preview(bytes) {
  return Array.from(bytes, (value) => (value >= 32 && value < 127 ? String.fromCharCode(value) : "\u00b7")).join("");
}

export function matrix_to_csv(module_states, side = SYMBOL_SPECIFICATION.modules_per_side) {
  const symbols = { [ModuleState.BLACK]: "1", [ModuleState.WHITE]: "0", [ModuleState.UNKNOWN]: "?" };
  const lines = [];
  for (let row = 0; row < side; row++) {
    lines.push(Array.from(module_states.slice(row * side, (row + 1) * side), (state) => symbols[state]).join(","));
  }
  return lines.join("\n");
}

/** Renders states to a grayscale bitmap: black 0, white 255, unknown 128. */
export function render_matrix_image(module_states, module_pixels, quiet_zone_modules, side = SYMBOL_SPECIFICATION.modules_per_side) {
  const size = (side + 2 * quiet_zone_modules) * module_pixels;
  const image = create_gray_image(size, size);
  image.data.fill(255);
  const gray_by_state = { [ModuleState.BLACK]: 0, [ModuleState.WHITE]: 255, [ModuleState.UNKNOWN]: 128 };
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      const gray = gray_by_state[module_states[row * side + column]];
      for (let y = 0; y < module_pixels; y++) {
        const start = ((row + quiet_zone_modules) * module_pixels + y) * size + (column + quiet_zone_modules) * module_pixels;
        image.data.fill(gray, start, start + module_pixels);
      }
    }
  }
  return image;
}

export function build_report(repair_result) {
  const report = {
    verified: repair_result.verified,
    verification: repair_result.verified
      ? "Reed-Solomon check passed for the whole symbol"
      : "No valid Reed-Solomon decode; repair is not verified",
    method: repair_result.method,
    warnings: repair_result.warnings,
    error_correction_capacity_codewords: get_error_correction_codewords_per_block() / 2,
  };
  if (repair_result.verified === false) {
    return report;
  }
  return {
    ...report,
    corrected_codeword_count: repair_result.corrected_codeword_count,
    settings_decoded_out_of_tried: `${repair_result.attempts_decoded} of ${repair_result.attempts_total}`,
    payload_length_bytes: repair_result.payload_bytes.length,
    payload_hex: bytes_to_hex(repair_result.payload_bytes),
    payload_preview: bytes_to_printable_preview(repair_result.payload_bytes),
    unsupported_modes: repair_result.unsupported_modes,
    matrix_csv: matrix_to_csv(repair_result.repaired_states),
  };
}
