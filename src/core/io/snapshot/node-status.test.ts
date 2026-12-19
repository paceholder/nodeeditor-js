/**
 * A node's status in snapshots: absent, or a level (error or warning) with an optional
 * message; anything else fails at its path.
 */
import { describe, expect, it } from "vitest";
import { exportSnapshot } from "./export.js";
import { loadSnapshot } from "./load.js";
import { loadedModel, sampleSnapshot } from "./test-kit.js";

type Entry = Record<string, unknown>;

function withStatus(status: unknown): Entry {
  const s = sampleSnapshot();
  const nodes = s.nodes as Entry[];
  const first = nodes[0];
  if (first) first.status = status;
  return s;
}

describe("Node status in snapshots", () => {
  it("a status with a level and a message is saved and loaded unchanged", () => {
    const status = { level: "warning", message: "Script failed" };
    const saved = exportSnapshot(loadedModel(withStatus(status)));
    expect(saved.nodes[0]?.status).toEqual(status);
    const again = loadedModel(JSON.parse(JSON.stringify(saved)));
    expect(exportSnapshot(again).nodes[0]?.status).toEqual(status);
  });

  it("a status whose level is neither error nor warning is rejected at its path", () => {
    for (const bad of [
      "error",
      { level: "ok" },
      { level: "error", extra: 1 },
    ]) {
      const r = loadSnapshot(loadedModel(), withStatus(bad));
      expect(r.ok).toBe(false);
      if (!r.ok)
        expect(r.rejection.map((e) => e.path)).toContain("nodes[0].status");
    }
  });
});
