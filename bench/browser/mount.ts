/// <reference types="@vitest/browser-playwright" />
/** Mounting a fixture at 1440x900 in the browser under test, and the views it is mounted in. */
import type { GraphModel } from "@paceholder/nodeeditor-js";
import type { ViewHandle } from "@paceholder/nodeeditor-js/view";
import { cdp } from "vitest/browser";
import { type FixtureSpec, worldSize } from "../fixtures/fixture-specs.js";
import {
  createFixtureRoutes,
  type FixtureRoutes,
} from "../fixtures/fixture-types.js";
import {
  createFixtureModel,
  mountFixtureView,
} from "../fixtures/fixture-view.js";
import { generateFixture } from "../fixtures/generate-fixture.js";
import { ROUTES, VIEW_SIZE } from "./config.js";

export interface Mounted {
  readonly view: ViewHandle;
  readonly model: GraphModel;
  /** Time from loading the snapshot into a model to the first painted frame, ms. */
  readonly mountMs: number;
  readonly dispose: () => void;
}

/** Wait for `ms` of wall time using animation frames, so paints can settle. */
export function settle(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const end = performance.now() + ms;
    const tick = (): void =>
      performance.now() >= end ? resolve() : void requestAnimationFrame(tick);
    requestAnimationFrame(tick);
  });
}

/** A viewport centring the fixture's world at `zoom`. */
export function centred(spec: FixtureSpec, zoom: number) {
  const { w, h } = worldSize(spec);
  return {
    zoom,
    panX: VIEW_SIZE.width / 2 - (w / 2) * zoom,
    panY: VIEW_SIZE.height / 2 - (h / 2) * zoom,
  };
}

/** The zoom at which the whole fixture is visible, with a 5% margin. */
export function fitZoom(spec: FixtureSpec): number {
  const { w, h } = worldSize(spec);
  return Math.min(VIEW_SIZE.width / w, VIEW_SIZE.height / h) * 0.95;
}

/** Headed runs emulate viewport and ratio here (see vitest.bench.config.ts). */
async function emulateMetrics(): Promise<void> {
  if (__BENCH_EMULATE_DPR__ === 0) return;
  await cdp().send("Emulation.setDeviceMetricsOverride", {
    width: VIEW_SIZE.width,
    height: VIEW_SIZE.height,
    deviceScaleFactor: __BENCH_EMULATE_DPR__,
    mobile: false,
  });
  await settle(300);
}

export async function mountFixture(
  spec: FixtureSpec,
  seed: number,
  zoom: number,
  routes: FixtureRoutes = ROUTES,
): Promise<Mounted> {
  await emulateMetrics();
  if (
    window.innerWidth < VIEW_SIZE.width ||
    window.innerHeight < VIEW_SIZE.height
  )
    throw new Error(
      `browser viewport ${window.innerWidth}x${window.innerHeight} is smaller than 1440x900`,
    );
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:0;top:0;width:${VIEW_SIZE.width}px;height:${VIEW_SIZE.height}px;`;
  document.body.append(host);
  const snapshot = generateFixture(spec, seed);
  const started = performance.now();
  const model = createFixtureModel(snapshot);
  const view = mountFixtureView(host, model, {
    initialViewport: centred(spec, zoom),
    routers: createFixtureRoutes(routes),
  });
  while (view.renderStats().framesPainted === 0) await settle(0);
  const mountMs = performance.now() - started;
  await settle(1_500); // asynchronous symbol decoding
  return {
    view,
    model,
    mountMs,
    dispose() {
      view.dispose();
      host.remove();
    },
  };
}
