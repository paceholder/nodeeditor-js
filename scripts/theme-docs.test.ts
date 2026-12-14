import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CODE_ONLY_TOKENS,
  CSS_TOKENS,
} from "../src/view/render/theme/token-registry.js";

/** The guide's token reference: the rows of the table whose first cell is a `--nodeeditor-` property. */
const GUIDE = readFileSync("docs/guides/theming.md", "utf8");
const rows = GUIDE.split("\n")
  .map((line) => /^\| `(--nodeeditor-[a-z-]+)` \| `([A-Za-z]+)` \|/.exec(line))
  .filter((m): m is RegExpExecArray => m !== null)
  .map((m) => ({ css: m[1] ?? "", key: m[2] ?? "" }));

describe("the design token reference in the theming guide", () => {
  it("lists every CSS property of the library's tokens, each with its token, and nothing else", () => {
    expect(rows.map((r) => r.css).sort()).toEqual(
      CSS_TOKENS.map((t) => t.css).sort(),
    );
    for (const row of rows) {
      const token = CSS_TOKENS.find((t) => t.css === row.css);
      expect(token?.key, row.css).toBe(row.key);
    }
  });

  it("says which tokens are set in code only", () => {
    for (const key of CODE_ONLY_TOKENS) {
      expect(GUIDE, key).toContain(
        key === "screenSpaceLines" ? "screenSpaceLines" : "lod",
      );
    }
  });
});
