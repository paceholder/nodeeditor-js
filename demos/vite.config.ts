import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const src = (p: string) => here(`../src/${p}`);

// Every folder with an index.html is a page: the demos, and the README pictures' pages
// (showcase, showcase-flow), which the gallery does not list.
const pages: Record<string, string> = { index: here("index.html") };
for (const entry of readdirSync(here("."), { withFileTypes: true })) {
  const page = here(`${entry.name}/index.html`);
  if (entry.isDirectory() && existsSync(page)) pages[entry.name] = page;
}

// Gallery only: resolves the package entry points to source so edits reload at once.
export default defineConfig({
  root: here("."),
  // Relative asset URLs, so the build works from any directory of a static server.
  base: "./",
  build: {
    // The site root; `npm run demo:site` builds the other demos into folders below it.
    outDir: here("../demo-dist"),
    emptyOutDir: true,
    // Pictures ship as real static files, as a real site would serve them.
    assetsInlineLimit: 0,
    // Keep CSS light-dark() as written. Lowered for older browsers it follows only the system
    // setting, so the header's Light and Dark switch would change nothing.
    cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"],
    rollupOptions: { input: pages },
  },
  resolve: {
    alias: [
      {
        find: /^@paceholder\/nodeeditor-js\/dataflow$/,
        replacement: src("dataflow/index.ts"),
      },
      {
        find: /^@paceholder\/nodeeditor-js\/react$/,
        replacement: src("react/index.ts"),
      },
      {
        find: /^@paceholder\/nodeeditor-js\/view\/advanced$/,
        replacement: src("view/advanced.ts"),
      },
      {
        find: /^@paceholder\/nodeeditor-js\/view$/,
        replacement: src("view/index.ts"),
      },
      {
        find: /^@paceholder\/nodeeditor-js$/,
        replacement: src("core/index.ts"),
      },
    ],
  },
  server: { fs: { allow: [here("..")] } },
});
