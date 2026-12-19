/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CAPTURE_RADIUS_PX as CAPTURE,
  createGeometryScene,
  nodeId,
  portId,
  type Viewport,
} from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  setDpr,
} from "../../../browser-support.js";
import { clientOf } from "../../../interact/input/input-test-support.js";
import type {
  CandidateState,
  ToolPreview,
} from "../../../interact/tools/tool-types.js";
import { mountView } from "../../../mount-view.js";
import { createPaintFrame } from "../../primitives/frame.js";
import { createPainterRegistries } from "../../registries/painters.js";
import { DEFAULT_THEME } from "../../theme/tokens.js";
import { paintPortAnswers } from "./port-answers.js";

const cleanup = cleanupScope();
/** What the answer of port b's left port in `state` paints: its pixels and its words. */
function answer(
  state: CandidateState,
  reason: string | undefined = undefined,
  theme: typeof DEFAULT_THEME = DEFAULT_THEME,
): { data: Uint8ClampedArray; words: string[] } {
  const model = buildModel([
    twoPortNode("a", 40, 50),
    twoPortNode("b", 160, 50),
  ]);
  const scene = createGeometryScene(model);
  cleanup(() => scene.dispose());
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 100;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const words: string[] = [];
  const fillText = ctx.fillText.bind(ctx);
  ctx.fillText = (text: string, x: number, y: number) => {
    words.push(text);
    fillText(text, x, y);
  };
  const viewport: Viewport = { zoom: 1, panX: 0, panY: 0 };
  const frame = createPaintFrame(
    { width: 220, height: 100, dpr: 1 },
    viewport,
    theme,
  );
  const target = { node: nodeId("b"), port: portId("bL") };
  const preview: ToolPreview = {
    kind: "connect",
    source: { node: nodeId("a"), port: portId("aR") },
    pointer: { x: 140, y: 50 },
    target: undefined,
    candidates: [
      {
        endpoint: target,
        evaluation: { state, occupiedMark: false, reason, code: undefined },
      },
    ],
  };
  if (preview.kind === "connect")
    paintPortAnswers(
      ctx,
      { reader: model.reader, scene, painters: createPainterRegistries() },
      frame,
      preview,
    );
  return { data: ctx.getImageData(0, 0, 220, 100).data, words };
}

describe("connect preview", () => {
  it("a rejected port is outlined in the error colour and its reason is put in words, with no icon", () => {
    const theme = { ...DEFAULT_THEME, errorColor: "#ff0000" };
    const { data, words } = answer("incompatible", "Types differ", theme);
    expect(words).toEqual(["Can’t connect", "Types differ"]);
    // b (40 wide, centred at 160) has its left port at (140, 50): the outline crosses the
    // column above it.
    const red = [...Array(14).keys()].some((d) => {
      const i = ((50 - 4 - d) * 220 + 140) * 4;
      // Smoothed at its edges: mostly red.
      return (data[i] ?? 0) > 150 && (data[i + 1] ?? 255) < 60;
    });
    expect(red).toBe(true);
  });

  it("a pending answer and a needed choice are said in words, not by colour; an accepted port gets neither words nor marks", () => {
    expect(answer("pending").words).toEqual(["Checking…"]);
    expect(answer("choice").words).toEqual(["Several ways to connect"]);
    const accepted = answer("compatible");
    expect(accepted.words).toEqual([]);
    expect(accepted.data.some((v) => v !== 0)).toBe(false);
  });

  it("only a rejection outlines the port", () => {
    const theme = { ...DEFAULT_THEME, errorColor: "#ff0000" };
    const hasRed = (d: Uint8ClampedArray) =>
      d.some(
        (v, i) => i % 4 === 0 && v === 255 && d[i + 1] === 0 && d[i + 2] === 0,
      );
    expect(hasRed(answer("occupied", "Port is full", theme).data)).toBe(true);
    expect(hasRed(answer("unavailable", "Locked", theme).data)).toBe(true);
    expect(hasRed(answer("pending", undefined, theme).data)).toBe(false);
    expect(hasRed(answer("choice", undefined, theme).data)).toBe(false);
  });
});

describe("connect preview: capture radius", () => {
  const cases = [0.5, 1, 4].flatMap((zoom) =>
    [1, 2].map((dpr) => ({ zoom, dpr })),
  );
  for (const { zoom, dpr } of cases) {
    it(`the capture radius stays the anchor's capture radius in CSS px at zoom ${zoom} and DPR ${dpr}`, {
      tags: ["chromium"],
    }, async () => {
      await setDpr(dpr);
      const model = buildModel([
        twoPortNode("a", 80, 100),
        twoPortNode("b", 160, 100),
      ]);
      const host = makeHost(500, 300);
      const view = mountView(host, {
        model,
        initialViewport: {
          zoom,
          panX: 250 - 140 * zoom,
          panY: 150 - 100 * zoom,
        },
      });
      cleanup(() => view.dispose());
      await frames(3);
      expect(view.metrics().dpr).toBe(dpr);
      const port = clientOf(view, 140, 100);
      // Picking: just inside the radius captures the port, just outside does not, at every zoom.
      const kinds = (dy: number) =>
        view.pick(port.x, port.y + dy).map((h) => h.kind);
      expect(kinds(-(CAPTURE - 1))).toContain("port");
      expect(kinds(-(CAPTURE + 2))).not.toContain("port");
    });
  }
});
