const STORAGE_KEY = "fiscure.theme";
const dark_scheme_query = window.matchMedia("(prefers-color-scheme: dark)");

function get_system_theme() {
  return dark_scheme_query.matches ? "dark" : "light";
}

function get_effective_theme() {
  return document.documentElement.dataset.theme ?? get_system_theme();
}

function store_override(theme) {
  try {
    if (theme === null) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, theme);
    }
  } catch (error) {
    /* storage unavailable: the choice just lasts for this visit */
  }
}

/** Follows the system theme until the person picks the opposite one; picking the system theme again clears the override. */
export function toggle_theme() {
  const next_theme = get_effective_theme() === "dark" ? "light" : "dark";
  if (next_theme === get_system_theme()) {
    delete document.documentElement.dataset.theme;
    store_override(null);
  } else {
    document.documentElement.dataset.theme = next_theme;
    store_override(next_theme);
  }
}

export function initialize_theme() {
  let stored = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    stored = null;
  }
  if (stored === "light" || stored === "dark") {
    document.documentElement.dataset.theme = stored;
  }
}
