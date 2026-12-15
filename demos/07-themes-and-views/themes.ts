// The themes of the demo, one CSS class each (themes.css).
import "./themes.css";

export type ThemeName = "light" | "dark" | "blueprint";

export const THEME_NAMES: readonly (readonly [ThemeName, string])[] = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["blueprint", "Blueprint"],
];
