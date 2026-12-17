import { afterEach, describe, expect, it } from "vitest";
import type {
  Endpoint,
  ExecuteResult,
  NodeId,
  SyncedModel,
} from "../../index.js";
import { createTestBackend, type TestBackend } from "./backend.js";
import { type BackendSession, openSession } from "./session.js";

const sessions: BackendSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.dispose();
});

async function open(
  backend: TestBackend,
  clientId: string,
): Promise<BackendSession> {
  const session = await openSession(backend, { clientId });
  sessions.push(session);
  return session;
}

/** The answer of an edit that waits for the backend. */
function settledOf(result: ExecuteResult) {
  if (result.status !== "pending" && result.status !== "queued")
    throw new Error(`expected a pending edit, got ${result.status}`);
  return result.settled;
}

async function created(
  model: SyncedModel,
  type: string,
  x: number,
): Promise<NodeId> {
  const outcome = await settledOf(model.createNode(type, { x, y: 0 }));
  if (outcome.status !== "accepted" || !outcome.nodeId)
    throw new Error(`creation ${outcome.status}`);
  return outcome.nodeId;
}

const portOf = (model: SyncedModel, node: NodeId): Endpoint => {
  const port = model.reader.portsOf(node)[0];
  if (!port) throw new Error(`no port on ${node}`);
  return { node, port: port.id };
};

/** A source and a sink created through the backend, as every client sees them. */
async function sourceAndSink(model: SyncedModel) {
  const source = await created(model, "source", 0);
  const sink = await created(model, "sink", 200);
  return { source: portOf(model, source), sink: portOf(model, sink) };
}

describe("backend-wrapping recipe: the example runs headless", () => {
  it("a node created through the editor is named by the backend and arrives in a refresh", async () => {
    const backend = createTestBackend();
    const { model } = await open(backend, "alice");
    const result = model.createNode("source", { x: 10, y: 20 });
    expect(result.status).toBe("pending");
    expect(model.reader.nodes()).toEqual([]);
    expect(model.placeholders()).toMatchObject([
      { type: "source", position: { x: 10, y: 20 } },
    ]);
    const outcome = await settledOf(result);
    expect(outcome).toMatchObject({ status: "accepted", nodeId: "node-1" });
    expect(model.reader.getNode("node-1" as NodeId)?.position).toEqual({
      x: 10,
      y: 20,
    });
    expect(model.reader.portsOf("node-1" as NodeId).map((p) => p.id)).toEqual([
      "node-1/out0",
    ]);
    expect(model.placeholders()).toEqual([]);
  });

  it("a connection shows at once, reaches the backend as one call, settles, and a refresh then changes nothing", async () => {
    const backend = createTestBackend();
    const { model, refresh } = await open(backend, "alice");
    const { source, sink } = await sourceAndSink(model);
    const calls = backend.received.length;

    const result = model.connect(source, sink);
    // Optimistic: shown and flagged unconfirmed while the backend has not answered.
    const [shown] = model.reader.connections();
    expect(shown?.id).toBe("alice.c1");
    expect(model.unconfirmed().connections.has(shown?.id as never)).toBe(true);
    expect(backend.peek().links).toEqual([]);
    expect(backend.received.slice(calls)).toEqual([
      [
        {
          op: "add-link",
          id: "alice.c1",
          a: { node: source.node, pin: source.port },
          b: { node: sink.node, pin: sink.port },
        },
      ],
    ]);

    expect(await settledOf(result)).toMatchObject({ status: "accepted" });
    expect(backend.peek().links.map((l) => l.id)).toEqual(["alice.c1"]);
    expect(model.pendingEdits()).toEqual([]);
    expect(await refresh()).toMatchObject({ status: "applied", operations: 0 });
  });

  it("a move of two nodes is one submission, one backend batch and one undo entry", async () => {
    const backend = createTestBackend();
    const { model, refresh } = await open(backend, "alice");
    const { source, sink } = await sourceAndSink(model);
    const calls = backend.received.length;
    const result = model.moveNodes([
      { node: source.node, position: { x: 5, y: 50 } },
      { node: sink.node, position: { x: 205, y: 50 } },
    ]);
    expect(model.reader.getNode(source.node)?.position).toEqual({
      x: 5,
      y: 50,
    });
    expect(backend.received.slice(calls)).toHaveLength(1);
    expect(await settledOf(result)).toMatchObject({ status: "accepted" });
    expect(backend.peek().nodes.map((n) => [n.x, n.y])).toEqual([
      [5, 50],
      [205, 50],
    ]);
    expect(await refresh()).toMatchObject({ status: "applied", operations: 0 });
    expect(model.historyState()).toMatchObject({
      canUndo: true,
      undoLabel: "Move",
    });
  });

  it("an edit the backend has no call for is refused and rolled back", async () => {
    const backend = createTestBackend();
    const { model } = await open(backend, "alice");
    const node = await created(model, "relay", 0);
    const failures: string[] = [];
    model.on("failure", (e) => {
      if (e.source === "rejection") failures.push(e.rejection.code);
    });
    const result = model.rotateNodes([node], 1);
    expect(model.reader.getNode(node)?.rotation).toBe(1);
    expect(await settledOf(result)).toMatchObject({
      status: "rejected",
      rejection: {
        code: "unsupported-command",
        message: "This backend cannot rotate nodes",
      },
    });
    expect(model.reader.getNode(node)?.rotation).toBe(0);
    expect(failures).toEqual(["unsupported-command"]);
  });
});

describe("external authority: the backend keeps its own format", () => {
  it("the backend holds only its two lists, never a library document", async () => {
    const backend = createTestBackend();
    const { model } = await open(backend, "alice");
    const { source, sink } = await sourceAndSink(model);
    await settledOf(model.connect(source, sink));
    const doc = backend.peek();
    expect(Object.keys(doc).sort()).toEqual(["links", "nodes", "version"]);
    expect(Object.keys(doc.nodes[0] ?? {}).sort()).toEqual([
      "id",
      "kind",
      "label",
      "pins",
      "x",
      "y",
    ]);
    expect(Object.keys(doc.links[0] ?? {}).sort()).toEqual(["a", "b", "id"]);
    expect(JSON.stringify(doc)).not.toContain("nodeeditor-js");
  });
});

describe("backend-wrapping recipe: client-named connections on a shared backend", () => {
  it("two clients issue different IDs, and the second link between the same pins is refused and rolled back", async () => {
    const backend = createTestBackend();
    const alice = await open(backend, "alice");
    const bob = await open(backend, "bob");
    const { source, sink } = await sourceAndSink(alice.model);
    await bob.refresh();

    // Both connect the same pins before either sees the other's link.
    const first = alice.model.connect(source, sink);
    const second = bob.model.connect(source, sink);
    expect(bob.model.reader.connections().map((c) => c.id)).toEqual(["bob.c1"]);

    expect(await settledOf(first)).toMatchObject({ status: "accepted" });
    expect(await settledOf(second)).toMatchObject({
      status: "rejected",
      rejection: { code: "duplicate-connection" },
    });
    await bob.refresh();
    expect(bob.model.reader.connections().map((c) => c.id)).toEqual([
      "alice.c1",
    ]);
    expect(backend.peek().links.map((l) => l.id)).toEqual(["alice.c1"]);
  });

  it("a retried call with the same ID and pins is the same link, and an ID in use is refused", async () => {
    const backend = createTestBackend();
    const { model } = await open(backend, "alice");
    const { source, sink } = await sourceAndSink(model);
    const link = {
      op: "add-link" as const,
      id: "x1",
      a: { node: source.node, pin: source.port },
      b: { node: sink.node, pin: sink.port },
    };
    expect((await backend.apply([link])).ok).toBe(true);
    expect((await backend.apply([link])).ok).toBe(true);
    expect(backend.peek().links).toHaveLength(1);
    expect(await backend.apply([{ ...link, id: source.node }])).toMatchObject({
      ok: false,
      code: "id-in-use",
    });
  });
});
