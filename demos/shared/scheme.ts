// The page's colour scheme: the system's (auto), or light or dark as the visitor picks in the
// header. The choice is kept in local storage, so every demo page opens with it. It is set as
// `color-scheme` on the root element, so every `light-dark()` colour of the page and of the
// editor tokens follows it; a running view notices the change of the root's style itself.
export type SchemeChoice = "auto" | "light" | "dark";

const KEY = "nodeeditor-demos:scheme";
const CHOICES: readonly (readonly [SchemeChoice, string])[] = [
  ["auto", "Auto"],
  ["light", "Light"],
  ["dark", "Dark"],
];
const listeners = new Set<() => void>();
const system = (): MediaQueryList | undefined =>
  typeof matchMedia === "function"
    ? matchMedia("(prefers-color-scheme: dark)")
    : undefined;

export function schemeChoice(): SchemeChoice {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Storage may be off; the system's scheme is used.
  }
  return stored === "light" || stored === "dark" ? stored : "auto";
}

/** The scheme in effect: the choice, or the system's for auto. */
export function resolvedScheme(): "light" | "dark" {
  const choice = schemeChoice();
  if (choice !== "auto") return choice;
  return system()?.matches ? "dark" : "light";
}

function apply(): void {
  const choice = schemeChoice();
  const root = document.documentElement;
  root.style.colorScheme = choice === "auto" ? "light dark" : choice;
  root.dataset.scheme = resolvedScheme();
  for (const f of listeners) f();
}

/** Call `f` whenever the scheme in effect may have changed; returns the unsubscribe. */
export function onSchemeChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function choose(choice: SchemeChoice): void {
  try {
    if (choice === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Not kept, but still applied to this page.
  }
  apply();
}

/** A three-way switch for a page header. */
export function createSchemeSwitch(): HTMLElement {
  const group = document.createElement("div");
  group.className = "g-scheme";
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", "Colour scheme");
  const buttons = CHOICES.map(([value, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("role", "radio");
    button.addEventListener("click", () => choose(value));
    group.append(button);
    return [value, button] as const;
  });
  const mark = (): void => {
    const current = schemeChoice();
    for (const [value, button] of buttons)
      button.setAttribute("aria-checked", String(value === current));
  };
  mark();
  onSchemeChange(mark);
  return group;
}

// Applied once on load, and again when another page changes the choice or the system does.
if (typeof document !== "undefined") {
  apply();
  system()?.addEventListener("change", apply);
  addEventListener("storage", (e) => {
    if (e.key === KEY) apply();
  });
}
