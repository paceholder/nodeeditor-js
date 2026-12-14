// The themes of the demo. Five are CSS (themes.css, one class each); "Code" is the same
// blueprint look as a theme object, to show that the two forms paint the same.
import type { ThemeInput } from "@paceholder/nodeeditor-js/view";
import "./themes.css";

export type ThemeName =
  | "light"
  | "dark"
  | "blueprint"
  | "system"
  | "app"
  | "code";

export const THEME_NAMES: readonly (readonly [ThemeName, string])[] = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["blueprint", "Blueprint"],
  ["system", "Follows the system"],
  ["app", "The page's design system"],
  ["code", "Blueprint as a theme object"],
];

/** The blueprint look as plain data, for `theme` or `setTheme` instead of CSS. */
export const BLUEPRINT: ThemeInput = {
  backgroundColor: "#173a63",
  gridMinorColor: "#1d4472",
  gridMajorColor: "#285487",
  nodeFill: "#1b406c",
  nodeStroke: "#d6e6fa",
  textColor: "#f2f7ff",
  connectionColor: "#f2f7ff",
  selectionColor: "#ffd75e",
  iconTint: "#ffd75e",
};
