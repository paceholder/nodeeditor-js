import { describe, expect, it } from "vitest";
import { createGeometryScene, nodeId, portId } from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { fakeContext, testFrame } from "../../../test-support.js";
import { createPortGlyphPainter } from "../../presets/port-glyph-painter.js";
import { createPainterRegistries } from "../../registries/painters.js";
import { DEFAULT_THEME, mergeTheme } from "../../theme/tokens.js";
import { paintHeldPairs } from "./held-pairs.js";
import type { CandidateState, HeldPair } from "./preview-types.js";

const PICK = "#0000ff";
const ERROR = "#ff0000";
const THEME = mergeTheme(DEFAULT_THEME, {
  selectionColor: PICK,
  errorColor: ERROR,
});

const pair = (
  state: CandidateState,
  reason?: string,
  at = { x: 20, y: 0 },
): HeldPair => ({
  moving: { node: nodeId("a"), port: portId("aR") },
  target: { node: nodeId("b"), port: portId("bL") },
  position: at,
  evaluation: { state, reason, code: undefined, occupiedMark: false },
});

function paint(
  pairs: readonly HeldPair[],
  confirmed = false,
  custom = false,
  progress?: number,
  overrides: Record<string, object> = {},
) {
  const model = buildModel([twoPortNode("a", 0, 0), twoPortNode("b", 40, 0)]);
  const painters = createPainterRegistries();
  const glyphs: { id: string; connected: boolean; fill: string }[] = [];
  painters.portGlyphs.replace("k", createPortGlyphPainter());
  if (custom)
    painters.portGlyphs.replace("k", {
      paint: (_c, i) =>
        void glyphs.push({
          id: i.port.id,
          connected: i.connected,
          fill: i.style.portFill,
        }),
    });
  const { ctx, methods, calls } = fakeContext();
  (ctx as unknown as { measureText: unknown }).measureText = () => ({
    width: 60,
  });
  paintHeldPairs(
    ctx,
    { reader: model.reader, scene: createGeometryScene(model), painters },
    testFrame(
      { zoom: 1, panX: 400, panY: 300 },
      mergeTheme(THEME, { portOverrides: overrides }),
    ),
    { pairs, confirmed, ...(progress === undefined ? {} : { progress }) },
  );
  const named = (name: string) => methods.filter((m) => m.name === name);
  return {
    glyphs,
    calls,
    texts: named("fillText").map((m) => m.args[0]),
    boxes: named("roundRect").map(
      (m) => m.args as [number, number, number, number],
    ),
    radii: named("arc").map((m) => m.args[2] as number),
    sweeps: named("arc").map(
      (m) => ((m.args[4] as number) - (m.args[3] as number)) / (2 * Math.PI),
    ),
    dashes: named("setLineDash").map((m) => m.args[0] as number[]),
    dashed: named("setLineDash").some((m) => (m.args[0] as []).length > 0),
    lines: named("bezierCurveTo").length,
    strokes: calls.filter((c) => c.startsWith("strokeStyle=")),
    fills: calls.filter((c) => c.startsWith("fillStyle=")),
    scales: named("scale").map((m) => m.args[0]),
  };
}

describe("distinct target states of held pairs", () => {
  it("accepted, pending, rejected and confirmed pairs look different, and not by colour alone", () => {
    const accepted = paint([pair("compatible")]);
    const pending = paint([pair("pending")]);
    const rejected = paint([pair("incompatible", "Wrong type")]);
    const confirmed = paint([pair("compatible")], true);

    expect(accepted.texts).toEqual([]);
    expect(accepted.dashed).toBe(false);
    expect(accepted.strokes).toEqual([`strokeStyle=${PICK}`]);

    expect(pending.texts).toEqual(["Checking…"]);
    expect(pending.dashed).toBe(true);

    expect(rejected.texts).toEqual(["Can’t connect", "Wrong type"]);
    expect(rejected.dashed).toBe(false);
    expect(rejected.strokes).toContain(`strokeStyle=${ERROR}`);

    // Both ports again, filled in the selection colour and one step larger than a port.
    expect(confirmed.texts).toEqual([]);
    expect(confirmed.fills).toContain(`fillStyle=${PICK}`);
    expect(confirmed.radii.filter((r) => r === 1.4 * THEME.portRadius)).toEqual(
      [5.6, 5.6],
    );
    expect(accepted.radii).not.toContain(5.6);
    expect(Math.max(...confirmed.radii)).toBeGreaterThan(
      Math.max(...accepted.radii),
    );
  });

  it("draws no line between the two ports", () => {
    for (const p of [pair("compatible"), pair("pending")])
      expect(paint([p]).lines).toBe(0);
    expect(paint([pair("compatible")], true).lines).toBe(0);
  });

  it("a pair that needs a choice says so", () => {
    expect(paint([pair("choice")]).texts).toEqual(["Several ways to connect"]);
  });
});

describe("hold to connect: the confirmed state with an app's own port glyph", () => {
  it("calls the glyph for both ports as connected, in the selection colour, scaled one step", () => {
    const r = paint([pair("compatible")], true, true);
    expect(r.glyphs).toEqual([
      { id: "bL", connected: true, fill: PICK },
      { id: "aR", connected: true, fill: PICK },
    ]);
    expect(r.scales).toEqual([1.4, 1.4]);
  });
});

describe("the progress of a hold", () => {
  it("fills the outline clockwise over a faint whole one", () => {
    expect(paint([pair("compatible")], false, false, 0.25).sweeps).toEqual([
      1, 0.25,
    ]);
    expect(paint([pair("compatible")], false, false, 0).sweeps).toEqual([1]);
    // Without a progress (reduced motion) the outline is whole at once.
    expect(paint([pair("compatible")]).sweeps).toEqual([1]);
  });
});

describe("the outline of held ports with a shape and size of their own", () => {
  const square = { portShape: "square", portRadius: 7 };

  it("is a square around a square port, whichever of the two it is", () => {
    for (const port of ["aR", "bL"]) {
      const r = paint([pair("compatible")], false, true, undefined, {
        [port]: square,
      });
      // 7 to the port's edge and 3 around it.
      expect(r.boxes).toEqual([[10, -10, 20, 20, 5]]);
      expect(r.radii).toEqual([]);
    }
  });

  it("fills along the square, by the share of its length", () => {
    const r = paint([pair("compatible")], false, true, 0.25, { bL: square });
    expect(r.boxes).toHaveLength(2);
    const dash = r.dashes.at(-1) ?? [];
    expect(dash).toHaveLength(2);
    // Sides and corners of a square of half side 10 with corners of radius 5.
    expect((dash[0] ?? 0) + (dash[1] ?? 0)).toBeCloseTo(
      4 * 10 + 2 * Math.PI * 5,
    );
    expect(dash[0]).toBeCloseTo((4 * 10 + 2 * Math.PI * 5) / 4);
    // The path starts after the top left corner; the dash starts at the top middle.
    expect(r.calls).toContain("lineDashOffset=-5");
  });

  it("has the radius of a large round port", () => {
    const r = paint([pair("compatible")], false, true, undefined, {
      aR: { portRadius: 9 },
    });
    expect(r.radii).toEqual([12]);
  });
});

describe("several held pairs", () => {
  it("every rejected pair's reason is readable: the callouts do not overlap", () => {
    const r = paint([
      pair("incompatible", "One", { x: 20, y: -10 }),
      pair("occupied", "Two", { x: 20, y: 0 }),
      pair("pending", undefined, { x: 20, y: 10 }),
      pair("compatible", undefined, { x: 20, y: 20 }),
    ]);
    expect(r.texts).toEqual(
      expect.arrayContaining(["One", "Two", "Checking…"]),
    );
    const spans = r.boxes
      .map(([, y, , h]) => [y, y + h] as const)
      .sort((a, b) => a[0] - b[0]);
    expect(spans).toHaveLength(3);
    spans.forEach(([top], i) => {
      const previous = spans[i - 1];
      if (previous) expect(top).toBeGreaterThanOrEqual(previous[1]);
    });
  });

  it("the same answer for several pairs is said once, each pair keeping its outline", () => {
    const r = paint([
      pair("incompatible", "One", { x: 20, y: -10 }),
      pair("incompatible", "One", { x: 20, y: 10 }),
    ]);
    expect(r.texts.filter((t) => t === "One")).toHaveLength(1);
    expect(r.radii).toHaveLength(2);
  });
});
