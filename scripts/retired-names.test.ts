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

/** History keeps the names it used: the changelog, archived changes and the archived baseline. */
const HISTORY =
  /^(CHANGELOG\.md|docs\/archive\/|openspec\/changes\/(archive|rename-host-model)\/)/;

describe("retired names", () => {
  it("no tracked file outside the history uses a retired name of the synced model or of the backend refusal code", () => {
    const tracked = execFileSync("git", ["ls-files", "-z"], {
      encoding: "utf8",
    })
      .split("\0")
      .filter((f) => f !== "" && !HISTORY.test(f));
    const found: string[] = [];
    for (const file of tracked) {
      let text: string;
      try {
        text = readFileSync(file, "utf8");
      } catch {
        continue; // deleted in the working tree
      }
      if (text.includes("\0")) continue;
      for (const pattern of RETIRED) {
        if (pattern.test(text)) found.push(`${file}: ${pattern.source}`);
      }
    }
    expect(found).toEqual([]);
  });
});
