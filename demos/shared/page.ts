// Page furniture shared by the demos: a header, the editor area on the left with a legend
// strip under it, and a side panel on the right (below the editor on a narrow screen). It knows nothing about the
// library; a demo mounts its view into `editor` and fills the panel sections it needs.
import "./page.css";
import { createSchemeSwitch } from "./scheme.js";

const REPO_TREE = "https://github.com/paceholder/nodeeditor-js/tree/main";

export interface PageOptions {
  readonly title: string;
  /** One short paragraph. Text in `backticks` is shown as a key. */
  readonly description: string;
  /** Steps to try, one sentence each. Text in `backticks` is shown as a key. */
  readonly tryThis?: readonly string[];
  /** The demo's folder, for the source link (for example "01-first-graph"). */
  readonly dir: string;
}

/** The optional panel sections, always shown in this order between "Try this" and the source link. */
export type SectionName = "settings" | "state";

const HEADINGS: Readonly<Record<SectionName, string>> = {
  settings: "Settings",
  state: "State",
};

export interface DemoPage {
  /** Mount the view into this element; it has a size. */
  readonly editor: HTMLElement;
  /** The body of a panel section; the section is shown from the first call on. */
  section(name: SectionName): HTMLElement;
  /** The legend strip under the editor; it is shown from the first call on. */
  legend(): HTMLElement;
}

/** Append `text` to `parent`, turning `backticked` parts into `<kbd>` elements. */
export function appendKeysText(parent: HTMLElement, text: string): void {
  text.split("`").forEach((part, i) => {
    if (i % 2 === 0) parent.append(part);
    else {
      const key = document.createElement("kbd");
      key.textContent = part;
      parent.append(key);
    }
  });
}

function block(className: string, heading?: string): HTMLElement {
  const section = document.createElement("section");
  section.className = className;
  if (heading !== undefined) {
    const h = document.createElement("h2");
    h.textContent = heading;
    section.append(h);
  }
  return section;
}

export function createDemoPage(
  root: HTMLElement,
  options: PageOptions,
): DemoPage {
  const page = document.createElement("div");
  page.className = "g-page";

  const header = document.createElement("header");
  header.className = "g-head";
  const home = document.createElement("a");
  home.href = "../";
  home.textContent = "Demos";
  const title = document.createElement("h1");
  title.textContent = options.title;
  header.append(home, title, createSchemeSwitch());

  const editor = document.createElement("div");
  editor.className = "g-editor";

  const panel = document.createElement("aside");
  panel.className = "g-panel";

  const about = block("g-section");
  const description = document.createElement("p");
  appendKeysText(description, options.description);
  about.append(description);
  panel.append(about);

  if (options.tryThis && options.tryThis.length > 0) {
    const tryThis = block("g-section", "Try this");
    const steps = document.createElement("ol");
    for (const step of options.tryThis) {
      const item = document.createElement("li");
      appendKeysText(item, step);
      steps.append(item);
    }
    tryThis.append(steps);
    panel.append(tryThis);
  }

  // Created in order and hidden until a demo asks for them.
  const sections = new Map<SectionName, HTMLElement>();
  for (const name of Object.keys(HEADINGS) as SectionName[]) {
    const section = block("g-section", HEADINGS[name]);
    section.hidden = true;
    const body = document.createElement("div");
    section.append(body);
    sections.set(name, body);
    panel.append(section);
  }

  const source = block("g-section g-source");
  const link = document.createElement("a");
  link.href = `${REPO_TREE}/demos/${options.dir}`;
  link.textContent = "Source of this demo on GitHub";
  source.append(link);
  panel.append(source);

  const strip = document.createElement("div");
  strip.className = "g-strip";
  strip.setAttribute("aria-label", "Legend");
  strip.hidden = true;
  const left = document.createElement("div");
  left.className = "g-left";
  left.append(editor, strip);

  const main = document.createElement("div");
  main.className = "g-main";
  main.append(left, panel);
  page.append(header, main);
  root.replaceChildren(page);

  return {
    editor,
    section(name) {
      const body = sections.get(name);
      if (!body?.parentElement) throw new Error(`no section ${name}`);
      body.parentElement.hidden = false;
      return body;
    },
    legend() {
      strip.hidden = false;
      return strip;
    },
  };
}
