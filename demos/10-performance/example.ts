// Performance: a generated graph of a chosen size, shown with the default tools, and live
// numbers beside it. The graph comes from the fixture generator the benchmarks use; the
// frame sampler, the stats updater and the stress runs are shared with the local
// performance page in `bench/perf-page` (`npm run demo:perf`).
import type { GraphModel } from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  DEFAULT_KEYMAP,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";
import {
  customSpec,
  DEFAULT_SEED,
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
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  watchScheme,
} from "../shared/scheme.js";
import { addSettings } from "./settings.js";
import { addStatsTables } from "./stats-markup.js";

const SIZES: Readonly<Record<string, FixtureSpec>> = {
  "F-SMALL": F_SMALL,
  "F-TYPICAL": F_TYPICAL,
  "F-LARGE": F_LARGE,
};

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
    dir: "10-performance",
    description:
      "A generated graph of 100 to 50,000 nodes with about two connections each, drawn " +
      "on a canvas with the default tools. The numbers show how often the view paints, " +
      "how long a frame takes, and how many nodes and wires it painted or skipped as " +
      "outside the view. Stress runs pan, zoom, move and stream edits for a few seconds.",
    tryThis: [
      "Pan and zoom the 1,000-node graph and watch the frame rate and the slow frames.",
      "Load 10,000 nodes, zoom out: below a zoom level nodes turn into plain outlines.",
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

  const themeFor = () =>
    currentScheme() === "light" ? LIGHT_EDITOR_THEME : {};
  const offScheme = watchScheme(() =>
    loaded?.view.setTheme(themeFor(), { replace: true }),
  );

  /** Mount a view of `model` with the current options, with its sampler and stats. */
  function attach(model: GraphModel, name: string): ViewHandle {
    const view = mountFixtureView(page.editor, model, {
      theme: themeFor(),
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
    const view = attach(model, spec.name);
    view.commands.run(COMMAND_IDS.fitAll);
    // Fit-all of a huge graph leaves nodes a few pixels wide; start at a readable zoom.
    if (view.viewport.get().zoom < 0.25) {
      const { width, height } = view.metrics();
      view.viewport.zoomAt(
        { x: width / 2, y: height / 2 },
        0.4 / view.viewport.get().zoom,
      );
    }
    status.textContent = `${spec.name}: generated in ${(t1 - t0).toFixed(0)} ms, loaded in ${(t2 - t1).toFixed(0)} ms.`;
  }

  const settings = addSettings(page.section("settings"), {
    sizes: Object.keys(SIZES),
    initialSize: "F-TYPICAL",
    actions: STRESS_ACTIONS.map((a) => a.label),
    onLoad(size, customNodes) {
      const spec = SIZES[size] ?? customSpec(customNodes);
      status.textContent = `Generating ${spec.nodes} nodes...`;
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
      if (model) attach(model, name).viewport.set(viewport);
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
    offScheme();
    detach()?.dispose();
    root.replaceChildren();
  };
}
