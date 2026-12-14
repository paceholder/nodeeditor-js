import { describe, expect, it } from "vitest";
import {
  createCounterIdGenerator,
  EMPTY_ID_COUNTERS,
  type IdGenerator,
} from "./id-generator.js";

const gen = createCounterIdGenerator();

describe("identifier generation", () => {
  it("mints prefixed sequences per kind", () => {
    let counters = EMPTY_ID_COUNTERS;
    const ids: string[] = [];
    for (const kind of [
      "node",
      "node",
      "port",
      "connection",
      "node",
    ] as const) {
      const r = gen.next(kind, counters);
      ids.push(r.id);
      counters = r.counters;
    }
    expect(ids).toEqual(["n1", "n2", "p1", "c1", "n3"]);
  });

  it("next is pure: same input gives same output and the input counters are unchanged", () => {
    const counters = { n: 4 };
    const a = gen.next("node", counters);
    const b = gen.next("node", counters);
    expect(a).toEqual(b);
    expect(a.id).toBe("n5");
    expect(counters).toEqual({ n: 4 });
  });

  it("the ID counters are JSON round-trippable", () => {
    const { counters } = gen.next(
      "node",
      gen.next("port", EMPTY_ID_COUNTERS).counters,
    );
    const restored = JSON.parse(JSON.stringify(counters));
    expect(restored).toEqual(counters);
    expect(gen.next("node", restored).id).toBe("n2");
  });

  it("a deleted ID is not reused because the ID counters never rewind", () => {
    const first = gen.next("node", { n: 2 });
    expect(first.id).toBe("n3");
    expect(gen.next("node", first.counters).id).toBe("n4");
  });
});

describe("observe external IDs", () => {
  const observe = (id: string, counters: Record<string, number>) => {
    const f = gen.observe;
    if (!f) throw new Error("observe missing");
    return f(id, counters);
  };

  it("observing n12 with the node counter at 9 makes the next node ID n13", () => {
    const c = observe("n12", { n: 9 });
    expect(gen.next("node", c).id).toBe("n13");
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });

  it("observing n3 with the node counter at 9 changes nothing", () => {
    const counters = { n: 9 };
    expect(observe("n3", counters)).toBe(counters);
  });

  it("ignores foreign prefixes and non-numeric remainders", () => {
    const counters = { n: 2 };
    expect(observe("x99", counters)).toBe(counters);
    expect(observe("nabc", counters)).toBe(counters);
    expect(observe("3f2b-uuid", counters)).toBe(counters);
  });

  it("advances the counter of the ID's own prefix only", () => {
    expect(observe("p7", { n: 2 })).toEqual({ n: 2, p: 7 });
  });
});

describe("generator supplied by the app", () => {
  it("works through the same contract without observe", () => {
    let n = 0;
    const uuidLike: IdGenerator = {
      next: (_kind, counters) => {
        n += 1;
        return {
          id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
          counters,
        };
      },
    };
    const r = uuidLike.next("node", EMPTY_ID_COUNTERS);
    expect(r.id).toBe("00000000-0000-4000-8000-000000000001");
    expect(uuidLike.observe).toBeUndefined();
    expect(uuidLike.next("port", r.counters).id).not.toBe(r.id);
  });
});
