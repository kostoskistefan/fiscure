import { bytes_to_hex, bytes_to_printable_preview, get_error_correction_codewords_per_block } from "../core/index.js";
import { translate } from "./i18n.js";

const escape_html = (text) => text.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);

function build_meter(corrected_count, capacity) {
  const ratio = Math.min(1, corrected_count / capacity);
  const warning_class = ratio > 0.75 ? " warn" : "";
  return `<div><div class="label">${escape_html(translate("output.meter", { used: corrected_count, capacity }))}</div>
    <div class="meter${warning_class}"><i style="width:${Math.max(2, ratio * 100)}%"></i></div></div>`;
}

function build_notices(repair_result, decode_outcome, has_manual_edits) {
  const notices = repair_result.warnings.map((code) => translate(`notice.${code}`));
  const modes = decode_outcome.unsupported_modes ?? [];
  if (modes.length > 0) {
    notices.push(translate("notice.unsupported_modes", { modes: modes.join(", ") }));
  }
  if (repair_result.suspicious_lines.columns.length > 0) {
    notices.push(translate("notice.unstable_columns", { columns: repair_result.suspicious_lines.columns.join(", ") }));
  }
  if (has_manual_edits === true) {
    notices.push(translate("notice.manual_edits"));
  }
  return notices.map((text) => `<div class="notice">${escape_html(text)}</div>`).join("");
}

function set_pill(pill, key, className) {
  pill.textContent = translate(key);
  pill.className = `pill ${className}`.trim();
}

export function render_results({ body, pill }, state) {
  const { repair_result, decode_outcome, has_manual_edits, error_message } = state;
  if (error_message.length > 0) {
    set_pill(pill, "status.error", "fail");
    body.innerHTML = `<div class="notice">${escape_html(error_message)}</div>`;
    return;
  }
  if (repair_result === null) {
    set_pill(pill, "status.waiting", "");
    body.innerHTML = `<p class="hint">${escape_html(translate("output.empty"))}</p>`;
    return;
  }
  const notices = build_notices(repair_result, decode_outcome, has_manual_edits);
  if (decode_outcome.verified === false) {
    set_pill(pill, "status.unverified", "fail");
    const reason = decode_outcome.reason ? translate(`reason.${decode_outcome.reason}`) : "";
    body.innerHTML = `<p class="simple-message simple-only">${escape_html(translate("simple.unverified"))}</p>
      <button class="button simple-only" type="button" data-action="open-advanced">${escape_html(translate("simple.open_advanced"))}</button>
      <div class="advanced-only"><p>${escape_html(translate("output.not_verified", { reason }))}</p>
      <p class="hint">${escape_html(translate("output.not_verified_hint"))}</p>${notices}</div>`;
    return;
  }
  set_pill(pill, "status.verified", "ok");
  const is_automatic = decode_outcome.source === "automatic";
  const corrected = is_automatic ? repair_result.corrected_codeword_count : decode_outcome.corrected_codeword_count;
  const bytes = decode_outcome.payload_bytes;
  const settings_metric = is_automatic ? `${repair_result.attempts_decoded}/${repair_result.attempts_total}` : translate("output.manual");
  const settings_label = is_automatic ? translate("output.settings") : translate("output.edited_matrix");
  body.innerHTML = `
    <p class="simple-message simple-only ok">${escape_html(translate("simple.verified"))}</p>
    <div class="advanced-only metric-row">
      <div class="metric"><b>${bytes.length}</b><span>${escape_html(translate("output.bytes"))}</span></div>
      <div class="metric"><b>${settings_metric}</b><span>${escape_html(settings_label)}</span></div>
      <div class="metric"><b>${repair_result.quarter_turns * 90}&deg;</b><span>${escape_html(translate("output.rotation"))}</span></div>
    </div>
    <div class="advanced-only">${build_meter(corrected, get_error_correction_codewords_per_block() / 2)}</div>
    <div class="advanced-only"><div class="label">${escape_html(translate("output.text"))}</div><div class="payload">${escape_html(bytes_to_printable_preview(bytes))}</div></div>
    <div class="advanced-only"><div class="label">${escape_html(translate("output.hex"))}</div><div class="payload">${bytes_to_hex(bytes)}</div></div>
    <div class="advanced-only">${notices}</div>`;
}
