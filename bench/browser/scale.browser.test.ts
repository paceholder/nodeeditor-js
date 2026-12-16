/// <reference types="@vitest/browser-playwright" />
/**
 * Scale sweep: how the view behaves as the graph grows, the numbers in the README. For
 * 1k, 10k and 20k nodes it runs three views: a closeup (zoom 1, about 120 nodes in view),
 * a mid zoom (0.4, several hundred nodes with their ports) and the full graph (fit all).
 * Each view is panned and zoomed; the closeup and the mid zoom also drag a node, and are
 * panned with an HTML input field over every node in view. It also reads the memory and
 * start-up cost of the plain closeup. Frame interval and main-thread time per frame are
 * pooled over the repeats like the other frame workloads.
 */
import { expect, it } from "vitest";
import {
  DEFAULT_SEED,
  F_HUGE,
  F_LARGE,
  F_TYPICAL,
  type FixtureSpec,
} from "../fixtures/fixture-specs.js";
import { summarize } from "../report/stats.js";
import type { ResultInput } from "../report/write-baseline.js";
import { QUICK } from "./config.js";
import { attachFields } from "./fields.js";
import { fitZoom, mountFixture, settle } from "./mount.js";
import { footprint } from "./page-metrics.js";
import { browserInfo, saveBrowserResult } from "./results.js";
import { runRepeats, toInputs } from "./run-workload.js";
import type { WorkloadName } from "./workloads.js";

const SIZES: readonly FixtureSpec[] = [F_TYPICAL, F_LARGE, F_HUGE];
type View = "close" | "mid" | "fit";
const zoomOf = (view: View, spec: FixtureSpec): number =>
  view === "fit" ? fitZoom(spec) : view === "mid" ? 0.4 : 1;

/** What to run: the gestures of each view, and whether HTML fields are attached. */
const RUNS: ReadonlyArray<{
  view: View;
  html: boolean;
  gestures: readonly WorkloadName[];
}> = [
  { view: "close", html: false, gestures: ["pan", "zoom", "drag"] },
  { view: "close", html: true, gestures: ["pan"] },
  { view: "mid", html: false, gestures: ["pan", "zoom", "drag"] },
  { view: "mid", html: true, gestures: ["pan"] },
  { view: "fit", html: false, gestures: ["pan", "zoom"] },
];

/**
 * The row's workload name. The whole graph in view keeps the names `overview-pan` and
 * `overview-zoom`, which carry the overview navigation target and the history of earlier
 * baselines; the other views are named after the sweep.
 */
const workloadName = (view: View, gesture: WorkloadName): string =>
  view === "fit" ? `overview-${gesture}` : `scale-${view}-${gesture}`;

async function measure(
  spec: FixtureSpec,
  view: View,
  html: boolean,
  gestures: readonly WorkloadName[],
): Promise<ResultInput[]> {
  const zoom = zoomOf(view, spec);
  const rows: ResultInput[] = [];
  for (const gesture of gestures) {
    // The zoom sweep is centred on the view's own zoom, 0.8 to 1.25 times it.
    const mounted = await mountFixture(spec, DEFAULT_SEED, zoom);
    const detach = html ? attachFields(mounted.view, spec) : undefined;
    try {
      await settle(500);
      if (view === "close" && !html && gesture === "pan") {
        const f = await footprint();
        for (const [metric, value] of [
          ["heapMB", f.heapMB],
          ["domNodes", f.domNodes],
          ["mountMs", mounted.mountMs],
        ] as const)
          rows.push({
            workload: "scale-memory",
            fixture: spec.name,
            runtime: "browser",
            dpr: window.devicePixelRatio,
            metric,
            summary: summarize([value]),
          });
      }
      const merged = await runRepeats(mounted.view, gesture, {
        zoomRange: [zoom * 0.8, zoom * 1.25],
      });
      expect(merged.frameIntervalMs.length).toBeGreaterThan(30);
      expect(merged.nodes).toBeGreaterThan(0);
      if (view === "fit")
        expect(merged.nodes).toBeGreaterThan(spec.nodes * 0.9);
      rows.push(
        ...toInputs(
          workloadName(view, gesture),
          html ? `${spec.name} html` : spec.name,
          merged,
        ),
      );
    } finally {
      detach?.();
      mounted.dispose();
    }
  }
  return rows;
}

it("scale sweep: pan, zoom and drag at 1k, 10k and 20k nodes in three views, with and without HTML, and the memory cost", {
  timeout: 90 * 60_000,
}, async () => {
  const rows: ResultInput[] = [];
  for (const spec of SIZES)
    for (const run of RUNS)
      rows.push(...(await measure(spec, run.view, run.html, run.gestures)));
  await saveBrowserResult(`browser-scale-dpr${window.devicePixelRatio}`, {
    browser: await browserInfo(),
    dpr: window.devicePixelRatio,
    quick: QUICK,
    rows,
  });
});
