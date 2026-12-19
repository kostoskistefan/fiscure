export function create_store(initial_state) {
  let state = initial_state;
  const listeners = new Set();
  return {
    get_state: () => state,
    set_state(patch) {
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
