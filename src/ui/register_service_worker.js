export function register_service_worker() {
  const is_supported = "serviceWorker" in navigator;
  if (is_supported === false) {
    return;
  }
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service_worker.js").catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
  });
}
