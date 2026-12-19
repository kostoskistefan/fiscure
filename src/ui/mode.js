const STORAGE_KEY = "fiscure.mode";
const DEFAULT_MODE = "simple";

export function get_mode() {
  return document.documentElement.dataset.mode;
}

export function set_mode(mode) {
  document.documentElement.dataset.mode = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch (error) {
    /* storage unavailable: the choice just lasts for this visit */
  }
}

export function initialize_mode() {
  let stored = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    stored = null;
  }
  document.documentElement.dataset.mode = stored === "advanced" || stored === "simple" ? stored : DEFAULT_MODE;
}
