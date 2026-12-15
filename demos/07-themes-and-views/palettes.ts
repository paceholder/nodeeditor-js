// Three complete looks. A theme is plain data (colours and widths), so a palette is
// just an object; a view takes it with one `view.setTheme(...)` call. "dark" is the
// library's default theme, so it is empty here.
import type { ThemeInput } from "@paceholder/nodeeditor-js/view";
import { LIGHT_EDITOR_THEME } from "../shared/scheme.js";

export type PaletteName = "light" | "dark" | "blueprint";

export const PALETTE_NAMES: readonly (readonly [PaletteName, string])[] = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["blueprint", "Blueprint"],
];

export const PALETTES: Readonly<Record<PaletteName, ThemeInput>> = {
  light: LIGHT_EDITOR_THEME,
  dark: {},
  // A custom palette: white lines on blue paper.
  blueprint: {
    backgroundColor: "#173a63",
    gridMinorColor: "#1d4472",
    gridMajorColor: "#285487",
    nodeFill: "#1b406c",
    nodeStroke: "#d6e6fa",
    textColor: "#f2f7ff",
    portFill: "#f2f7ff",
    portStroke: "#173a63",
    connectionColor: "#f2f7ff",
    selectionColor: "#ffd75e",
    groupFill: "rgba(214, 230, 250, 0.08)",
    groupStroke: "#d6e6fa",
    groupTitleColor: "#d6e6fa",
  },
};
