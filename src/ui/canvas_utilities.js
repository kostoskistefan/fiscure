export function draw_gray_image(canvas, gray_image) {
  canvas.width = gray_image.width;
  canvas.height = gray_image.height;
  const context = canvas.getContext("2d");
  const image_data = context.createImageData(gray_image.width, gray_image.height);
  for (let pixel_index = 0; pixel_index < gray_image.data.length; pixel_index++) {
    const value = gray_image.data[pixel_index];
    image_data.data.set([value, value, value, 255], pixel_index * 4);
  }
  context.putImageData(image_data, 0, 0);
}

/** The rectangle the canvas bitmap actually occupies on screen (the element letterboxes it with object-fit: contain). */
export function get_content_rect(canvas) {
  const bounds = canvas.getBoundingClientRect();
  const scale = Math.min(bounds.width / canvas.width, bounds.height / canvas.height);
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  return { left: bounds.left + (bounds.width - width) / 2, top: bounds.top + (bounds.height - height) / 2, width, height };
}

export function to_image_coordinates(canvas, event) {
  const rect = get_content_rect(canvas);
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
}
