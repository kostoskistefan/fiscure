import { rgba_to_gray_image } from "../core/index.js";

const MAXIMUM_SIDE_PIXELS = 2400;

export async function load_gray_image_from_file(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAXIMUM_SIDE_PIXELS / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return rgba_to_gray_image(context.getImageData(0, 0, width, height).data, width, height);
}
