import { describe, expect, it, vi } from "vitest";
import { createGraphModel } from "../../../core/index.js";
import {
  submitChunked,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
} from "../../browser-support.js";
import { mountView } from "../../mount-view.js";
import type { NodePainter } from "../registries/painter-types.js";
import { createPainterRegistries } from "../registries/painters.js";

const cleanup = cleanupScope();
const GREEN: NodePainter = {
  paint(ctx, { bounds }) {
    ctx.fillStyle = "#00ff00";
    ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
  },
};

/** Two 40x20 nodes, far apart: `a` at world (50, 50), `b` at world (300, 200). */
function setup(painter: NodePainter) {
  const model = createGraphModel();
  submitChunked(
    model,
    [twoPortNode("a", 50, 50, { type: "clip" }), twoPortNode("b", 300, 200)],
    [],
  );
  const painters = createPainterRegistries();
  painters.nodes.replace("clip", painter);
  painters.nodes.replace("t", GREEN);
  const view = mountView(makeHost(400, 300), {
    model,
    painters,
    initialViewport: { zoom: 1, panX: 0, panY: 0 },
  });
  cleanup(() => view.dispose());
  return view;
}

describe("painter failures stay contained", () => {
  it("a node painter that clips to its node and throws once leaves later nodes and frames unclipped", async () => {
    let throws = 1;
    const errors: unknown[] = [];
    const view = setup({
      paint(ctx, { bounds }) {
        ctx.beginPath();
        ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
        ctx.clip();
        ctx.globalAlpha = 0.1;
        if (throws-- > 0) throw new Error("painter bug");
      },
    });
    view.on("paint-error", (e) => void errors.push(e));
    await frames();
    // Node b is painted in the frame where a threw...
    expect(pixelAt(view.canvases.scene, 300, 200)[1]).toBe(255);
    // ...and in later frames.
    view.invalidate("scene");
    await frames();
    expect(pixelAt(view.canvases.scene, 300, 200)[1]).toBe(255);
    expect(errors).toHaveLength(1);
  });

  it("a failed painter is reported once per layer per frame, with the layer name", async () => {
    const errors: Array<{ layer: string; error: unknown }> = [];
    const view = setup({
      paint() {
        throw new Error("always");
      },
    });
    // A second throwing node in the same frame.
    view.painters.nodes.replace("t", {
      paint() {
        throw new Error("also");
      },
    });
    view.on("paint-error", (e) => void errors.push(e));
    await frames();
    // Two nodes threw in that frame: one report, never one per node.
    expect(errors).toHaveLength(1);
    const first = errors[0];
    expect(first?.layer).toBe("scene");
    expect((first?.error as Error | undefined)?.message).toBe("always");
    // Both painters failed, so later frames neither call nor report them.
    view.invalidate("scene");
    await frames();
    expect(errors).toHaveLength(1);
  });

  it("an interaction painter that throws does not stop the others", async () => {
    const errors: unknown[] = [];
    const view = setup(GREEN);
    view.on("paint-error", (e) => void errors.push(e));
    view.interaction.add({
      paint(ctx) {
        ctx.beginPath();
        ctx.rect(0, 0, 1, 1);
        ctx.clip();
        throw new Error("overlay bug");
      },
    });
    view.interaction.add({
      paint(ctx) {
        ctx.fillStyle = "#0000ff";
        ctx.fillRect(100, 100, 20, 20);
      },
    });
    await frames();
    expect(pixelAt(view.canvases.interaction, 110, 110)[2]).toBe(255);
    expect(errors).toHaveLength(1);
  });

  it("without a listener the error is rethrown asynchronously", async () => {
    // Capture the deferred rethrow instead of letting it fail the test run.
    const deferred: Array<() => void> = [];
    const spy = vi
      .spyOn(window, "queueMicrotask")
      .mockImplementation((cb) => void deferred.push(cb));
    cleanup(() => spy.mockRestore());
    const view = setup({
      paint() {
        throw new Error("unheard");
      },
    });
    await frames();
    spy.mockRestore();
    expect(pixelAt(view.canvases.scene, 300, 200)[1]).toBe(255);
    const thrown = deferred.map((cb) => {
      try {
        cb();
        return undefined;
      } catch (error) {
        return (error as Error).message;
      }
    });
    expect(thrown).toContain("unheard");
  });
});

describe("a painter that always throws", () => {
  /** A node painter that counts its calls and always throws. */
  function failing() {
    const state = { calls: 0 };
    const painter: NodePainter = {
      paint() {
        state.calls += 1;
        throw new Error("always");
      },
    };
    return { state, painter };
  }

  /** Whether a red pixel lies anywhere around node `a` (world about 50..90 by 50..70). */
  function hasErrorOutline(view: ReturnType<typeof setup>): boolean {
    for (let y = 44; y < 80; y += 1) {
      for (let x = 44; x < 100; x += 1) {
        const [r, g, b] = pixelAt(view.canvases.scene, x, y);
        if (r > 200 && g < 120 && b < 120) return true;
      }
    }
    return false;
  }

  it("is not called again on every frame, and other nodes keep rendering", async () => {
    const { state, painter } = failing();
    const view = setup(painter);
    view.on("paint-error", () => {});
    await frames();
    for (let i = 0; i < 3; i += 1) {
      view.invalidate("scene");
      await frames();
    }
    expect(state.calls).toBe(1);
    expect(pixelAt(view.canvases.scene, 300, 200)[1]).toBe(255);
  });

  it("shows its node in an error state instead", async () => {
    const view = setup(failing().painter);
    view.on("paint-error", () => {});
    await frames();
    view.invalidate("scene");
    await frames();
    expect(hasErrorOutline(view)).toBe(true);
  });

  it("gets a fresh try when the painter is replaced or the theme changes", async () => {
    const { state, painter } = failing();
    const view = setup(painter);
    view.on("paint-error", () => {});
    await frames();
    view.setTheme({ nodeFill: "#101010" });
    await frames();
    expect(state.calls).toBe(2);
    const fixed = failing();
    view.painters.nodes.replace("clip", fixed.painter);
    view.invalidate("scene");
    await frames();
    expect(fixed.state.calls).toBe(1);
  });

  it("a connection painter that always throws is called once and the wire is drawn as an error", async () => {
    const model = createGraphModel();
    submitChunked(
      model,
      [twoPortNode("a", 50, 50), twoPortNode("b", 300, 200)],
      [["c", "a", "aR", "b", "bL"]],
    );
    const painters = createPainterRegistries();
    let calls = 0;
    painters.connections.replace("default", {
      paint() {
        calls += 1;
        throw new Error("wire bug");
      },
    });
    const view = mountView(makeHost(400, 300), {
      model,
      painters,
      initialViewport: { zoom: 1, panX: 0, panY: 0 },
    });
    cleanup(() => view.dispose());
    view.on("paint-error", () => {});
    await frames();
    view.invalidate("scene");
    await frames();
    expect(calls).toBe(1);
    let red = false;
    for (let y = 40; y < 230 && !red; y += 1) {
      for (let x = 90; x < 310 && !red; x += 1) {
        const [r, g, b] = pixelAt(view.canvases.scene, x, y);
        red = r > 200 && g < 120 && b < 120;
      }
    }
    expect(red).toBe(true);
  });
});
