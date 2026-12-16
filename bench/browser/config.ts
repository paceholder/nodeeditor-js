/**
 * Run settings of the browser benchmarks, fixed when the run starts (see
 * `bench/vitest.bench.config.ts` for the environment variables behind them).
 */
import type { FixtureRoutes } from "../fixtures/fixture-types.js";

/** Quick runs, the default of `bench:browser`, are for iteration only. */
export const QUICK = __BENCH_QUICK__;
/** Route mode of the workloads (`BENCH_ROUTES=orthogonal`); labels the result rows. */
export const ROUTES: FixtureRoutes = __BENCH_ROUTES__;
/** Fixture label for result rows: the spec name, plus the route when not the default. */
export const fixtureLabel = (name: string): string =>
  ROUTES === "bezier" ? name : `${name} ${ROUTES}`;
/** Workload length and repeats: three pooled 10 s repeats give 30 s per workload. */
export const DURATION_MS = QUICK ? 5_000 : 10_000;
export const REPEATS = QUICK ? 1 : 3;
/** Recording starts after this warm-up of every run. */
export const WARMUP_MS = 1_000;
/** The size every fixture is mounted at. */
export const VIEW_SIZE = { width: 1440, height: 900 } as const;
