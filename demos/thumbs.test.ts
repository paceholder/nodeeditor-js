import { describe, expect, it } from "vitest";
import { DEMOS } from "./catalog.js";

// The thumbnails `npm run screenshots` writes, found as the index finds them.
const THUMBS = new Set(
  Object.keys(import.meta.glob("./thumbs/*.webp")).map((path) =>
    path.slice("./thumbs/".length),
  ),
);

describe("every gallery demo has a light and a dark thumbnail on the index", () => {
  it("names each catalog demo whose light or dark thumbnail is missing", () => {
    const missing = DEMOS.flatMap((demo) =>
      (["light", "dark"] as const)
        .map((scheme) => `${demo.dir}-${scheme}.webp`)
        .filter((file) => !THUMBS.has(file))
        .map((file) => `${demo.title}: thumbs/${file}`),
    );
    expect(missing).toEqual([]);
  });
});
