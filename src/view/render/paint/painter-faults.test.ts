import { describe, expect, it } from "vitest";
import { createPainterFaults } from "./painter-faults.js";

describe("painter failures are remembered per entity, painter and theme", () => {
  const entry = {};
  const painter = {};
  const theme = {};

  it("knows a failure it was told about, and nothing else", () => {
    const faults = createPainterFaults();
    expect(faults.has(entry, painter, theme)).toBe(false);
    faults.add(entry, painter, theme);
    expect(faults.has(entry, painter, theme)).toBe(true);
    expect(faults.has({}, painter, theme)).toBe(false);
  });

  it("gives a replaced painter, a new theme or a changed entry a fresh try", () => {
    const faults = createPainterFaults();
    faults.add(entry, painter, theme);
    expect(faults.has(entry, {}, theme)).toBe(false);
    expect(faults.has(entry, painter, {})).toBe(false);
    expect(faults.has({}, painter, theme)).toBe(false);
  });
});
