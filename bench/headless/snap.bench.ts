/**
 * One step of an aligning and port-snapping drag (`snapMove` with both on) over a fixture
 * node, on F-TYPICAL and on F-HUGE. The cost follows the nodes within reach, so both sizes
 * should cost about the same; `src/view/interact/snapping/port-targets.test.ts` pins that the
 * number of nodes read is equal.
 */
import { test } from "vitest";
import { DEFAULT_PORT_SNAPPING } from "../../src/view/interact/snapping/snap-mode.js";
import { snapMove } from "../../src/view/interact/snapping/snap-move.js";
import { F_HUGE, F_TYPICAL } from "../fixtures/fixture-specs.js";
import { type Case, runCases, saveResults } from "./measure.js";
import { buildScene, loadFixture } from "./setup.js";

function stepCase(spec: typeof F_TYPICAL): Case {
  const { model } = loadFixture(spec);
  const scene = buildScene(model);
  const nodes = model.reader.nodes();
  const node = nodes[Math.floor(nodes.length / 2)];
  if (!node) throw new Error("empty fixture");
  const bounds = scene.node(node.id)?.bodyBounds;
  const corner = bounds
    ? { x: bounds.x - node.position.x, y: bounds.y - node.position.y }
    : { x: 0, y: 0 };
  const at = node.position;
  let i = 0;
  return {
    name: `snap step with alignment and port snapping (${spec.name})`,
    metric: "snapStepMs",
    fixture: spec.name,
    fn: () => {
      i = (i + 1) % 64;
      const d = i * 0.75;
      snapMove({
        start: { x: at.x, y: at.y } as never,
        current: { x: at.x + d, y: at.y + d / 2 } as never,
        anchor: { position: at, corner },
        options: {
          snapMode: "alignment",
          gridStep: undefined,
          alignmentReach: 1,
          portSnapping: DEFAULT_PORT_SNAPPING,
        },
        suppress: false,
        ports: {
          scene,
          moved: [node.id],
          zoom: 1,
          portsVisible: true,
          portRadiusPx: 4,
          memory: {},
        },
      });
    },
  };
}

test("snapping step (headless)", async ({ bench }) => {
  const rows = await runCases(bench, [stepCase(F_TYPICAL), stepCase(F_HUGE)]);
  saveResults("snap", rows);
}, 600_000);
