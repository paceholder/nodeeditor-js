/**
 * The wire a gesture draws takes its direction and decorations: a new connection only once
 * the pointer is on a port that accepts it, a moved connection from the first frame.
 */
import { describe, expect, it } from "vitest";
import {
  type ConnectionDirectionPolicy,
  createGraphModel,
} from "../../../../core/index.js";
import {
  graphOps,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
} from "../../../browser-support.js";
import { mouse } from "../../../interact/input/input-test-support.js";
import { mountView } from "../../../mount-view.js";

const cleanup = cleanupScope();
const MARK = [255, 0, 255] as const;

/** A wire runs from a right port (tail) to a left port (head). */
const rightToLeft: ConnectionDirectionPolicy = ({ ports: [p, q] }) =>
  p.id.endsWith("R")
    ? { way: "one", tail: p.id, head: q.id }
    : { way: "one", tail: q.id, head: p.id };

async function setup(withWire: boolean) {
  const model = createGraphModel({ connectionDirection: rightToLeft });
  model.submit({
    ops: graphOps(
      [
        twoPortNode("a", 150, 150, { w: 120, h: 80 }),
        twoPortNode("b", 450, 150, { w: 120, h: 80 }),
      ],
      withWire ? [["c", "a", "aR", "b", "bL"]] : [],
    ),
  });
  const view = mountView(makeHost(600, 300), {
    model,
    input: {
      platform: "other",
    },
    interaction: { reconnect: {} },
    // A disc at the head of a directed wire, in a colour nothing else uses.
    decorations: {
      connection: ({ direction }) =>
        direction?.way === "one"
          ? [{ key: "head-mark", anchor: { end: direction.head } }]
          : [],
    },
  });
  cleanup(() => view.dispose());
  view.painters.decorations.replace("head-mark", {
    behavesLike: "always",
    reach: () => 6,
    paint(ctx, { place }) {
      if (place.kind !== "point") return;
      ctx.beginPath();
      ctx.arc(place.start.x, place.start.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#ff00ff";
      ctx.fill();
    },
  });
  await frames(3);
  const mark = (x: number, y: number) =>
    pixelAt(view.canvases.interaction, x, y).slice(0, 3);
  return { view, mark };
}

describe("The connection being drawn takes its direction on an accepting port", () => {
  it("no mark over empty canvas; the mark at the head while the pointer is on a port that accepts the wire", async () => {
    const { view, mark } = await setup(false);
    const m = mouse(view);
    m.down(210, 150);
    for (let i = 1; i <= 5; i++) m.move(210 + i * 20, 150 + i * 16);
    await frames(3);
    expect(mark(310, 230)).not.toEqual([...MARK]);
    // Onto port bL at (390, 150), the head of a wire from aR.
    m.move(370, 150);
    m.move(390, 150);
    await frames(3);
    expect(mark(390, 150)).toEqual([...MARK]);
    m.up(390, 150);
    await frames(3);
  });

  it("a reconnect keeps the moved connection's direction from the first frame: the head mark follows the pulled-off head", async () => {
    const { view, mark } = await setup(true);
    const m = mouse(view);
    // Near the head end of the wire, inside its grab zone.
    m.down(370, 150);
    for (let i = 1; i <= 5; i++) m.move(370 - i * 10, 150 + i * 16);
    await frames(3);
    expect(mark(320, 230)).toEqual([...MARK]);
    m.up(320, 230);
    await frames(3);
  });
});
