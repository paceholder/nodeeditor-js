// The themes of the demo, one CSS class each (themes.css). "page" has no class: the view takes
// the gallery's own theme, which follows the header's Light, Dark and Auto switch.
import "./themes.css";

export type ThemeName =
  | "page"
  | "blueprint"
  | "solarized-light"
  | "solarized-dark";

export const THEME_NAMES: readonly (readonly [ThemeName, string])[] = [
  ["page", "Follow the page"],
  ["blueprint", "Blueprint"],
  ["solarized-light", "Solarized light"],
  ["solarized-dark", "Solarized dark"],
];
