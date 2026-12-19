import { TRANSLATIONS } from "./translations.js";

const STORAGE_KEY = "fiscure.language";
const DEFAULT_LANGUAGE = "en";
const listeners = new Set();
let current_language = DEFAULT_LANGUAGE;

function read_stored_language() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    return null;
  }
}

export function get_language() {
  return current_language;
}

export function translate(key, parameters = {}) {
  const template = TRANSLATIONS[current_language][key] ?? TRANSLATIONS.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (placeholder, name) => String(parameters[name] ?? placeholder));
}

export function apply_translations(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((node) => { node.textContent = translate(node.dataset.i18n); });
  root.querySelectorAll("[data-i18n-label]").forEach((node) => {
    const label = translate(node.dataset.i18nLabel);
    node.setAttribute("aria-label", label);
    node.title = label;
  });
  document.title = `${translate("app.name")} | ${translate("app.tagline")}`;
}

export function set_language(language) {
  current_language = language;
  document.documentElement.lang = language;
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch (error) {
    /* storage unavailable: the choice just lasts for this visit */
  }
  apply_translations();
  listeners.forEach((listener) => listener(language));
}

export function on_language_change(listener) {
  listeners.add(listener);
}

export function initialize_language() {
  const stored = read_stored_language();
  current_language = stored in TRANSLATIONS ? stored : DEFAULT_LANGUAGE;
  document.documentElement.lang = current_language;
  apply_translations();
}
