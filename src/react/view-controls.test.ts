import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("the React controls panel is a renderer only", () => {
  it("holds no command, lock or availability logic of its own", () => {
    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "view-controls.ts"),
      "utf8",
    );
    for (const banned of [
      "COMMAND_IDS",
      "commands.run",
      "setLocked",
      "useCommand",
      "useViewLocked",
    ]) {
      expect(source).not.toContain(banned);
    }
    expect(source).toContain("createControlsController");
  });
});
