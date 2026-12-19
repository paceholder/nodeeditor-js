// A backend context menu, as in demo 1, with one more item: "Add a step here", the demo's own
// command. Every item runs a command through `view.commands`, so a locked view greys out
// the editing items with the lock's reason and the menu needs no lock logic of its own.
import {
  COMMAND_IDS,
  type ContextMenuEvent,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";

export const ADD_STEP = "demo.addStep";

const ON_SELECTION: readonly (readonly [string, string])[] = [
  [COMMAND_IDS.duplicate, "Duplicate"],
  [COMMAND_IDS.copy, "Copy"],
  [COMMAND_IDS.cut, "Cut"],
  [COMMAND_IDS.delete, "Delete"],
];
const ON_CANVAS: readonly (readonly [string, string])[] = [
  [ADD_STEP, "Add a step here"],
  [COMMAND_IDS.paste, "Paste here"],
  [COMMAND_IDS.selectAll, "Select all"],
  [COMMAND_IDS.fitAll, "Fit all"],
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
      // Both "here" items take the clicked point.
      const args =
        id === COMMAND_IDS.paste || id === ADD_STEP
          ? { at: event.world }
          : undefined;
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
