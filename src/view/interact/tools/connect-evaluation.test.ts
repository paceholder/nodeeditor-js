import { describe, expect, it } from "vitest";
import {
  type GraphReader,
  nodeId,
  portId,
  rejectionOf,
} from "../../../core/index.js";
import { evaluationOf } from "./connect-evaluation.js";

const target = { node: nodeId("b"), port: portId("bL") };
const reader = { connectionsOfPort: () => [] } as unknown as GraphReader;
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
