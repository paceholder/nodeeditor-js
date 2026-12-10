// The gallery index: every demo of the catalog.
import { DEMOS } from "./catalog.js";
import "./shared/page.css";

const REPO = "https://github.com/paceholder/nodeeditor-js";

const app = document.getElementById("app");
if (!app) throw new Error("#app is missing");

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};

// The thumbnails made by `npm run screenshots`, as built asset URLs.
const THUMBS = import.meta.glob<string>("./thumbs/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const thumb = (dir: string, scheme: "light" | "dark") =>
  THUMBS[`./thumbs/${dir}-${scheme}.webp`];

/** One card per demo: the thumbnail for the current colour scheme, title and summary. */
function cards(
  entries: readonly { dir: string; title: string; summary: string }[],
): HTMLElement {
  const grid = el("ul");
  grid.className = "g-cards";
  for (const entry of entries) {
    const item = el("li");
    const link = el("a");
    link.href = `./${entry.dir}/`;
    const light = thumb(entry.dir, "light");
    const dark = thumb(entry.dir, "dark");
    if (light && dark) {
      const picture = el("picture");
      const source = el("source");
      source.media = "(prefers-color-scheme: dark)";
      source.srcset = dark;
      const image = el("img");
      image.src = light;
      image.alt = "";
      image.width = 480;
      image.height = 300;
      image.loading = "lazy";
      picture.append(source, image);
      link.append(picture);
    }
    link.append(el("h3", entry.title), el("p", entry.summary));
    item.append(link);
    grid.append(item);
  }
  return grid;
}

const page = el("main");
page.className = "g-index";
const lead = el(
  "p",
  "Small demos of a node editor library for the web, each about one thing, with the " +
    "code beside it. Every demo uses only the public package entry points.",
);
const built = el("p");
built.className = "g-note";
const repo = el("a", "main");
repo.href = REPO;
const npm = el("a", "npm");
npm.href = "https://www.npmjs.com/package/@paceholder/nodeeditor-js";
built.append(
  "This site is built from ",
  repo,
  ", which can be ahead of the version on ",
  npm,
  ".",
);
page.append(
  el("h1", "nodeeditor-js demos"),
  lead,
  built,
  el("h2", "Demos"),
  cards(DEMOS),
);
app.append(page);
