/**
 * Notice that the page's look may have changed, so the view can read its custom properties
 * again. Signals: the system colour scheme, contrast preference and forced colours, and the
 * attributes that switch a theme on any ancestor of the view's element (a class, the inline
 * style, and the attributes that common design systems use). The view's own element is left
 * out: the view owns it and writes its cursor to its inline style. The chain of ancestors is collected again on
 * every signal and crosses a shadow root into its host. Signals in one turn make one call, so
 * the repaint that follows is in the same frame as the change on the page.
 * What cannot be noticed (a swapped stylesheet, CSS injected late) needs `refresh`.
 */
import { THEME_MEDIA } from "./css-theme.js";

const ATTRIBUTES = [
  "class",
  "style",
  "data-theme",
  "data-color-mode",
  "data-bs-theme",
  "data-mantine-color-scheme",
  "data-mode",
];

export interface CssThemeWatch {
  dispose(): void;
}

function ancestors(start: Element): Element[] {
  const out: Element[] = [];
  let node: Node | null = start;
  while (node) {
    if (node.nodeType === 1) out.push(node as Element);
    node = node.parentNode ?? (node as ShadowRoot).host ?? null;
  }
  return out;
}

export function watchCssTheme(
  root: HTMLElement,
  onSignal: () => void,
): CssThemeWatch {
  const win = root.ownerDocument.defaultView;
  let scheduled = false;
  let disposed = false;
  const signal = (): void => {
    if (scheduled || disposed) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (disposed) return;
      observe();
      onSignal();
    });
  };
  const observer = new MutationObserver(signal);
  const observe = (): void => {
    observer.disconnect();
    for (const el of ancestors(root).slice(1)) {
      observer.observe(el, { attributes: true, attributeFilter: ATTRIBUTES });
    }
  };
  observe();
  const queries = win?.matchMedia
    ? THEME_MEDIA.map((q) => win.matchMedia(q))
    : [];
  for (const q of queries) q.addEventListener("change", signal);
  return {
    dispose() {
      disposed = true;
      observer.disconnect();
      for (const q of queries) q.removeEventListener("change", signal);
    },
  };
}
