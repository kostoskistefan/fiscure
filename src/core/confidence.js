import { ModuleState } from "./module_state.js";

/**
 * Combines module grids sampled with different settings. The settings all look
 * at the same pixels, so the votes are correlated: they measure how sensitive a
 * module is to processing choices, not how many independent witnesses agree.
 */
export function build_consensus(dark_fraction_grids) {
  const module_count = dark_fraction_grids[0].length;
  const dark_share = new Float32Array(module_count);
  const mean_dark_fraction = new Float32Array(module_count);
  for (const grid of dark_fraction_grids) {
    for (let offset = 0; offset < module_count; offset++) {
      dark_share[offset] += (grid[offset] > 0.5 ? 1 : 0) / dark_fraction_grids.length;
      mean_dark_fraction[offset] += grid[offset] / dark_fraction_grids.length;
    }
  }
  const stability = dark_share.map((share) => Math.max(share, 1 - share));
  return { dark_share, mean_dark_fraction, stability };
}

export function classify_modules(consensus, fixed_pattern, minimum_stability) {
  const states = new Uint8Array(consensus.dark_share.length);
  for (let offset = 0; offset < states.length; offset++) {
    if (fixed_pattern.is_fixed[offset] === 1) {
      states[offset] = fixed_pattern.expected_dark[offset] === 1 ? ModuleState.BLACK : ModuleState.WHITE;
    } else if (consensus.stability[offset] < minimum_stability) {
      states[offset] = ModuleState.UNKNOWN;
    } else {
      states[offset] = consensus.dark_share[offset] >= 0.5 ? ModuleState.BLACK : ModuleState.WHITE;
    }
  }
  return states;
}

/** Rows and columns where many modules are unstable: typical for stripes and dropouts. */
export function find_suspicious_lines(stability, side, stability_limit = 0.9, line_fraction_limit = 0.3) {
  const columns = [];
  const rows = [];
  for (let line = 0; line < side; line++) {
    let unstable_in_column = 0;
    let unstable_in_row = 0;
    for (let other = 0; other < side; other++) {
      unstable_in_column += stability[other * side + line] < stability_limit ? 1 : 0;
      unstable_in_row += stability[line * side + other] < stability_limit ? 1 : 0;
    }
    if (unstable_in_column / side > line_fraction_limit) {
      columns.push(line);
    }
    if (unstable_in_row / side > line_fraction_limit) {
      rows.push(line);
    }
  }
  return { columns, rows };
}
