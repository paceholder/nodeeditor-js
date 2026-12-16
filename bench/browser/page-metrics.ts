/// <reference types="@vitest/browser-playwright" />
/** Counters the browser keeps about the page, read through the DevTools protocol. */
import { cdp } from "vitest/browser";

/** The page's performance counters by name (`TaskDuration` in s, `JSHeapUsedSize` in bytes, ...). */
async function pageMetrics(): Promise<ReadonlyMap<string, number>> {
  const client = cdp();
  await client.send("Performance.enable");
  const { metrics } = await client.send("Performance.getMetrics");
  return new Map(metrics.map((m) => [m.name, m.value]));
}

/** Main-thread task time of the page so far, in ms. */
export async function mainThreadBusyMs(): Promise<number> {
  return ((await pageMetrics()).get("TaskDuration") ?? 0) * 1000;
}

/** What a mounted fixture holds in memory, read after a garbage collection. */
export async function footprint(): Promise<{
  heapMB: number;
  domNodes: number;
}> {
  await cdp().send("HeapProfiler.collectGarbage");
  const metrics = await pageMetrics();
  return {
    heapMB: (metrics.get("JSHeapUsedSize") ?? 0) / 1_048_576,
    domNodes: metrics.get("Nodes") ?? 0,
  };
}
