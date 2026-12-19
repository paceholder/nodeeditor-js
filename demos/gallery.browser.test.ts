import { describe, expect, it } from "vitest";
import { DEMOS } from "./catalog.js";

const frames = (n: number) =>
  new Promise<void>((done) => {
    const step = (left: number) =>
      left === 0 ? done() : requestAnimationFrame(() => step(left - 1));
    step(n);
  });

// Every page folder, found the same way the Vite config finds the pages, less the README
// pictures' pages, which are not demos.
const NOT_DEMOS = new Set(["showcase", "showcase-flow"]);
const FOLDERS = Object.keys(import.meta.glob("./*/index.html"))
  .map((path) => path.split("/")[1] ?? "")
  .filter((dir) => !NOT_DEMOS.has(dir))
  .sort();

// One suite, so it is never empty: the catalog check runs even before the first demo.
describe("every gallery demo mounts, paints and disposes without a console error", () => {
  it("every demo folder is in the catalog and every catalog entry has a folder", () => {
    expect(DEMOS.map((d) => d.dir).sort()).toEqual(FOLDERS);
  });

  for (const demo of DEMOS) {
    it(`${demo.title} mounts, paints, disposes and leaves its container empty`, async () => {
      const problems: string[] = [];
      const realError = console.error;
      console.error = (...args: unknown[]) => {
        problems.push(args.map(String).join(" "));
      };
      const onError = (e: ErrorEvent) => problems.push(e.message);
      const onRejection = (e: PromiseRejectionEvent) =>
        problems.push(String(e.reason));
      window.addEventListener("error", onError);
      window.addEventListener("unhandledrejection", onRejection);

      const host = document.createElement("div");
      host.style.cssText = "position:relative;width:1000px;height:640px";
      document.body.append(host);
      try {
        const dispose = (await demo.load()).mount(host);
        // A React page renders asynchronously, so wait for its canvas (a plain page has it at once).
        await expect
          .poll(() => host.querySelector("canvas"), { timeout: 3000 })
          .not.toBeNull();
        await frames(2);
        expect(problems).toEqual([]);
        dispose();
        expect(host.childElementCount).toBe(0);
        await frames(1);
        expect(problems).toEqual([]);
      } finally {
        console.error = realError;
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
        host.remove();
      }
    });
  }
});
