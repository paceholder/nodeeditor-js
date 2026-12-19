// The State section of the performance page: tables whose cells carry `data-stat` keys.
// The stats panel of the performance demo (`bench/perf-page/stats-panel.ts`) fills them from
// `view.renderStats()` and the frame sampler, four times a second.

const GROUPS: readonly (readonly [
  string,
  readonly (readonly [string, string])[],
])[] = [
  [
    "Frames",
    [
      ["Painted frames per second", "paintedFps"],
      ["Frame rate (recent)", "fps"],
      ["Interval p50", "p50"],
      ["Interval p95", "p95"],
      ["Worst interval", "worst"],
      ["Slow frames (over 16.7 ms)", "slow"],
      ["Frames painted in total", "framesPainted"],
    ],
  ],
  [
    "Last paint per layer",
    [
      ["Background", "background"],
      ["Scene", "scene"],
      ["Interaction", "interaction"],
    ],
  ],
  [
    "Scene",
    [
      ["Nodes painted / culled", "nodes"],
      ["Paths painted / culled", "paths"],
      ["Scene frames exact / reused", "scenePaints"],
      ["Model", "model"],
      ["Zoom", "zoom"],
      ["Device pixel ratio", "dpr"],
    ],
  ],
];

/** Append the statistics tables to `parent`. */
export function addStatsTables(parent: HTMLElement): void {
  for (const [heading, rows] of GROUPS) {
    const h = document.createElement("h3");
    h.textContent = heading;
    const list = document.createElement("dl");
    list.className = "g-stats";
    for (const [label, key] of rows) {
      const term = document.createElement("dt");
      term.textContent = label;
      const value = document.createElement("dd");
      value.dataset.stat = key;
      value.textContent = "-";
      list.append(term, value);
    }
    parent.append(h, list);
  }
}
