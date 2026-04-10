import { createWidget } from "./chat-widget";

(function () {
  // Find the script tag to read data attributes
  const scripts = document.querySelectorAll("script[data-api]");
  const scriptTag = scripts[scripts.length - 1] as HTMLScriptElement | undefined;

  if (!scriptTag) return;

  const apiBase = scriptTag.getAttribute("data-api") ?? "";

  const accentColor = scriptTag.getAttribute("data-accent-color") || "#4A90D9";
  const position = scriptTag.getAttribute("data-position") || "bottom-right";
  const greeting =
    scriptTag.getAttribute("data-greeting") ||
    "Hey! Welcome to the DMK training assistant. Ask me anything about protocols, products, skin conditions, or DMK training materials.";
  const title = scriptTag.getAttribute("data-title") || "DMK Training Assistant";

  // Check if API is reachable before injecting widget
  fetch(`${apiBase}/api/health`)
    .then((res) => {
      if (!res.ok) return;
      return res.json();
    })
    .then((data) => {
      if (!data || data.status !== "ok") return;
      createWidget({ apiBase, accentColor, position, greeting, title });
    })
    .catch(() => {
      // Silent failure — don't inject widget if API is unreachable
    });
})();
