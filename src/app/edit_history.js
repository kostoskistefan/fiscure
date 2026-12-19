/** Undo/redo over immutable snapshots. Holds no knowledge of what a snapshot is. */
export class EditHistory {
  constructor(initial_snapshot) {
    this.current_snapshot = initial_snapshot;
    this.undo_stack = [];
    this.redo_stack = [];
  }

  record(snapshot) {
    this.undo_stack.push(this.current_snapshot);
    this.redo_stack = [];
    this.current_snapshot = snapshot;
  }

  undo() {
    if (this.undo_stack.length === 0) {
      return this.current_snapshot;
    }
    this.redo_stack.push(this.current_snapshot);
    this.current_snapshot = this.undo_stack.pop();
    return this.current_snapshot;
  }

  redo() {
    if (this.redo_stack.length === 0) {
      return this.current_snapshot;
    }
    this.undo_stack.push(this.current_snapshot);
    this.current_snapshot = this.redo_stack.pop();
    return this.current_snapshot;
  }

  get can_undo() { return this.undo_stack.length > 0; }

  get can_redo() { return this.redo_stack.length > 0; }
}
