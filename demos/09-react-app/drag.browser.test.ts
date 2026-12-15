/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { cdp, page } from "vitest/browser";
import { mount } from "./example.js";

const frames = (n: number) =>
  new Promise<void>((done) => {
    const step = (left: number) =>
      left === 0 ? done() : requestAnimationFrame(() => step(left - 1));
    step(n);
  });

/** A left-button drag through the browser's real input, so hit testing decides the target. */
async function drag(
  from: { x: number; y: number },
  by: { x: number; y: number },
) {
  const frame = window.frameElement?.getBoundingClientRect();
  const scale = frame ? frame.width / window.innerWidth : 1;
  const toPage = (x: number, y: number) => ({
    x: (frame?.left ?? 0) + x * scale,
    y: (frame?.top ?? 0) + y * scale,
  });
  const session = cdp();
  const send = (
    type: "mouseMoved" | "mousePressed" | "mouseReleased",
    p: { x: number; y: number },
  ) =>
    session.send("Input.dispatchMouseEvent", {
      type,
      ...p,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  const to = { x: from.x + by.x, y: from.y + by.y };
  await send("mouseMoved", toPage(from.x, from.y));
  await send("mousePressed", toPage(from.x, from.y));
  await send("mouseMoved", toPage(from.x + by.x / 2, from.y + by.y / 2));
  await send("mouseMoved", toPage(to.x, to.y));
  await send("mouseReleased", toPage(to.x, to.y));
  await frames(2);
}

/** The overlay element NodeOverlay attached for a node: it sits at the node's top-left corner. */
const anchorOf = (host: HTMLElement, content: string, nth = 0) => {
  const element = host.querySelectorAll(content)[nth]?.parentElement;
  if (!element) throw new Error(`no ${content}`);
  return element;
};

describe("app content inside a node does not stop the node from being moved", () => {
  it("dragging a Value node by its title and the Colour node by its readout moves them", {
    tags: ["chromium"],
  }, async () => {
    // Wide enough that the whole editor area is on screen, where real input can reach it.
    await page.viewport(1280, 800);
    const host = document.createElement("div");
    host.style.cssText = "position:relative;width:1000px;height:640px";
    document.body.append(host);
    const dispose = mount(host);
    try {
      await expect
        .poll(() => host.querySelector(".g-node-readout"), { timeout: 3000 })
        .not.toBeNull();
      await frames(3);

      // Positions relative to the Colour node and to Red, so a pan of the view (what a
      // press that misses the node would do) does not count as a move.
      const red = anchorOf(host, ".g-node-slider");
      const colour = anchorOf(host, ".g-node-readout");
      const gap = () => {
        const a = red.getBoundingClientRect();
        const b = colour.getBoundingClientRect();
        return { x: b.left - a.left, y: b.top - a.top };
      };

      // Red by its title bar: just inside the node's top-left corner.
      const start = gap();
      const redBox = red.getBoundingClientRect();
      await drag({ x: redBox.left + 30, y: redBox.top + 8 }, { x: 40, y: 30 });
      const afterRed = gap();
      expect(start.x - afterRed.x, "Red moved right").toBeGreaterThan(20);
      expect(start.y - afterRed.y, "Red moved down").toBeGreaterThan(15);

      // The Colour node by a point of its body that the React readout covers.
      const box = colour.getBoundingClientRect();
      const body = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      // The readout covers this point; the view passes a press that misses its controls
      // on to the node.
      expect(
        colour.contains(document.elementFromPoint(body.x, body.y)),
        "the readout covers the point",
      ).toBe(true);
      await drag(body, { x: -40, y: 30 });
      const afterColour = gap();
      expect(afterRed.x - afterColour.x, "Colour moved left").toBeGreaterThan(
        20,
      );
      expect(afterColour.y - afterRed.y, "Colour moved down").toBeGreaterThan(
        15,
      );
    } finally {
      dispose();
      host.remove();
    }
  });
});
