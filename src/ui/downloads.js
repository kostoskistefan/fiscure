import { render_matrix_image } from "../core/index.js";

const MODULE_PIXELS = 12;
const QUIET_ZONE_MODULES = 4;

function trigger_download(blob, file_name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file_name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Unknown modules are drawn mid-gray, so an unverified matrix is visibly incomplete. */
export function download_matrix_png(module_states, is_verified) {
  const image = render_matrix_image(module_states, MODULE_PIXELS, QUIET_ZONE_MODULES);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  const image_data = context.createImageData(image.width, image.height);
  image.data.forEach((value, index) => image_data.data.set([value, value, value, 255], index * 4));
  context.putImageData(image_data, 0, 0);
  const file_name = is_verified ? "fiscure-code.png" : "fiscure-code-unverified.png";
  canvas.toBlob((blob) => trigger_download(blob, file_name), "image/png");
}
