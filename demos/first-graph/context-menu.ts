// The app's own context menu. The library ships no menu: it raises "context-menu" with the target
// and positions, and this code builds a plain DOM list in the view's overlay. Every item is
// a registered command run through `view.commands`, so it matches the shortcut, says why it
// is unavailable, and undoes the same way.
import {
  COMMAND_IDS,
  type ContextMenuEvent,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";

const ON_SELECTION: readonly (readonly [string, string])[] = [
  [COMMAND_IDS.cut, "Cut"],
  [COMMAND_IDS.copy, "Copy"],
  [COMMAND_IDS.duplicate, "Duplicate"],
  [COMMAND_IDS.delete, "Delete"],
];
const ON_CANVAS: readonly (readonly [string, string])[] = [
  [COMMAND_IDS.paste, "Paste here"],
  [COMMAND_IDS.selectAll, "Select all"],
  [COMMAND_IDS.fitAll, "Fit all"],
  [COMMAND_IDS.undo, "Undo"],
  [COMMAND_IDS.redo, "Redo"],
];

export function installContextMenu(view: ViewHandle): () => void {
  const menu = document.createElement("div");
  menu.className = "g-menu";
  menu.setAttribute("role", "menu");
  let handle: ReturnType<ViewHandle["overlay"]["attach"]> | undefined;

  const close = (refocus: boolean) => {
    handle?.dispose();
    handle = undefined;
    menu.replaceChildren();
    document.removeEventListener("pointerdown", onAway, true);
    if (refocus) view.element.focus();
  };
  // Any press outside the menu closes it (and still does its own thing).
  const onAway = (e: PointerEvent) => {
    if (!menu.contains(e.target as Node)) close(false);
  };
  menu.addEventListener("keydown", (e) => {
    const items = [...menu.querySelectorAll<HTMLElement>("button:enabled")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") close(true);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else return;
    e.preventDefault();
  });

  const open = (event: ContextMenuEvent) => {
    close(false);
    const entries = event.target.kind === "canvas" ? ON_CANVAS : ON_SELECTION;
    for (const [id, label] of entries) {
      // "Paste here" pastes at the clicked point, which also works for touch.
      const args = id === COMMAND_IDS.paste ? { at: event.world } : undefined;
      const state = view.commands.availability(id, args);
      const item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.textContent = label;
      item.disabled = !state.available;
      if (!state.available) item.title = state.rejection.message;
      item.addEventListener("click", () => {
        close(true);
        view.commands.run(id, args);
      });
      menu.append(item);
    }
    // Fixed to the view at the clicked point: it stays put while the view moves.
    handle = view.overlay.attach(menu, {
      kind: "viewport",
      point: event.viewport,
    });
    document.addEventListener("pointerdown", onAway, true);
    menu.querySelector<HTMLButtonElement>("button:enabled")?.focus();
  };

  const off = view.on("context-menu", open);
  return () => {
    off();
    close(false);
  };
}
