import { draw_gray_image, to_image_coordinates } from "./canvas_utilities.js";

export class CornerEditor {
  constructor(canvas, on_corners_committed) {
    this.canvas = canvas;
    this.on_corners_committed = on_corners_committed;
    this.corners = null;
    this.dragged_index = -1;
    this.selected_index = 0;
    this.pending_commit = null;
    this.backdrop = document.createElement("canvas");
    canvas.addEventListener("pointerdown", (event) => this.start_drag(event));
    canvas.addEventListener("pointermove", (event) => this.continue_drag(event));
    canvas.addEventListener("pointerup", () => this.end_drag());
    canvas.addEventListener("pointercancel", () => this.end_drag());
    canvas.addEventListener("keydown", (event) => this.nudge_selected(event));
  }

  nudge_selected(event) {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (direction === undefined || this.corners === null) {
      return;
    }
    event.preventDefault();
    const step = event.shiftKey ? 4 : 1;
    const corner = this.corners[this.selected_index];
    corner.x += direction[0] * step;
    corner.y += direction[1] * step;
    this.render();
    clearTimeout(this.pending_commit);
    this.pending_commit = setTimeout(() => this.on_corners_committed(this.corners.map((point) => ({ ...point }))), 250);
  }

  set_image(gray_image, corners) {
    draw_gray_image(this.backdrop, gray_image);
    this.canvas.width = gray_image.width;
    this.canvas.height = gray_image.height;
    this.corners = corners;
    this.render();
  }

  set_corners(corners) {
    this.corners = corners.map((corner) => ({ ...corner }));
    this.render();
  }

  get handle_radius() {
    return Math.max(10, this.canvas.width * 0.014);
  }

  start_drag(event) {
    if (this.corners === null) {
      return;
    }
    const point = to_image_coordinates(this.canvas, event);
    const distances = this.corners.map((corner) => Math.hypot(corner.x - point.x, corner.y - point.y));
    const nearest = distances.indexOf(Math.min(...distances));
    if (distances[nearest] < this.handle_radius * 3) {
      this.dragged_index = nearest;
      this.selected_index = nearest;
      this.canvas.focus({ preventScroll: true });
      this.canvas.setPointerCapture(event.pointerId);
    }
  }

  continue_drag(event) {
    if (this.dragged_index < 0) {
      return;
    }
    const point = to_image_coordinates(this.canvas, event);
    this.corners[this.dragged_index] = {
      x: Math.min(Math.max(point.x, 0), this.canvas.width),
      y: Math.min(Math.max(point.y, 0), this.canvas.height),
    };
    this.render();
  }

  end_drag() {
    if (this.dragged_index < 0) {
      return;
    }
    this.dragged_index = -1;
    this.on_corners_committed(this.corners.map((corner) => ({ ...corner })));
  }

  render() {
    const context = this.canvas.getContext("2d");
    context.drawImage(this.backdrop, 0, 0);
    if (this.corners === null) {
      return;
    }
    context.lineWidth = Math.max(2, this.canvas.width * 0.003);
    context.strokeStyle = "#3b6cf6";
    context.fillStyle = "rgba(59, 108, 246, 0.14)";
    context.beginPath();
    this.corners.forEach((corner, index) => (index === 0 ? context.moveTo(corner.x, corner.y) : context.lineTo(corner.x, corner.y)));
    context.closePath();
    context.fill();
    context.stroke();
    this.corners.forEach((corner, index) => {
      const is_selected = index === this.selected_index;
      context.beginPath();
      context.arc(corner.x, corner.y, this.handle_radius * (is_selected ? 1.2 : 1), 0, Math.PI * 2);
      context.fillStyle = is_selected ? "#ffffff" : "#3b6cf6";
      context.fill();
      context.lineWidth = Math.max(2, this.canvas.width * 0.003);
      context.strokeStyle = is_selected ? "#3b6cf6" : "#ffffff";
      context.stroke();
    });
  }
}
