// The app's own picker for the policy's choice of connection kind. The library ships no picker:
// when the policy offers several alternatives for the port a link is dropped on, the view
// calls this function and waits. The answer is an option key, or undefined to cancel; the
// view aborts `signal` on Escape or a press elsewhere, and the picker then closes.
import type {
  ConnectionChooser,
  ViewHandle,
} from "@paceholder/nodeeditor-js/view";

export function choicePicker(view: ViewHandle): ConnectionChooser {
  return (request) =>
    new Promise((resolve) => {
      const menu = document.createElement("div");
      menu.className = "g-menu";
      menu.setAttribute("role", "menu");
      // Anchored in the world: it stays on the port while the view pans or zooms.
      const handle = view.overlay.attach(menu, {
        kind: "world",
        point: request.world,
      });
      let finished = false;
      const done = (key: string | undefined) => {
        if (finished) return;
        finished = true;
        handle.dispose();
        view.element.focus();
        resolve(key);
      };
      for (const option of request.options) {
        const item = document.createElement("button");
        item.type = "button";
        item.setAttribute("role", "menuitem");
        item.textContent = option.label;
        item.addEventListener("click", () => done(option.key));
        menu.append(item);
      }
      menu.addEventListener("keydown", (e) => {
        if (e.key === "Escape") done(undefined);
      });
      request.signal.addEventListener("abort", () => done(undefined));
      menu.querySelector("button")?.focus();
    });
}
