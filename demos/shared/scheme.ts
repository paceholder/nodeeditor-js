// The page follows the system's light or dark setting. The editor's built-in theme is
// dark; LIGHT_EDITOR_THEME is plain theme data a demo passes to `view.setTheme` itself
// when the page is light, so the editor and the panel match.
import type { ThemeInput } from "@paceholder/nodeeditor-js/view";

export type Scheme = "light" | "dark";

export const LIGHT_EDITOR_THEME: ThemeInput = {
  backgroundColor: "#f7f7f8",
  gridMinorColor: "#ececef",
  gridMajorColor: "#dcdce1",
  nodeFill: "#ffffff",
  nodeStroke: "#8e8e99",
  textColor: "#1f1f24",
  portFill: "#ffffff",
  portStroke: "#5c5c66",
  connectionColor: "#2f6fbd",
  selectionColor: "#d9822b",
  groupFill: "rgba(90, 90, 110, 0.07)",
  groupStroke: "#8e8e99",
  groupTitleColor: "#45454f",
};

const query = () =>
  typeof matchMedia === "function"
    ? matchMedia("(prefers-color-scheme: light)")
    : undefined;

export function currentScheme(): Scheme {
  return query()?.matches ? "light" : "dark";
}

/** Call `onChange` whenever the system scheme changes; returns the unsubscribe function. */
export function watchScheme(onChange: (scheme: Scheme) => void): () => void {
  const media = query();
  if (!media) return () => {};
  const listener = () => onChange(currentScheme());
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
