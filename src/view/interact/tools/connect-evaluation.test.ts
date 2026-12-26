import { describe, expect, it } from "vitest";
import {
  type GraphReader,
  nodeId,
  portId,
  rejectionOf,
} from "../../../core/index.js";
import { evaluationOf } from "./connect-evaluation.js";

const target = { node: nodeId("b"), port: portId("bL") };
const reader = { isPortConnected: () => false } as unknown as GraphReader;
const refused = (code: Parameters<typeof rejectionOf>[0]) =>
  evaluationOf(
    { kind: "rejected", rejection: rejectionOf(code, "Because", ["bL"]) },
    target,
    reader,
  );

describe("backend refusal code", () => {
  it("a backend's own refusal is an incompatible target with the backend's message, not a padlock", () => {
    expect(refused("backend-rejected")).toMatchObject({
      state: "incompatible",
      reason: "Because",
      code: "backend-rejected",
    });
    // A capability denial keeps the padlock.
    expect(refused("capability-denied").state).toBe("unavailable");
  });
});

describe("the kind a candidate would give its connection", () => {
  const from = { node: nodeId("a"), port: portId("aR") };
  const ready = (ops: readonly object[]) =>
    evaluationOf(
      {
        kind: "ready",
        patch: { ops },
        label: "Connect",
        effects: {},
      } as unknown as Parameters<typeof evaluationOf>[0],
      target,
      reader,
    );

  it("a connection to add gives its kind", () => {
    const added = {
      op: "add",
      entity: "connection",
      record: { id: "c1", kind: "signal", from, to: target },
    };
    expect(ready([added]).connectionKind).toBe("signal");
  });

  it("a reconnect that changes the kind gives the new kind, and one that keeps it gives none", () => {
    const changed = {
      op: "update",
      entity: "connection",
      id: "c1",
      fields: { kind: { old: "default", new: "signal" } },
    };
    const moved = {
      op: "update",
      entity: "connection",
      id: "c1",
      fields: { to: { old: from, new: target } },
    };
    expect(ready([changed]).connectionKind).toBe("signal");
    expect(ready([moved]).connectionKind).toBeUndefined();
  });

  it("a plan that waits for a verdict gives the kind of what the validator is asked", () => {
    const waiting = evaluationOf(
      {
        kind: "pending",
        reason: "Waiting",
        missing: [{ ends: [from, target], kind: "signal" }],
      },
      target,
      reader,
    );
    expect(waiting.connectionKind).toBe("signal");
  });
});
