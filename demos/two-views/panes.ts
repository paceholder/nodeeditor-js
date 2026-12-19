// The editor area split in two panes with a caption each. Plain DOM; the demo makes the
// library calls.
import "./views.css";

export interface Pane {
  /** Mount a view into this element; it has a size. */
  readonly host: HTMLElement;
  /** The small label over the view's top-left corner. */
  readonly caption: HTMLElement;
}

/** Split `editor` into two panes, side by side (stacked on a narrow screen). */
export function splitEditor(editor: HTMLElement): readonly [Pane, Pane] {
  const split = document.createElement("div");
  split.className = "t-split";
  const pane = (): Pane => {
    const box = document.createElement("div");
    box.className = "t-pane";
    const host = document.createElement("div");
    host.className = "t-host";
    const caption = document.createElement("div");
    caption.className = "t-caption";
    box.append(host, caption);
    split.append(box);
    return { host, caption };
  };
  const panes = [pane(), pane()] as const;
  editor.append(split);
  return panes;
}
