// Performance: a generated graph of a chosen size, shown with the default tools, and live
// numbers beside it. The graph comes from the fixture generator the benchmarks use; the
// frame sampler, the stats updater and the stress runs are shared with the local
// performance page in `bench/perf-page` (`npm run demo:perf`).
import type { GraphModel } from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  DEFAULT_KEYMAP,
  type ViewHandle,
  type ViewOptions,
} from "@paceholder/nodeeditor-js/view";
import {
  customSpec,
  DEFAULT_SEED,
  F_HUGE,
  F_LARGE,
  F_SMALL,
  F_TYPICAL,
  type FixtureSpec,
} from "../../bench/fixtures/fixture-specs.js";
import {
  createFixtureModel,
  mountFixtureView,
} from "../../bench/fixtures/fixture-view.js";
import { generateFixture } from "../../bench/fixtures/generate-fixture.js";
import {
  createFrameSampler,
  type FrameSampler,
} from "../../bench/perf-page/frame-sampler.js";
import {
  createStatsPanel,
  type StatsPanel,
} from "../../bench/perf-page/stats-panel.js";
import { STRESS_ACTIONS } from "../../bench/perf-page/stress.js";
import { addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { addSettings } from "./settings.js";
import { addStatsTables } from "./stats-markup.js";

/** A freshly loaded graph is shown at least this large. */
const READABLE_ZOOM = 0.4;

/** The ready-made graph sizes, by the name the page shows; the count field shows the nodes. */
const SIZES: Readonly<Record<string, FixtureSpec>> = {
  Small: F_SMALL,
  Medium: F_TYPICAL,
  Large: F_LARGE,
  "Very large": F_HUGE,
};

/** A graph as the status line names it: its node count. */
const sizeName = (spec: FixtureSpec): string =>
  `${spec.nodes.toLocaleString("en-US")} nodes`;

interface Loaded {
  readonly view: ViewHandle;
  readonly model: GraphModel;
  readonly sampler: FrameSampler;
  readonly stats: StatsPanel;
  readonly name: string;
}

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Performance",
    dir: "performance",
    description:
      "A generated graph of 100 to 50,000 nodes. The numbers show how often the view " +
      "paints, how long a frame takes, and what it skipped off screen.",
    tryThis: [
      "Pan and zoom the 1,000-node graph and watch the frame rate and the slow frames.",
      "Load 10,000 nodes and zoom out: nodes turn into outlines.",
      "Run Zoom sweep with and without the gesture bitmap and compare the results.",
      "Leave the view alone: painting stops, and the painted frames read idle.",
    ],
  });

  let loaded: Loaded | undefined;
  let running: AbortController | undefined;
  let disposed = false;
  let bitmap = false;

  // State: a status line, the live tables, and the results of the stress runs.
  const state = page.section("state");
  const status = document.createElement("p");
  status.className = "g-help";
  state.append(status);
  addStatsTables(state);
  const resultsHeading = document.createElement("h3");
  resultsHeading.textContent = "Stress results";
  const results = document.createElement("ol");
  results.className = "g-stack";
  state.append(resultsHeading, results);

  /** Mount a view of `model` with the current options, with its sampler and stats. */
  function attach(
    model: GraphModel,
    name: string,
    place: Pick<ViewOptions, "initialFit" | "initialViewport">,
  ): ViewHandle {
    const view = mountFixtureView(page.editor, model, {
      ...place,
      ...(bitmap ? { gestureBitmap: {} } : {}),
      input: {
        keymap: [
          ...DEFAULT_KEYMAP,
          { chord: "F", command: COMMAND_IDS.fitAll },
        ],
      },
    });
    const sampler = createFrameSampler(view);
    const stats = createStatsPanel(state, view, sampler);
    stats.setModelSize(
      model.reader.nodes().length,
      model.reader.connections().length,
    );
    loaded = { view, model, sampler, stats, name };
    return view;
  }

  function detach(): GraphModel | undefined {
    if (!loaded) return undefined;
    const { model, view, sampler, stats } = loaded;
    stats.dispose();
    sampler.dispose();
    view.dispose();
    loaded = undefined;
    return model;
  }

  function load(spec: FixtureSpec): void {
    detach()?.dispose();
    const t0 = performance.now();
    const snapshot = generateFixture(spec, DEFAULT_SEED);
    const t1 = performance.now();
    const model = createFixtureModel(snapshot);
    const t2 = performance.now();
    // Centred once the view has its size; a fit of a huge graph would leave nodes a few
    // pixels wide, so it stops at a readable zoom.
    attach(model, sizeName(spec), { initialFit: { minZoom: READABLE_ZOOM } });
    status.textContent = `${sizeName(spec)}: generated in ${(t1 - t0).toFixed(0)} ms, loaded in ${(t2 - t1).toFixed(0)} ms.`;
  }

  const settings = addSettings(page.section("settings"), {
    sizes: Object.entries(SIZES).map(([name, spec]) => ({
      name,
      nodes: spec.nodes,
    })),
    initialSize: "Medium",
    actions: STRESS_ACTIONS.map((a) => a.label),
    onLoad(size, customNodes) {
      const spec = SIZES[size] ?? customSpec(customNodes);
      status.textContent = `Generating ${sizeName(spec)}...`;
      // Let the status paint before the generator blocks the page.
      setTimeout(() => {
        if (!disposed) load(spec);
      }, 0);
    },
    onBitmap(on) {
      bitmap = on;
      if (!loaded || running) return;
      const viewport = loaded.view.viewport.get();
      const name = loaded.name;
      const model = detach();
      if (model) attach(model, name, { initialViewport: viewport });
    },
    async onAction(index) {
      const action = STRESS_ACTIONS[index];
      if (!action || !loaded || running) return;
      const current = loaded;
      running = new AbortController();
      settings.setRunning(true);
      try {
        const line = await action.run({ ...current, signal: running.signal });
        const item = document.createElement("li");
        item.textContent = `${current.name}${bitmap ? ", bitmap" : ""}: ${line}`;
        results.prepend(item);
        while (results.children.length > 8) results.lastElementChild?.remove();
      } finally {
        running = undefined;
        if (!disposed) settings.setRunning(false);
      }
    },
    onStop() {
      running?.abort();
    },
  });

  addLegend(page.legend(), "Keys", [
    ["drag empty space", "pan"],
    ["wheel", "zoom"],
    ["`Shift` + drag", "box select"],
    ["drag a node", "move"],
    ["`F`", "fit"],
  ]);
  addLegend(page.legend(), "Numbers", [
    ["p50, p95", "half, or 95 in 100, of frame intervals are shorter"],
    ["culled", "outside the view, not painted"],
    ["reused", "scene redrawn from the last frame while moving"],
  ]);

  load(F_TYPICAL);

  return () => {
    disposed = true;
    running?.abort();
    detach()?.dispose();
    root.replaceChildren();
  };
}
