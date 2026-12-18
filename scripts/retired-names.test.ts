import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Names the synced model had before the rename, and the rejection code that named the backend
 * a host; built from pieces so this file has none.
 */
const RETIRED = [
  ["create", "Snapshot", "Model"],
  ["Snapshot", "Model"],
  ["push", "Snapshot"],
  ["Push", "Result"],
  ["Push", "Outcome"],
  ["Queued", "Push"],
  ["push", "Limits"],
  ["Host", "Answer"],
  ["Host", "History", "Request"],
  ["host", "-", "refused"],
  ["backend", "-", "refused"],
].map((parts) => new RegExp(`\\b${parts.join("")}\\b`));

/**
 * Port and connection names of format version 1: the port direction type and its rejection
 * code, a direction word on a port, a connection's two named ends, a placement's normal
 * vector, the old name of the port field `type` and the snapping option that `minAngle`
 * `minAngle`). Words like an undo direction, a zoom direction or an anchor's normal stay, so
 * the patterns match only the old shapes. Built from pieces so this file has none.
 */
const RETIRED_PORT_SHAPES = [
  `\\b${"Port"}${"Direction"}\\b`,
  `\\b${"direction"}-${"mismatch"}\\b`,
  `\\b${"direction"}"?\\s*:\\s*"(${"input"}|${"output"}|${"undirected"})"`,
  `\\.(${"from"}|${"to"})\\.(node|port)\\b`,
  `\\b(${"from"}|${"to"})"?\\s*:\\s*\\{\\s*"?node\\b`,
  `placement\\??\\.${"normal"}\\b`,
  `"${"normal"}"\\s*:\\s*\\{\\s*"x"`,
  `\\b${"type"}${"Key"}\\b`,
  `\\b${"direction"}s"?\\??\\s*:`,
].map((source) => new RegExp(source));

/** History keeps the names it used: the changelog, archived changes and the archived baseline. */
const HISTORY =
  /^(CHANGELOG\.md|docs\/archive\/|openspec\/changes\/(archive|rename-host-model|port-signature)\/)/;

/**
 * Files that name the old port and connection keys on purpose: the errors for them and their
 * tests, and the main connection-policy spec, which keeps the old port field until the
 * port-signature change is archived into it.
 */
const OLD_KEY_ERRORS = new Set([
  "docs/reference/format.md",
  "openspec/specs/connection-policy/spec.md",
  "src/core/io/snapshot/parse-entries.ts",
  "src/core/io/snapshot/format-version.test.ts",
  "src/core/io/snapshot/validate-shape.test.ts",
  "src/core/io/fragment/fragment-version.test.ts",
  "src/core/placement-values.test.ts",
]);

function trackedOutsideHistory(): string[] {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter((f) => f !== "" && !HISTORY.test(f));
}

/** The file's text, or undefined when it is deleted in the working tree or binary. */
function readText(file: string): string | undefined {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  return text.includes("\0") ? undefined : text;
}

describe("retired names", () => {
  it("no tracked file outside the history uses a retired name of the synced model or of the backend refusal code", () => {
    const found: string[] = [];
    for (const file of trackedOutsideHistory()) {
      const text = readText(file);
      if (text === undefined) continue;
      for (const pattern of RETIRED) {
        if (pattern.test(text)) found.push(`${file}: ${pattern.source}`);
      }
    }
    expect(found).toEqual([]);
  });

  it("no tracked file outside the history uses the port direction, its rejection code, a connection's from and to, a placement's normal, the old port type field or the old snapping directions", () => {
    const found: string[] = [];
    for (const file of trackedOutsideHistory()) {
      if (OLD_KEY_ERRORS.has(file)) continue;
      const text = readText(file);
      if (text === undefined) continue;
      for (const pattern of RETIRED_PORT_SHAPES) {
        if (pattern.test(text)) found.push(`${file}: ${pattern.source}`);
      }
    }
    expect(found).toEqual([]);
  });
});
