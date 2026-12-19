import { ModuleState, SYMBOL_SPECIFICATION } from "../core/index.js";
import { get_content_rect } from "./canvas_utilities.js";

const CELL_PIXELS = 14;
const SIDE = SYMBOL_SPECIFICATION.modules_per_side;
const PAPER = "#ffffff";
const INK = "#0b0d12";
const UNSTABLE_LIMIT = 0.9;

export class MatrixCanvas {
  constructor(canvas, { on_paint_stroke, on_hover }) {
    this.canvas = canvas;
    this.on_paint_stroke = on_paint_stroke;
    this.on_hover = on_hover;
    this.states = null;
    this.stability = null;
    this.show_confidence = true;
    this.editing = false;
    this.tool = ModuleState.BLACK;
    this.stroke_offsets = null;
    canvas.width = SIDE * CELL_PIXELS;
    canvas.height = SIDE * CELL_PIXELS;
    canvas.addEventListener("pointerdown", (event) => this.start_stroke(event));
    canvas.addEventListener("pointermove", (event) => this.move_over(event));
    canvas.addEventListener("pointerup", () => this.end_stroke());
    canvas.addEventListener("pointerleave", () => this.on_hover(null));
  }

  set_data(states, stability) {
    this.states = states;
    this.stability = stability;
    this.render();
  }

  offset_from_event(event) {
    const bounds = get_content_rect(this.canvas);
    const column = Math.floor(((event.clientX - bounds.left) / bounds.width) * SIDE);
    const row = Math.floor(((event.clientY - bounds.top) / bounds.height) * SIDE);
    const is_inside = row >= 0 && row < SIDE && column >= 0 && column < SIDE;
    return is_inside ? row * SIDE + column : -1;
  }

  start_stroke(event) {
    if (this.states === null || this.editing === false) {
      return;
    }
    this.canvas.setPointerCapture(event.pointerId);
    this.stroke_offsets = new Set();
    this.paint_preview(this.offset_from_event(event));
  }

  move_over(event) {
    const offset = this.offset_from_event(event);
    this.on_hover(offset >= 0 ? offset : null);
    if (this.stroke_offsets instanceof Set) {
      this.paint_preview(offset);
    }
  }

  paint_preview(offset) {
    if (offset < 0 || this.stroke_offsets.has(offset)) {
      return;
    }
    this.stroke_offsets.add(offset);
    this.draw_cell(offset, this.tool, 1);
  }

  end_stroke() {
    if (this.stroke_offsets === null) {
      return;
    }
    const offsets = [...this.stroke_offsets];
    this.stroke_offsets = null;
    if (offsets.length > 0) {
      this.on_paint_stroke(offsets, this.tool);
    }
  }

  draw_cell(offset, state, stability_value) {
    const context = this.canvas.getContext("2d");
    const x = (offset % SIDE) * CELL_PIXELS;
    const y = Math.floor(offset / SIDE) * CELL_PIXELS;
    context.fillStyle = state === ModuleState.BLACK ? INK : PAPER;
    context.fillRect(x, y, CELL_PIXELS, CELL_PIXELS);
    if (state === ModuleState.UNKNOWN) {
      context.fillStyle = "rgba(59, 108, 246, 0.5)";
      context.fillRect(x, y, CELL_PIXELS, CELL_PIXELS);
      context.fillStyle = "#1a2a66";
      context.fillRect(x + CELL_PIXELS / 2 - 1, y + 3, 2, CELL_PIXELS - 6);
    }
    const has_stability = this.stability instanceof Float32Array;
    const is_unstable = this.show_confidence === true && has_stability && stability_value < UNSTABLE_LIMIT;
    if (is_unstable) {
      context.strokeStyle = "#e39a14";
      context.lineWidth = 2;
      context.strokeRect(x + 1.5, y + 1.5, CELL_PIXELS - 3, CELL_PIXELS - 3);
    }
  }

  render() {
    if (this.states === null) {
      return;
    }
    for (let offset = 0; offset < this.states.length; offset++) {
      this.draw_cell(offset, this.states[offset], this.stability === null ? 1 : this.stability[offset]);
    }
  }
}
