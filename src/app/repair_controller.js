import {
  SYMBOL_SPECIFICATION, DEFAULT_REPAIR_SETTINGS, align_symbol, refine_corners_from_several_starts,
  warp_to_square, repair_symbol, decode_module_states, preprocess_image,
} from "../core/index.js";
import { EditHistory } from "./edit_history.js";

const CORRECTED_PIXELS_PER_MODULE = 16;

export const INITIAL_APP_STATE = Object.freeze({
  source_image: null,
  corners: null,
  corrected_image: null,
  processed_image: null,
  settings: DEFAULT_REPAIR_SETTINGS,
  repair_result: null,
  working_states: null,
  decode_outcome: null,
  has_manual_edits: false,
  can_undo: false,
  can_redo: false,
  error_message: "",
});

function summarize_decode(decoded, source) {
  if (decoded.success === false) {
    return { verified: false, source, payload_bytes: null, block_reports: decoded.block_reports, reason: decoded.reason ?? "" };
  }
  return {
    verified: true,
    source,
    payload_bytes: decoded.payload_bytes,
    unsupported_modes: decoded.unsupported_modes,
    block_reports: decoded.block_reports,
    repaired_states: decoded.repaired_states,
    corrected_codeword_count: decoded.block_reports.reduce((sum, report) => sum + report.corrected_codeword_count, 0),
  };
}

/** Coordinates the core engine and keeps application state. Knows nothing about the DOM. */
export class RepairController {
  constructor(store) {
    this.store = store;
    this.history = null;
  }

  load_image(gray_image) {
    const aligned = align_symbol(gray_image);
    const whole_image_corners = [
      { x: 0, y: 0 }, { x: gray_image.width, y: 0 }, { x: gray_image.width, y: gray_image.height }, { x: 0, y: gray_image.height },
    ];
    this.store.set_state({ source_image: gray_image, corners: aligned ? aligned.corners : whole_image_corners });
    this.recompute();
  }

  align_corners() {
    const { source_image, corners } = this.store.get_state();
    if (source_image === null) {
      return;
    }
    this.store.set_state({ corners: refine_corners_from_several_starts(source_image, corners, [0.5, 1.5]).corners });
    this.recompute();
  }

  set_corners(corners) {
    this.store.set_state({ corners });
    this.recompute();
  }

  update_settings(patch) {
    this.store.set_state({ settings: { ...this.store.get_state().settings, ...patch } });
    this.recompute();
  }

  recompute() {
    const { source_image, corners, settings } = this.store.get_state();
    if (source_image === null) {
      return;
    }
    try {
      const size = SYMBOL_SPECIFICATION.modules_per_side * CORRECTED_PIXELS_PER_MODULE;
      const corrected_image = warp_to_square(source_image, corners, size);
      const processed_image = preprocess_image(corrected_image, settings.preprocessing);
      const repair_result = repair_symbol(corrected_image, settings);
      const working_states = Uint8Array.from(repair_result.verified ? repair_result.repaired_states : repair_result.consensus_states);
      this.history = new EditHistory(working_states);
      this.store.set_state({
        corrected_image, processed_image, repair_result, working_states, has_manual_edits: false, error_message: "",
        decode_outcome: summarize_decode(decode_module_states(working_states), "automatic"),
        can_undo: false, can_redo: false,
      });
    } catch (error) {
      this.store.set_state({ error_message: error.message });
    }
  }

  paint_modules(offsets, module_state) {
    const { working_states } = this.store.get_state();
    if (working_states === null) {
      return;
    }
    const edited = Uint8Array.from(working_states);
    offsets.forEach((offset) => { edited[offset] = module_state; });
    this.history.record(edited);
    this.apply_working_states(edited);
  }

  undo() { this.apply_working_states(this.history.undo()); }

  redo() { this.apply_working_states(this.history.redo()); }

  apply_working_states(working_states) {
    this.store.set_state({
      working_states,
      has_manual_edits: true,
      decode_outcome: summarize_decode(decode_module_states(working_states), "manual edit"),
      can_undo: this.history.can_undo,
      can_redo: this.history.can_redo,
    });
  }
}
