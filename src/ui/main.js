import { ModuleState, DEFAULT_REPAIR_SETTINGS, build_global_dark_mask, create_gray_image, render_matrix_image } from "../core/index.js";
import { create_store } from "../app/app_store.js";
import { RepairController, INITIAL_APP_STATE } from "../app/repair_controller.js";
import { draw_gray_image } from "./canvas_utilities.js";
import { load_gray_image_from_file } from "./image_loader.js";
import { CornerEditor } from "./corner_editor.js";
import { MatrixCanvas } from "./matrix_canvas.js";
import { render_results } from "./results_panel.js";
import { download_matrix_png } from "./downloads.js";
import { initialize_language, set_language, get_language, translate, on_language_change } from "./i18n.js";
import { initialize_theme, toggle_theme } from "./theme.js";
import { initialize_mode, set_mode, get_mode } from "./mode.js";
import { create_node_chain } from "./node_chain.js";
import { register_service_worker } from "./register_service_worker.js";

const element = (identifier) => document.getElementById(identifier);
const store = create_store(INITIAL_APP_STATE);
const controller = new RepairController(store);
const state_keys = { [ModuleState.BLACK]: "state.black", [ModuleState.WHITE]: "state.white", [ModuleState.UNKNOWN]: "state.unknown" };
const chain = create_node_chain(element("chain"));
const OUTPUT_MODULE_PIXELS = 14;
const OUTPUT_QUIET_ZONE_MODULES = 4;

const corner_editor = new CornerEditor(element("source_canvas"), (corners) => controller.set_corners(corners));
const matrix_canvas = new MatrixCanvas(element("matrix_canvas"), {
  on_paint_stroke: (offsets, tool) => controller.paint_modules(offsets, tool),
  on_hover: show_inspector,
});

function set_node_status(name, status) {
  document.querySelector(`[data-node="${name}"]`).dataset.status = status;
}

function show_inspector(offset) {
  const { working_states, repair_result } = store.get_state();
  if (offset === null || working_states === null) {
    element("inspector").textContent = translate("matrix.inspector_idle");
    return;
  }
  const side = Math.sqrt(working_states.length);
  const { stability, mean_dark_fraction } = repair_result.consensus;
  element("inspector").textContent = translate("matrix.inspector_cell", {
    row: Math.floor(offset / side),
    column: offset % side,
    state: translate(state_keys[working_states[offset]]),
    stability: (stability[offset] * 100).toFixed(0),
    coverage: (mean_dark_fraction[offset] * 100).toFixed(0),
  });
}

function draw_corrected_view(state) {
  const canvas = element("corrected_canvas");
  draw_gray_image(canvas, state.corrected_image);
  element("rotation_info").textContent = translate("perspective.rotation", { degrees: state.repair_result.quarter_turns * 90 });
  if (element("show_grid").checked === false) {
    return;
  }
  const context = canvas.getContext("2d");
  const pitch = canvas.width / 48;
  context.strokeStyle = "rgba(59, 108, 246, 0.75)";
  context.lineWidth = 1;
  context.beginPath();
  for (let line = 0; line <= 48; line++) {
    context.moveTo(line * pitch, 0); context.lineTo(line * pitch, canvas.height);
    context.moveTo(0, line * pitch); context.lineTo(canvas.width, line * pitch);
  }
  context.stroke();
}

function draw_processed_view(state) {
  const canvas = element("processed_canvas");
  if (element("show_binary").checked === false) {
    draw_gray_image(canvas, state.processed_image);
    return;
  }
  const mask = build_global_dark_mask(state.processed_image, state.repair_result.otsu_threshold);
  const binary = create_gray_image(state.processed_image.width, state.processed_image.height, mask.map((is_dark) => (is_dark === 1 ? 0 : 255)));
  draw_gray_image(canvas, binary);
}

function draw_output_view(state) {
  const canvas = element("output_canvas");
  if (state.working_states === null) {
    canvas.hidden = true;
    return;
  }
  const is_verified = Boolean(state.decode_outcome) && state.decode_outcome.verified === true;
  const states = is_verified ? state.decode_outcome.repaired_states : state.working_states;
  canvas.hidden = false;
  draw_gray_image(canvas, render_matrix_image(states, OUTPUT_MODULE_PIXELS, OUTPUT_QUIET_ZONE_MODULES));
}

function update_node_statuses(state) {
  const loaded = Boolean(state.source_image);
  const verified = Boolean(state.decode_outcome) && state.decode_outcome.verified === true;
  set_node_status("input", loaded ? "ok" : "idle");
  set_node_status("perspective", state.corrected_image ? "ok" : "idle");
  set_node_status("processing", state.processed_image ? "ok" : "idle");
  const decode_status = Boolean(state.decode_outcome) === false ? "idle" : verified ? "ok" : "warn";
  set_node_status("matrix", decode_status);
  set_node_status("output", state.error_message.length > 0 ? "error" : decode_status);
}

function render(state) {
  element("chain").dataset.empty = String(state.source_image === null);
  update_node_statuses(state);
  if (state.source_image === null) {
    element("output_canvas").hidden = true;
  }
  render_results({ body: element("result_body"), pill: element("status_pill") }, state);
  if (state.source_image === null) {
    return;
  }
  element("dropzone").classList.add("hidden");
  element("align_button").disabled = false;
  if (state.corners && corner_editor.dragged_index < 0) {
    corner_editor.set_corners(state.corners);
  }
  if (state.corrected_image) {
    draw_corrected_view(state);
    draw_processed_view(state);
  }
  if (state.repair_result) {
    matrix_canvas.set_data(state.working_states, state.repair_result.consensus.stability);
  }
  draw_output_view(state);
  element("undo_button").disabled = state.can_undo === false;
  element("redo_button").disabled = state.can_redo === false;
  element("download_button").disabled = state.working_states === null;
}

async function handle_file(file) {
  if (file === undefined || file.type.startsWith("image/") === false) {
    return;
  }
  try {
    const gray_image = await load_gray_image_from_file(file);
    corner_editor.set_image(gray_image, null);
    controller.load_image(gray_image);
    chain.close_all();
  } catch (error) {
    store.set_state({ error_message: translate("error.image_read", { message: error.message }) });
  }
}

function request_download() {
  const { decode_outcome, working_states } = store.get_state();
  const is_verified = decode_outcome.verified === true;
  if (is_verified) {
    download_matrix_png(decode_outcome.repaired_states, true);
    return;
  }
  const dialog = element("warning_dialog");
  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "confirm") {
      download_matrix_png(working_states, false);
    }
  }, { once: true });
  dialog.showModal();
}

function debounce(callback, delay) {
  let timer = null;
  return (...parameters) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...parameters), delay);
  };
}

function read_settings_from_controls() {
  const half_range = Number(element("sweep_range").value);
  const step = DEFAULT_REPAIR_SETTINGS.threshold_offsets[1] - DEFAULT_REPAIR_SETTINGS.threshold_offsets[0];
  const threshold_offsets = [];
  for (let offset = -half_range; offset <= half_range; offset += step) {
    threshold_offsets.push(offset);
  }
  return {
    threshold_offsets,
    preprocessing: {
      brightness: Number(element("brightness").value),
      contrast: Number(element("contrast").value),
      gamma: Number(element("gamma").value),
      equalize_histogram: element("equalize").checked,
    },
  };
}

function show_slider_values() {
  element("brightness_output").textContent = element("brightness").value;
  element("contrast_output").textContent = Number(element("contrast").value).toFixed(2);
  element("gamma_output").textContent = Number(element("gamma").value).toFixed(2);
  element("sweep_output").textContent = element("sweep_range").value;
}

function wire_input() {
  const dropzone = element("dropzone");
  element("file_input").addEventListener("change", (event) => handle_file(event.target.files[0]));
  element("choose_button").addEventListener("click", () => element("file_input").click());
  element("align_button").addEventListener("click", () => controller.align_corners());
  ["dragenter", "dragover"].forEach((name) => document.addEventListener(name, (event) => { event.preventDefault(); dropzone.classList.add("dragging"); }));
  ["dragleave", "drop"].forEach((name) => document.addEventListener(name, (event) => { event.preventDefault(); dropzone.classList.remove("dragging"); }));
  document.addEventListener("drop", (event) => handle_file(event.dataTransfer.files[0]));
}

function refresh_edit_button() {
  const is_editing = matrix_canvas.editing === true;
  element("edit_button").textContent = translate(is_editing ? "matrix.done" : "matrix.edit");
  element("edit_button").classList.toggle("active", is_editing);
}

function set_editing(is_editing) {
  matrix_canvas.editing = is_editing;
  element("matrix_canvas").classList.toggle("editing", is_editing);
  document.querySelector('[data-node="matrix"]').dataset.editing = String(is_editing);
  refresh_edit_button();
}

function wire_matrix_tools() {
  element("edit_button").addEventListener("click", () => set_editing(matrix_canvas.editing === false));
  element("chain").addEventListener("node-opened", (event) => {
    const is_matrix = event.detail === "matrix";
    if (is_matrix === false) {
      set_editing(false);
    }
  });
  element("show_confidence").addEventListener("change", (event) => { matrix_canvas.show_confidence = event.target.checked; matrix_canvas.render(); });
  element("tool_group").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button === null) {
      return;
    }
    matrix_canvas.tool = Number(button.dataset.tool);
    element("tool_group").querySelectorAll("button").forEach((other) => other.classList.toggle("active", other === button));
  });
  element("undo_button").addEventListener("click", () => controller.undo());
  element("redo_button").addEventListener("click", () => controller.redo());
  document.addEventListener("keydown", (event) => {
    const is_modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (is_modifier && key === "z") { event.preventDefault(); event.shiftKey ? controller.redo() : controller.undo(); }
    if (is_modifier && key === "y") { event.preventDefault(); controller.redo(); }
  });
}


function wire_processing() {
  const apply_settings = debounce(() => controller.update_settings(read_settings_from_controls()), 200);
  ["brightness", "contrast", "gamma", "sweep_range"].forEach((identifier) => element(identifier).addEventListener("input", () => { show_slider_values(); apply_settings(); }));
  ["brightness", "contrast", "gamma", "sweep_range"].forEach((identifier) => element(identifier).addEventListener("dblclick", () => {
    element(identifier).value = element(identifier).defaultValue;
    show_slider_values();
    apply_settings();
  }));
  element("reset_processing_button").addEventListener("click", () => {
    ["brightness", "contrast", "gamma", "sweep_range"].forEach((identifier) => { element(identifier).value = element(identifier).defaultValue; });
    element("equalize").checked = false;
    show_slider_values();
    controller.update_settings(read_settings_from_controls());
  });
  element("equalize").addEventListener("change", apply_settings);
  element("show_binary").addEventListener("change", () => store.get_state().processed_image && draw_processed_view(store.get_state()));
  element("show_grid").addEventListener("change", () => store.get_state().corrected_image && draw_corrected_view(store.get_state()));
}

function show_mode_buttons() {
  element("mode_switch").querySelectorAll("button").forEach((button) => button.classList.toggle("active", button.dataset.mode === get_mode()));
}

function wire_mode() {
  element("mode_switch").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button === null) {
      return;
    }
    set_mode(button.dataset.mode);
    show_mode_buttons();
  });
  element("result_body").addEventListener("click", (event) => {
    if (event.target.closest('[data-action="open-advanced"]')) {
      set_mode("advanced");
      show_mode_buttons();
      chain.open_node("matrix");
    }
  });
}

function wire_chrome() {
  element("theme_button").addEventListener("click", toggle_theme);
  element("language_button").addEventListener("click", () => set_language(get_language() === "mk" ? "en" : "mk"));
  element("download_button").addEventListener("click", request_download);
  on_language_change((language) => {
    element("language_button").textContent = language === "mk" ? "EN" : "МК";
    show_inspector(null);
    render(store.get_state());
  });
}

chain.close_all();
element("chain").dataset.empty = "true";
initialize_theme();
initialize_mode();
initialize_language();
show_mode_buttons();
element("language_button").textContent = get_language() === "mk" ? "EN" : "МК";
show_inspector(null);
show_slider_values();
set_editing(false);
store.subscribe(render);
wire_input();
wire_matrix_tools();
wire_processing();
wire_mode();
wire_chrome();
render(store.get_state());
register_service_worker();
