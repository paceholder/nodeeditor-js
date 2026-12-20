/**
 * Stress actions (task 8.3). Each action drives the view for a fixed time, with the frame
 * sampler recording every frame interval, and returns a one-line summary for the panel.
 * Navigation uses the viewport API; the selection move uses real pointer events so the
 * move tool and its preview are exercised; the live stream submits batch patches to the
 * model the way app code would.
 */
import type {
  GraphModel,
  NodeStatus,
  PatchOp,
} from "@paceholder/nodeeditor-js";
import { COMMAND_IDS, type ViewHandle } from "@paceholder/nodeeditor-js/view";
import { createPrng } from "../fixtures/prng.js";
import {
  type FrameSampler,
  type IntervalStats,
  summarizeIntervals,
} from "./frame-sampler.js";

export interface StressContext {
  readonly view: ViewHandle;
  readonly model: GraphModel;
  readonly sampler: FrameSampler;
  readonly signal: AbortSignal;
}

export interface StressAction {
  readonly id: string;
  readonly label: string;
  run(ctx: StressContext): Promise<string>;
}

const nextFrame = (): Promise<number> =>
  new Promise((resolve) => requestAnimationFrame(resolve));

/** Call `step(elapsedMs)` every animation frame for `ms`, or until aborted. */
async function perFrame(
  ctx: StressContext,
  ms: number,
  step: (elapsed: number, dt: number) => void,
): Promise<void> {
  let prev = await nextFrame();
  const start = prev;
  while (!ctx.signal.aborted) {
    const stamp = await nextFrame();
    if (stamp - start >= ms) return;
    step(stamp - start, stamp - prev);
    prev = stamp;
  }
}

function describe(name: string, s: IntervalStats, extra = ""): string {
  return `${name}: ${s.fps.toFixed(0)} fps, p95 ${s.p95.toFixed(1)} ms, p99 ${s.p99.toFixed(1)} ms, worst ${s.max.toFixed(1)} ms, ${s.slow}/${s.frames} slow${extra}`;
}

async function measured(
  ctx: StressContext,
  name: string,
  body: () => Promise<string>,
): Promise<string> {
  ctx.sampler.wake();
  ctx.sampler.beginRun();
  const extra = await body();
  const stats = ctx.sampler.endRun();
  return `${describe(name, stats)}${extra}${ctx.signal.aborted ? " (stopped)" : ""}`;
}

const center = (view: ViewHandle) => {
  const { width, height } = view.metrics();
  return { x: width / 2, y: height / 2 };
};

/** Fit-all down to 1:1 and back, zooming about the view centre. */
const zoomSweep: StressAction = {
  id: "zoom",
  label: "Zoom sweep",
  async run(ctx) {
    const { view } = ctx;
    view.commands.run(COMMAND_IDS.fitAll);
    await nextFrame();
    const fit = view.viewport.get().zoom;
    const lo = Math.min(fit, 1);
    const hi = Math.max(fit, 1) < lo * 2 ? lo * 4 : Math.max(fit, 1);
    return measured(ctx, "Zoom sweep", async () => {
      // Two round trips of 3 s each between the two ends, eased in log space.
      await perFrame(ctx, 12_000, (t) => {
        const phase = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 6000);
        const target = Math.exp(
          Math.log(lo) + (Math.log(hi) - Math.log(lo)) * phase,
        );
        const factor = target / view.viewport.get().zoom;
        if (Math.abs(factor - 1) > 1e-6)
          view.viewport.zoomAt(center(view), factor);
      });
      return "";
    });
  },
};

/** Constant-speed pan along a wide circle at 1:1. */
const continuousPan: StressAction = {
  id: "pan",
  label: "Continuous pan",
  async run(ctx) {
    const { view } = ctx;
    const speed = 700; // px per second
    const turn = 0.5; // rad per second, a circle 1400 px in radius
    return measured(ctx, "Continuous pan", async () => {
      await perFrame(ctx, 12_000, (t, dt) => {
        const angle = (turn * t) / 1000;
        const step = (speed * dt) / 1000;
        view.viewport.panBy(-Math.cos(angle) * step, -Math.sin(angle) * step);
      });
      return "";
    });
  },
};

function pointer(
  view: ViewHandle,
  type: "pointerdown" | "pointermove" | "pointerup",
  x: number,
  y: number,
): void {
  view.element.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: type === "pointerup" ? 0 : 1,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
}

const MAX_SELECTED = 2000;

/**
 * Select what is on screen (at most `limit` nodes) and drag it around: one move gesture. With
 * `tool`, those options are set for the gesture and put back after it.
 */
function moveAction(
  id: string,
  label: string,
  limit: number,
  tool?: Parameters<ViewHandle["setInteractionOptions"]>[0],
): StressAction {
  return {
    id,
    label,
    async run(ctx) {
      const { view } = ctx;
      const before = tool ? view.interactionOptions() : undefined;
      if (tool) view.setInteractionOptions(tool);
      try {
        return await moveRun(ctx, label, limit);
      } finally {
        if (before)
          view.setInteractionOptions({
            snapMode: before.snapMode,
            portSnapping: before.portSnapping,
            alignmentReach: before.alignmentReach,
          });
      }
    },
  };
}

async function moveRun(
  ctx: StressContext,
  label: string,
  limit: number,
): Promise<string> {
  const { view, model } = ctx;
  const vp0 = view.viewport.get();
  // Nodes must be big enough on screen to grab: zoom in to at least 0.5 about the centre.
  if (vp0.zoom < 0.5) view.viewport.zoomAt(center(view), 0.5 / vp0.zoom);
  await nextFrame();
  const vp = view.viewport.get();
  const { width, height } = view.metrics();
  const world = {
    x0: -vp.panX / vp.zoom,
    y0: -vp.panY / vp.zoom,
    x1: (width - vp.panX) / vp.zoom,
    y1: (height - vp.panY) / vp.zoom,
  };
  const onScreen = model.reader
    .nodes()
    .filter(
      (n) =>
        n.position.x > world.x0 &&
        n.position.x < world.x1 &&
        n.position.y > world.y0 &&
        n.position.y < world.y1,
    )
    .slice(0, limit);
  view.selection.replace(
    onScreen.map((n) => ({ kind: "node" as const, id: n.id })),
  );
  await nextFrame();
  // Grab the selected node nearest the centre: aim at node centres, nearest first, and
  // confirm with one pick each. (A blind pick grid would cost seconds when zoomed out.)
  const rect = view.element.getBoundingClientRect();
  const c = center(view);
  const toClient = (x: number, y: number) => ({
    x: rect.left + x * vp.zoom + vp.panX,
    y: rect.top + y * vp.zoom + vp.panY,
  });
  const byDistance = onScreen
    .map((n) => {
      const p = toClient(
        n.position.x + n.size.width / 2,
        n.position.y + n.size.height / 2,
      );
      return {
        p,
        d: (p.x - rect.left - c.x) ** 2 + (p.y - rect.top - c.y) ** 2,
      };
    })
    .sort((a, b) => a.d - b.d);
  let grab: { x: number; y: number } | undefined;
  for (const { p } of byDistance.slice(0, 50)) {
    const hit = view.pick(p.x, p.y)[0];
    if (
      hit?.kind === "node" &&
      view.selection.has({ kind: "node", id: hit.nodeId })
    ) {
      grab = p;
      break;
    }
  }
  if (!grab) return `${label}: no selected node near the centre to grab`;
  const origin = grab;
  return measured(ctx, `${label} (${onScreen.length} nodes)`, async () => {
    pointer(view, "pointerdown", origin.x, origin.y);
    let at = origin;
    await perFrame(ctx, 8_000, (t) => {
      const w = (2 * Math.PI * t) / 4000;
      at = {
        ...origin,
        x: origin.x + 160 * Math.sin(w),
        y: origin.y + 90 * Math.sin(2 * w),
      };
      pointer(view, "pointermove", at.x, at.y);
    });
    const t0 = performance.now();
    pointer(view, "pointerup", at.x, at.y);
    const commit = performance.now() - t0;
    return `, commit ${commit.toFixed(1)} ms`;
  });
}

const moveSelection = moveAction("move", "Move selection", MAX_SELECTED);
/** One node dragged with alignment and port snapping on: every pointer move reads the nodes in reach. */
const snapDrag = moveAction("snap", "Drag with snapping", 1, {
  snapMode: "alignment",
  portSnapping: {},
});

/** `undefined` is a valid node: no status. */
const STATUSES: readonly (NodeStatus | undefined)[] = [
  undefined,
  { level: "warning" },
  { level: "error" },
];
const LIVE_PERIOD_MS = 1000 / 30;
const LIVE_COUNT = 1000;

/** F-LIVE style stream: 1k node status updates at 30 Hz as one patch per tick, no history. */
const liveStream: StressAction = {
  id: "live",
  label: "Live status stream",
  async run(ctx) {
    const { model } = ctx;
    const nodes = model.reader.nodes();
    const count = Math.min(LIVE_COUNT, nodes.length);
    const prng = createPrng(11);
    const submitMs: number[] = [];
    let ticks = 0;
    let dropped = 0;
    return measured(
      ctx,
      `Live status stream (${count} nodes at 30 Hz)`,
      async () => {
        const start = performance.now();
        let due = start;
        while (!ctx.signal.aborted && performance.now() - start < 10_000) {
          due += LIVE_PERIOD_MS;
          const wait = due - performance.now();
          // Behind schedule: coalesce by skipping whole ticks instead of queueing them.
          if (wait < -LIVE_PERIOD_MS) {
            const skipped = Math.floor(-wait / LIVE_PERIOD_MS);
            dropped += skipped;
            due += skipped * LIVE_PERIOD_MS;
          } else if (wait > 0) {
            await new Promise((r) => setTimeout(r, wait));
          }
          const ops: PatchOp[] = [];
          for (let i = 0; i < count; i++) {
            const node = nodes[prng.int(nodes.length)];
            if (!node) continue;
            const next = STATUSES[prng.int(STATUSES.length)];
            const current = model.reader.getNode(node.id)?.status;
            if (current?.level === next?.level) continue;
            ops.push({
              op: "update",
              entity: "node",
              id: node.id,
              fields: {
                status: {
                  ...(current === undefined ? {} : { old: current }),
                  ...(next === undefined ? {} : { new: next }),
                },
              },
            });
          }
          const t0 = performance.now();
          model.submit({ ops }, { history: "skip", label: "Status update" });
          submitMs.push(performance.now() - t0);
          ticks++;
        }
        const s = summarizeIntervals(submitMs);
        return `, ${ticks} ticks, patch apply p50 ${s.p50.toFixed(1)} ms p95 ${s.p95.toFixed(1)} ms, ${dropped} ticks coalesced`;
      },
    );
  },
};

export const STRESS_ACTIONS: readonly StressAction[] = [
  zoomSweep,
  continuousPan,
  moveSelection,
  snapDrag,
  liveStream,
];
