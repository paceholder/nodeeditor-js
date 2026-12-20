import { describe, expect, it } from "vitest";
import { createBezierRouter, createStraightRouter } from "./basic-routers.js";
import { createOrthogonalRouter } from "./orthogonal-router.js";
import { createRouterRegistry } from "./router-registry.js";
import { end, LEFT, RIGHT, w } from "./test-kit.js";

const INPUT = {
  first: end(w(0, 0), RIGHT),
  second: end(w(200, 80), LEFT),
  constraints: [],
};

describe("router registry", () => {
  it("Default route unchanged: an unregistered kind gets the Bezier router", () => {
    const routers = createRouterRegistry();
    expect(routers.has("default")).toBe(false);
    expect(routers.get("default")).toBe(routers.defaultRouter);
    expect(routers.get("anything").route(INPUT).path.kind).toBe("cubic");
  });

  it("a configured default router is used for unregistered kinds", () => {
    const orthogonal = createOrthogonalRouter();
    const routers = createRouterRegistry({ default: orthogonal });
    expect(routers.defaultRouter).toBe(orthogonal);
    expect(routers.get("x").route(INPUT).path.kind).toBe("polyline");
  });

  it("register rejects a duplicate kind; replace overwrites and notifies with the kind", () => {
    const routers = createRouterRegistry();
    const seen: string[] = [];
    const off = routers.onChange((kind) => seen.push(kind));
    const straight = createStraightRouter();
    expect(routers.register("direct", straight).ok).toBe(true);
    const again = routers.register("direct", createBezierRouter());
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.rejection.code).toBe("duplicate-type");
    expect(routers.get("direct")).toBe(straight);
    const orthogonal = createOrthogonalRouter();
    routers.replace("delayed", orthogonal);
    expect(routers.get("delayed")).toBe(orthogonal);
    expect(seen).toEqual(["direct", "delayed"]);
    off();
    routers.replace("delayed", straight);
    expect(seen).toEqual(["direct", "delayed"]);
  });

  it("straight and Bezier routers report complete and clear of nothing", () => {
    for (const router of [createStraightRouter(), createBezierRouter()]) {
      expect(router.route(INPUT).outcome).toEqual({
        status: "complete",
        clearOf: "nothing",
      });
    }
    expect(createStraightRouter().route(INPUT).path).toEqual({
      kind: "line",
      p0: w(0, 0),
      p1: w(200, 80),
    });
  });
});
