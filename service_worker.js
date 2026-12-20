/* Fiscure service worker: precaches the whole app so it works offline.
   Bump CACHE_VERSION on every deploy and keep PRECACHE_URLS in sync with the files. */
const CACHE_VERSION = 3;
const CACHE_NAME = `fiscure-v${CACHE_VERSION}`;
const PRECACHE_URLS = [
  "./",
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "icon.svg",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "src/app/app_store.js",
  "src/app/edit_history.js",
  "src/app/repair_controller.js",
  "src/core/codeword_blocks.js",
  "src/core/codeword_layout.js",
  "src/core/confidence.js",
  "src/core/corner_refinement.js",
  "src/core/data_decoder.js",
  "src/core/exporters.js",
  "src/core/fixed_pattern.js",
  "src/core/galois_field.js",
  "src/core/gray_image.js",
  "src/core/homography.js",
  "src/core/index.js",
  "src/core/matrix_decoder.js",
  "src/core/module_sampler.js",
  "src/core/module_state.js",
  "src/core/orientation.js",
  "src/core/polynomial.js",
  "src/core/reed_solomon.js",
  "src/core/repair_pipeline.js",
  "src/core/symbol_aligner.js",
  "src/core/symbol_codec.js",
  "src/core/symbol_locator.js",
  "src/core/symbol_specification.js",
  "src/core/thresholding.js",
  "src/ui/canvas_utilities.js",
  "src/ui/corner_editor.js",
  "src/ui/downloads.js",
  "src/ui/i18n.js",
  "src/ui/image_loader.js",
  "src/ui/main.js",
  "src/ui/matrix_canvas.js",
  "src/ui/mode.js",
  "src/ui/node_chain.js",
  "src/ui/results_panel.js",
  "src/ui/theme.js",
  "src/ui/translations.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names
        .filter((name) => name.startsWith("fiscure-") && name === CACHE_NAME === false)
        .map((name) => caches.delete(name)),
    )).then(() => self.clients.claim()),
  );
});

async function serve_stale_while_revalidate(event) {
  const cache = await caches.open(CACHE_NAME);
  const cached_response = await cache.match(event.request, { ignoreSearch: true });
  const network_update = fetch(event.request)
    .then((response) => {
      if (response.ok === true) {
        cache.put(event.request, response.clone());
      }
      return response;
    })
    .catch(() => null);
  if (cached_response) {
    event.waitUntil(network_update);
    return cached_response;
  }
  const network_response = await network_update;
  if (network_response) {
    return network_response;
  }
  const offline_page = await cache.match("index.html");
  return offline_page ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const is_same_origin = new URL(event.request.url).origin === self.location.origin;
  if (event.request.method === "GET" && is_same_origin) {
    event.respondWith(serve_stale_while_revalidate(event));
  }
});
