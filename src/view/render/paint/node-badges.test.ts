import { describe, expect, it, vi } from "vitest";
import {
  createGeometryScene,
  nodeId,
  type Rect,
  type Viewport,
} from "../../../core/index.js";
import { DEFAULT_GROUP_FRAME_METRICS } from "../../../core/space/geometry/group-frame.js";
import { buildModel } from "../../../core/space/scene/scene-fixtures.js";
import { createAssetService } from "../assets/asset-service.js";
import { createPaintFrame } from "../primitives/frame.js";
import { drawPadlock } from "../primitives/icons.js";
import type { NodePaintInput } from "../registries/painter-types.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import {
  BADGE_GAP_PX,
  type BadgeScale,
  badgeCentres,
  badgeInk,
  DOT_RADIUS_PX,
  drawNodeBadges,
  nodeBadges,
  PADLOCK_LINE_PX,
} from "./node-badges.js";
import {
  DEFAULT_Z_ORDER,
  EMPTY_VIEW_STATE,
  paintScene,
} from "./scene-layer.js";

vi.mock("../primitives/icons.js", async (original) => {
  const real = await original<typeof import("../primitives/icons.js")>();
  return { ...real, drawPadlock: vi.fn(real.drawPadlock) };
});

/** A context that records each call with its arguments and each property set. */
function recordingContext() {
  const calls: { name: string; args: unknown[] }[] = [];
  const props: Record<string | symbol, unknown> = {
    measureText: (text: string) => ({ width: text.length * 6 }),
  };
  const ctx = new Proxy(props, {
    get: (t, k) =>
      k in t
        ? t[k]
        : (...args: unknown[]) => void calls.push({ name: String(k), args }),
    set: (t, k, v) => {
      t[k] = v;
      calls.push({ name: `${String(k)}=`, args: [v] });
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const arcs = () =>
    calls.filter((c) => c.name === "arc").map((c) => c.args as number[]);
  const fills = () =>
    calls.filter((c) => c.name === "fillStyle=").map((c) => c.args[0]);
  return { ctx, calls, arcs, fills };
}

const body = { x: -70, y: -32, w: 140, h: 64 } as Rect<"local">;

const LOCK_PX = DEFAULT_GROUP_FRAME_METRICS.lockSizePx;
const scaleAt = (zoom: number): BadgeScale => ({
  px: 1 / zoom,
  line: 1 / zoom,
  lockSizePx: LOCK_PX,
});

describe("node badges sit in one row centred on the top-right corner", () => {
  it("puts the first badge on the corner and the next ones further left, discs clear of each other", () => {
    const radii = [11, 5, 5];
    const centres = badgeCentres(body, radii, 3);
    expect(centres[0]).toEqual({ x: 70, y: -32 });
    expect(centres.map((c) => c.y)).toEqual([-32, -32, -32]);
    expect(centres[1]?.x).toBe(70 - (11 + 3 + 5));
    expect(centres[2]?.x).toBe(70 - (11 + 3 + 5) - (5 + 3 + 5));
  });

  it("keeps the same sizes and gaps on screen at any zoom, with a large padlock disc and small dots", () => {
    for (const zoom of [0.4, 1, 3]) {
      const rec = recordingContext();
      drawNodeBadges(
        rec.ctx,
        body,
        nodeBadges(true, [{ severity: "error" }, { severity: "warning" }]),
        DEFAULT_THEME,
        scaleAt(zoom),
      );
      const discs = rec
        .arcs()
        .filter((a) => a[3] === 0 && a[4] === Math.PI * 2)
        .map(([x = 0, , r = 0]) => ({ x: x * zoom, r: r * zoom }));
      expect(discs).toHaveLength(3);
      const [lock, error, warning] = discs;
      // The padlock disc holds the full group-size padlock; the dots stay small.
      expect(lock?.r).toBeCloseTo(LOCK_PX / 2 + 3);
      expect(error?.r).toBeCloseTo(DOT_RADIUS_PX);
      expect(warning?.r).toBeCloseTo(DOT_RADIUS_PX);
      for (const [l, r] of [
        [lock, error],
        [error, warning],
      ] as const)
        expect(
          (l?.x ?? 0) - (l?.r ?? 0) - ((r?.x ?? 0) + (r?.r ?? 0)),
        ).toBeCloseTo(BADGE_GAP_PX);
    }
  });

  it("puts the padlock of a blocked node first, then the diagnostics in order", () => {
    expect(
      nodeBadges(true, [{ severity: "warning" }, { severity: "error" }]),
    ).toEqual([
      { kind: "blocked" },
      { kind: "diagnostic", severity: "warning" },
      { kind: "diagnostic", severity: "error" },
    ]);
    expect(nodeBadges(false, [])).toEqual([]);
  });
});

describe("badges differ by shape, not only colour", () => {
  it("draws the padlock inside the blocked badge and a plain dot for a warning of the same colour", () => {
    const blocked = recordingContext();
    vi.mocked(drawPadlock).mockClear();
    drawNodeBadges(
      blocked.ctx,
      body,
      nodeBadges(true, []),
      DEFAULT_THEME,
      scaleAt(1),
    );
    expect(drawPadlock).toHaveBeenCalledTimes(1);
    expect(blocked.fills()[0]).toBe(DEFAULT_THEME.warningColor);

    const warning = recordingContext();
    vi.mocked(drawPadlock).mockClear();
    drawNodeBadges(
      warning.ctx,
      body,
      nodeBadges(false, [{ severity: "warning" }]),
      DEFAULT_THEME,
      scaleAt(1),
    );
    expect(drawPadlock).not.toHaveBeenCalled();
    expect(warning.fills()).toEqual([DEFAULT_THEME.warningColor]);
  });

  it("draws the padlock in whichever theme colour contrasts more with the badge", () => {
    // Dark theme: the dark background on amber; light theme: the dark text on amber.
    expect(
      badgeInk("#f2b84b", { backgroundColor: "#1e2024", textColor: "#e6e9ef" }),
    ).toBe("#1e2024");
    expect(
      badgeInk("#f2b84b", { backgroundColor: "#f7f7f8", textColor: "#1f1f24" }),
    ).toBe("#1f1f24");
    expect(
      badgeInk("rgb(1, 2, 3)", { backgroundColor: "#fff", textColor: "#000" }),
    ).toBe("#fff");
  });
});

describe("the scene layer draws the padlock badge of a blocked node", () => {
  function paint(viewport: Viewport, throwing = false) {
    const model = buildModel([
      { id: "n", x: 0, y: 0, w: 120, h: 60, ports: [] },
    ]);
    const scene = createGeometryScene(model);
    const painters = createPainterRegistries();
    const seen: NodePaintInput["state"][] = [];
    painters.nodes.replace("t", {
      paint(_ctx, input) {
        seen.push(input.state);
        if (throwing) throw new Error("painter failed");
      },
    });
    const rec = recordingContext();
    vi.mocked(drawPadlock).mockClear();
    paintScene(
      rec.ctx,
      {
        reader: model.reader,
        scene,
        painters,
        zOrder: DEFAULT_Z_ORDER,
        state: { ...EMPTY_VIEW_STATE, isBlocked: (id) => id === "n" },
        assets: createAssetService(),
        fault: () => {},
      },
      createPaintFrame(
        { width: 800, height: 600, dpr: 1 },
        viewport,
        DEFAULT_THEME,
      ),
    );
    scene.dispose();
    return { seen };
  }

  it("tells the painter the node is blocked and draws the badge after it, even when it throws", () => {
    const { seen } = paint({ zoom: 1, panX: 400, panY: 300 }, true);
    expect(seen[0]?.blocked).toBe(true);
    expect(drawPadlock).toHaveBeenCalledTimes(1);
  });

  it("draws it at the overview detail level too", () => {
    const zoom = DEFAULT_THEME.lodOverviewBelow / 2;
    const { seen } = paint({ zoom, panX: 400, panY: 300 });
    expect(seen).toEqual([]);
    expect(drawPadlock).toHaveBeenCalledTimes(1);
  });
});

describe("the node padlock is the group frame's padlock at the same size on screen", () => {
  it("draws both with the same box side and line width at any zoom", () => {
    for (const zoom of [0.5, 1, 2.5]) {
      const model = buildModel([
        { id: "n", x: 0, y: 0, w: 120, h: 60, ports: [] },
        { id: "m", x: 0, y: 200, w: 120, h: 60, ports: [] },
      ]);
      const made = model.groupNodes([nodeId("m")]);
      if (made.status !== "accepted") throw new Error("group failed");
      const group = made.changed.groups[0];
      if (!group) throw new Error("no group");
      model.setGroupLocked(group, true);
      const scene = createGeometryScene(model);
      vi.mocked(drawPadlock).mockClear();
      paintScene(
        recordingContext().ctx,
        {
          reader: model.reader,
          scene,
          painters: createPainterRegistries(),
          zOrder: DEFAULT_Z_ORDER,
          state: { ...EMPTY_VIEW_STATE, isBlocked: (id) => id === "n" },
          assets: createAssetService(),
          fault: () => {},
        },
        createPaintFrame(
          { width: 2000, height: 2000, dpr: 1 },
          { zoom, panX: 1000, panY: 600 },
          DEFAULT_THEME,
        ),
      );
      scene.dispose();
      const calls = vi.mocked(drawPadlock).mock.calls;
      // The group's padlock is drawn twice (its halo, then the icon), then the node's.
      expect(calls).toHaveLength(3);
      const [, groupCall, nodeCall] = calls;
      expect((groupCall?.[1].w ?? 0) * zoom).toBeCloseTo(LOCK_PX);
      expect((nodeCall?.[1].w ?? 0) * zoom).toBeCloseTo(LOCK_PX);
      expect(nodeCall?.[1].h).toBeCloseTo(groupCall?.[1].h ?? 0);
      expect(nodeCall?.[3]).toBeCloseTo(groupCall?.[3] ?? 0);
      expect((nodeCall?.[3] ?? 0) * zoom).toBeCloseTo(PADLOCK_LINE_PX);
      expect(nodeCall?.[2]).toBe(true);
      expect(groupCall?.[2]).toBe(true);
    }
  });
});
