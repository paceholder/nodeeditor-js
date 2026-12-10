import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const GALLERY = fileURLToPath(new URL("../examples/gallery/", import.meta.url));

// Static `import ... from "x"`, `export ... from "x"`, bare `import "x"` and `import("x")`.
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'`]([^"'`]+)["'`]/g;

/** The specifiers in `text` that reach the library's source folder instead of a package entry point. */
function sourceImports(text: string): string[] {
  return [...text.matchAll(SPECIFIER)]
    .map((m) => m[1] ?? "")
    .filter((spec) => /(^|\/)src(\/|$)/.test(spec));
}

function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return codeFiles(path);
    return /\.(ts|tsx|js|mjs)$/.test(entry.name) ? [path] : [];
  });
}

describe("gallery demos use only the public package entry points", () => {
  it("a gallery file that imports from the library's source folder fails this test, named", () => {
    const offenders = codeFiles(GALLERY)
      // The Vite config maps the package entry points to source; it is not a demo.
      .filter((file) => !file.endsWith("vite.config.ts"))
      .flatMap((file) =>
        sourceImports(readFileSync(file, "utf8")).map(
          (spec) => `${relative(GALLERY, file)} imports ${spec}`,
        ),
      );
    expect(offenders).toEqual([]);
  });

  it("the check recognizes an import from the source folder and accepts a package specifier", () => {
    expect(
      sourceImports(
        'import { a } from "../../src/core/index.js";\n' +
          'const m = await import("../../../src/view/index.ts");\n' +
          'import { b } from "@paceholder/nodeeditor-js/view";\n' +
          'import "./page.css";',
      ),
    ).toEqual(["../../src/core/index.js", "../../../src/view/index.ts"]);
  });
});
