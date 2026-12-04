let container: HTMLElement | null = null;

/**
 * Where sheets and menus mount. Popups have to leave the widget's DOM (so a
 * card's `overflow: hidden` can't clip them), but the plugin's styles only
 * apply inside `.teleicu`, so they mount into one shared `.teleicu` element
 * at the end of `<body>` instead of into `<body>` itself.
 */
export function portalContainer(): HTMLElement {
  if (!container || !container.isConnected) {
    container = document.createElement("div");
    container.className = "teleicu";
    container.dataset.teleicuPortal = "";
    document.body.appendChild(container);
  }
  return container;
}
