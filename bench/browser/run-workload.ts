/**
 * Runs a scripted workload (design D4) with real input events and samples frame intervals,
 * pointer-to-preview latency, picking time and main-thread time. Input is dispatched from a
 * message task right after each frame, which is where a real device's events land relative
 * to the next animation frame.
 */
import type { ViewHandle } from "@paceholder/nodeeditor-js/view";
import { createPrng } from "../fixtures/prng.js";
import { summarize } from "../report/stats.js";
import type { ResultInput } from "../report/write-baseline.js";
import { DURATION_MS, REPEATS, WARMUP_MS } from "./config.js";
import { settle } from "./mount.js";
import { mainThreadBusyMs } from "./page-metrics.js";
import {
  createScript,
  type WorkloadConfig,
  type WorkloadName,
} from "./workloads.js";

/** Input arrival phase within a frame (see `runScript`). */
const DEFAULT_FRAME_MS = 16.7;
const PHASE_SEED = 5;

export interface Samples {
  readonly frameIntervalMs: number[];
  readonly latencyMs: number[];
  readonly pickMs: number[];
  /** One value per run: main-thread busy time per drawn frame, warm-up included. */
  readonly mainThreadMsPerFrame: number[];
  nodes: number;
  paths: number;
}

/**
 * Run one script for warm-up plus `durationMs`, recording after the warm-up. Also reports
 * the main-thread busy time per drawn frame over the whole run: unlike the frame interval,
 * which cannot go below the display period, it shows how much headroom a frame has.
 */
export async function runWorkload(
  view: ViewHandle,
  name: WorkloadName,
  cfg: WorkloadConfig,
  durationMs: number,
): Promise<Samples> {
  const busyBefore = await mainThreadBusyMs();
  const drawn = { frames: 0 };
  const samples = await runScript(view, name, cfg, durationMs, drawn);
  const busy = (await mainThreadBusyMs()) - busyBefore;
  samples.mainThreadMsPerFrame.push(busy / Math.max(1, drawn.frames));
  return samples;
}

/** The configured repeats of one workload, settling between them, pooled into one sample set. */
export async function runRepeats(
  view: ViewHandle,
  name: WorkloadName,
  cfg: WorkloadConfig,
): Promise<Samples> {
  const runs: Samples[] = [];
  for (let i = 0; i < REPEATS; i++) {
    runs.push(await runWorkload(view, name, cfg, DURATION_MS));
    await settle(500);
  }
  return mergeSamples(runs);
}

function runScript(
  view: ViewHandle,
  name: WorkloadName,
  cfg: WorkloadConfig,
  durationMs: number,
  drawn: { frames: number },
): Promise<Samples> {
  return new Promise((resolve) => {
    const script = createScript(name, view, cfg);
    const samples: Samples = {
      frameIntervalMs: [],
      latencyMs: [],
      pickMs: [],
      mainThreadMsPerFrame: [],
      nodes: 0,
      paths: 0,
    };
    const pending: Array<{ seq: number; at: number }> = [];
    const channel = new MessageChannel();
    const start = performance.now();
    let lastFrame: number | undefined;
    let frameMs = DEFAULT_FRAME_MS; // the display period, as last observed
    let seq = 0;
    let done = false;

    const dispatch = (): void => {
      if (done) return;
      const now = performance.now();
      seq++;
      view.noteInput(seq);
      pending.push({ seq, at: now });
      const pointer = script.step(now - start);
      if (pointer && now - start >= WARMUP_MS) {
        const t0 = performance.now();
        view.pick(pointer.x, pointer.y);
        samples.pickMs.push(performance.now() - t0);
      }
    };
    // A device event lands at a uniformly random point of a frame and is delivered at the
    // next frame start; dispatching after a random delay reproduces that arrival phase.
    // Dispatching right after the frame would always measure the worst case.
    const phase = createPrng(PHASE_SEED);
    channel.port1.onmessage = () => {
      setTimeout(dispatch, 1 + phase.next() * Math.max(0, frameMs - 3));
    };

    const frame = (stamp: number): void => {
      const now = performance.now();
      const recording = now - start >= WARMUP_MS;
      drawn.frames++;
      if (lastFrame !== undefined && recording)
        samples.frameIntervalMs.push(stamp - lastFrame);
      if (lastFrame !== undefined) frameMs = Math.min(stamp - lastFrame, 50);
      lastFrame = stamp;
      const stats = view.renderStats();
      // Resolved when the frame after the painting one begins: the presentation time.
      while (pending[0] && pending[0].seq <= stats.lastPaintedInputSeq) {
        const p = pending.shift();
        if (p && recording) samples.latencyMs.push(now - p.at);
      }
      if (recording) {
        samples.nodes = Math.max(samples.nodes, stats.nodes.painted);
        samples.paths = Math.max(samples.paths, stats.paths.painted);
      }
      if (now - start >= WARMUP_MS + durationMs) {
        done = true;
        channel.port1.close();
        script.finish();
        resolve(samples);
        return;
      }
      requestAnimationFrame(frame);
      channel.port2.postMessage(0);
    };
    requestAnimationFrame(frame);
  });
}

export function mergeSamples(parts: readonly Samples[]): Samples {
  return {
    frameIntervalMs: parts.flatMap((p) => p.frameIntervalMs),
    latencyMs: parts.flatMap((p) => p.latencyMs),
    pickMs: parts.flatMap((p) => p.pickMs),
    mainThreadMsPerFrame: parts.flatMap((p) => p.mainThreadMsPerFrame),
    nodes: Math.max(0, ...parts.map((p) => p.nodes)),
    paths: Math.max(0, ...parts.map((p) => p.paths)),
  };
}

/** Result rows (frame interval, latency, picking, main-thread time) for one workload's samples. */
export function toInputs(
  workload: string,
  fixture: string,
  s: Samples,
): ResultInput[] {
  const common = {
    workload,
    fixture,
    runtime: "browser" as const,
    dpr: window.devicePixelRatio,
    visible: { nodes: s.nodes, paths: s.paths },
  };
  const metrics: Array<[string, number[]]> = [
    ["frameIntervalMs", s.frameIntervalMs],
    ["latencyMs", s.latencyMs],
    ["pickMs", s.pickMs],
    ["mainThreadMsPerFrame", s.mainThreadMsPerFrame],
  ];
  return metrics
    .filter(([, values]) => values.length > 0)
    .map(([metric, values]) => ({
      ...common,
      metric,
      summary: summarize(values),
    }));
}
