const DESKTOP_QUERY = "(min-width: 1101px)";
const CLOSE_ANIMATION_MS = 160;
const SVG_OPEN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const CHEVRON_ICON = `${SVG_OPEN} class="icon-chevron"><path d="M6 9l6 6 6-6"/></svg>`;
const MAXIMIZE_ICON = `${SVG_OPEN} class="icon-maximize"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`;
const ARROW_ICONS = {
  previous: `${SVG_OPEN} width="22" height="22"><path d="M15 5l-7 7 7 7"/></svg>`,
  next: `${SVG_OPEN} width="22" height="22"><path d="M9 5l7 7-7 7"/></svg>`,
};

function is_advanced_mode() {
  return document.documentElement.dataset.mode === "advanced";
}

export function is_desktop_layout() {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

function can_animate() {
  const prefers_reduced_motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return is_advanced_mode() && is_desktop_layout() && prefers_reduced_motion === false;
}

function create_button(class_name, label_key, inner_html) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = class_name;
  button.innerHTML = inner_html;
  button.setAttribute("data-i18n-label", label_key);
  return button;
}

function build_tabs(node_names, open_node, close_all) {
  const tabs = document.createElement("nav");
  tabs.className = "node-tabs";
  node_names.forEach((name, index) => {
    const button = create_button("", `node.${name}`, String(index + 1));
    button.dataset.target = name;
    button.addEventListener("click", (event) => { event.stopPropagation(); open_node(name); });
    tabs.append(button);
  });
  const close_button = create_button("close", "node.close", "\u00d7");
  close_button.addEventListener("click", (event) => { event.stopPropagation(); close_all(); });
  tabs.append(close_button);
  return tabs;
}

/**
 * Opening a node (class "focused") expands it. On desktop in Advanced mode the
 * unopened nodes are small cards of a node graph and an opened node fills the
 * workspace, with arrows to step to the neighbouring nodes; on narrow screens
 * it is an accordion. While a node is closed, pointer input on it is swallowed
 * so that touching its image can still scroll the page, and only a completed
 * tap opens it. Each open emits a "node-opened" event with the node name.
 */
export function create_node_chain(chain_element) {
  const nodes = [...chain_element.querySelectorAll(".node")];
  const node_names = nodes.map((node) => node.dataset.node);
  const arrows = {
    previous: create_button("node-arrow previous", "node.previous", ARROW_ICONS.previous),
    next: create_button("node-arrow next", "node.next", ARROW_ICONS.next),
  };
  let pending_close = null;

  function show_open_state(name) {
    nodes.forEach((node) => {
      const is_open = node.dataset.node === name;
      node.classList.toggle("focused", is_open);
      node.querySelector(".node-header").setAttribute("aria-expanded", String(is_open));
    });
    const index = node_names.indexOf(name);
    if (index >= 0) {
      chain_element.dataset.open = name;
    } else {
      delete chain_element.dataset.open;
    }
    arrows.previous.disabled = index <= 0;
    arrows.next.disabled = index < 0 || index >= node_names.length - 1;
    chain_element.querySelectorAll(".node-tabs button[data-target]").forEach((button) => {
      button.classList.toggle("active", button.dataset.target === name);
    });
    chain_element.dispatchEvent(new CustomEvent("node-opened", { detail: name }));
  }

  function open_node(name) {
    if (pending_close) {
      clearTimeout(pending_close.timer);
      pending_close.node.classList.remove("closing");
      pending_close = null;
    }
    const current = nodes.find((node) => node.classList.contains("focused"));
    const is_same = Boolean(current) && current.dataset.node === name;
    const is_leaving = Boolean(current) && is_same === false;
    if (is_leaving && can_animate()) {
      current.classList.add("closing");
      pending_close = {
        node: current,
        timer: setTimeout(() => {
          current.classList.remove("closing");
          pending_close = null;
          show_open_state(name);
        }, CLOSE_ANIMATION_MS),
      };
      return;
    }
    show_open_state(name);
  }

  function close_all() {
    open_node("");
  }

  function step(direction) {
    const index = node_names.indexOf(chain_element.dataset.open);
    const target = node_names[index + direction];
    if (index >= 0 && Boolean(target)) {
      open_node(target);
    }
  }

  nodes.forEach((node) => {
    const header = node.querySelector(".node-header");
    const toggle = create_button("node-toggle", "node.toggle", CHEVRON_ICON + MAXIMIZE_ICON);
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      if (node.classList.contains("focused")) {
        close_all();
      } else {
        open_node(node.dataset.node);
      }
    });
    header.append(toggle, build_tabs(node_names, open_node, close_all));
    header.addEventListener("click", () => {
      const is_open = node.classList.contains("focused");
      if (is_open === false) {
        open_node(node.dataset.node);
      } else if (is_desktop_layout() === false) {
        close_all();
      }
    });
    header.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        header.click();
      }
    });
    node.addEventListener("pointerdown", (event) => {
      if (is_advanced_mode() && node.classList.contains("focused") === false) {
        event.stopPropagation();
      }
    }, true);
    node.addEventListener("click", (event) => {
      if (is_advanced_mode() && node.classList.contains("focused") === false) {
        event.preventDefault();
        event.stopPropagation();
        open_node(node.dataset.node);
      }
    }, true);
  });
  arrows.previous.addEventListener("click", () => step(-1));
  arrows.next.addEventListener("click", () => step(1));
  chain_element.append(arrows.previous, arrows.next);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && is_advanced_mode() && document.querySelector("dialog[open]") === null) {
      close_all();
    }
  });
  return { open_node, close_all };
}
