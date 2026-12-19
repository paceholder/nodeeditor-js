import { describe, expect, it, vi } from "vitest";
import { groupId, type Rect } from "../../../core/index.js";
import { fakeContext } from "../../test-support.js";
import { detailPolicy } from "../paint/level-of-detail.js";
import { drawGlyph } from "../paint/previews/connect-glyphs.js";
import { createGroupFramePainter } from "../presets/group-frame-painter.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import { drawPadlock, drawPin } from "./icons.js";

vi.mock("./icons.js", async (original) => {
  const real = await original<typeof import("./icons.js")>();
  return {
    ...real,
    drawPadlock: vi.fn(real.drawPadlock),
    drawPin: vi.fn(real.drawPin),
  };
});

const box = (x: number, y: number, s: number): Rect<"world"> =>
  ({ x, y, w: s, h: s }) as Rect<"world">;

describe("one shared padlock icon", () => {
  it("fills the body of a closed padlock and leaves an open one hollow", () => {
    const closed = fakeContext();
    drawPadlock(closed.ctx, box(0, 0, 12), true, 1);
    expect(closed.calls.filter((c) => c === "fill")).toHaveLength(1);
    const open = fakeContext();
    drawPadlock(open.ctx, box(0, 0, 12), false, 1);
    expect(open.calls).not.toContain("fill");
    // The open shackle swings to one side and ends in a free line.
    expect(open.calls).toContain("lineTo");
  });

  it("is what the connect preview's unavailable glyph draws, closed", () => {
    vi.mocked(drawPadlock).mockClear();
    const { ctx } = fakeContext();
    drawGlyph(ctx, "unavailable", "#f2b84b", "#000", false);
    expect(drawPadlock).toHaveBeenCalledTimes(1);
    expect(vi.mocked(drawPadlock).mock.calls[0]?.[2]).toBe(true);
    // The other candidate states keep their own shapes.
    vi.mocked(drawPadlock).mockClear();
    drawGlyph(ctx, "incompatible", "#ef5350", "#000", false);
    expect(drawPadlock).not.toHaveBeenCalled();
  });

  it("is what the group frame draws, with the pin beside it, both following the group's state", () => {
    vi.mocked(drawPadlock).mockClear();
    vi.mocked(drawPin).mockClear();
    const { ctx } = fakeContext();
    const frame = box(0, 0, 200);
    createGroupFramePainter().paintLegend?.(ctx, {
      group: { id: groupId("g1"), title: "", locked: true, pinned: false },
      frame,
      titleStrip: { ...frame, h: 24 },
      lockBox: box(180, 4, 14),
      pinBox: box(160, 4, 14),
      style: DEFAULT_THEME,
      theme: DEFAULT_THEME,
      detail: detailPolicy(1, DEFAULT_THEME),
      unit: 1,
      state: {
        selected: false,
        hovered: false,
        joinTarget: false,
        unconfirmed: false,
      },
    });
    expect(vi.mocked(drawPadlock).mock.calls[0]?.[2]).toBe(true);
    expect(vi.mocked(drawPin).mock.calls[0]?.[2]).toBe(false);
  });
});
