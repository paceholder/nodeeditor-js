// A fake backend that owns the document, in the page instead of on a server. The editor shows
// every edit at once and hands it over; the backend answers. Ordinary edits (move, connect,
// delete, ...) are accepted at once. New nodes are the backend's business: with
// `nodeCreation: "delegated"` the editor makes no node itself and hands the backend an intent
// (create a node, paste a fragment, duplicate nodes by ID). After a delay the backend either
// refuses, or names the new nodes and ports, syncs its next document, and accepts.
//
// The backend keeps no store of its own: it accepts every ordinary edit, so the graph the
// editor shows is what it holds, and its next document is that graph plus the new nodes.
import {
  type BackendAnswer,
  type DelegatedIntent,
  decodeIntents,
  exportSnapshot,
  type GraphSnapshot,
  type Intent,
  type NodeSnapshot,
  type NodeTypeRegistry,
  nodeId,
  type PortSnapshot,
  rejectionOf,
  type Submission,
  type SyncedModel,
} from "@paceholder/nodeeditor-js";

export interface BackendSettings {
  readonly answer: "accept" | "refuse";
  readonly delayMs: number;
}

export interface FakeBackend {
  readonly onSubmit: (submission: Submission) => Promise<BackendAnswer>;
  readonly onDelegate: (intent: DelegatedIntent) => Promise<BackendAnswer>;
  /** The model the answers are synced to; set once it exists. */
  connect(model: SyncedModel): void;
  dispose(): void;
}

/** One line of the backend's log: what it received and what it answered. */
export type BackendLogLine = (text: string, answer: string) => void;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function describeIntent(intent: Intent): string {
  switch (intent.kind) {
    case "move":
    case "resize":
    case "rotate":
    case "mirror":
      return `${intent.kind} ${plural(intent.nodes.length, "node")}`;
    case "create-node":
      return `create-node ${intent.node.title ?? intent.node.type}`;
    case "delete":
      return `delete ${plural(intent.nodes.length, "node")}, ${plural(intent.connections.length, "connection")}`;
    case "connect":
    case "disconnect":
      return `${intent.kind} ${intent.connection.id}`;
    case "reconnect":
      return `reconnect ${intent.connection}`;
    case "other":
      return `other (${plural(intent.ops.length, "operation")})`;
  }
}

const at = (p: { x: number; y: number }) =>
  `(${Math.round(p.x)}, ${Math.round(p.y)})`;

function describeDelegated(intent: DelegatedIntent): string {
  switch (intent.kind) {
    case "create-node":
      return `create-node ${intent.type} at ${at(intent.position)}`;
    case "create-fragment":
      return `create-fragment (paste) of ${plural(intent.nodes.length, "node")}`;
    case "duplicate":
      return `duplicate ${intent.nodes.join(", ")}`;
  }
}

export function createFakeBackend(
  registry: NodeTypeRegistry,
  settings: () => BackendSettings,
  log: BackendLogLine,
): FakeBackend {
  let model: SyncedModel | undefined;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  // The backend names its nodes, ports and the connections it copies h1, h2, ... It never
  // hands out a name twice, and never one the document already uses (after a load).
  let counter = 0;
  const freshId = (doc: GraphSnapshot) => {
    for (const node of doc.nodes) {
      for (const id of [node.id, ...node.ports.map((p) => p.id)])
        counter = Math.max(counter, Number(/^h(\d+)$/.exec(id)?.[1] ?? 0));
    }
    for (const c of doc.connections)
      counter = Math.max(counter, Number(/^h(\d+)$/.exec(c.id)?.[1] ?? 0));
    return () => `h${++counter}`;
  };

  const onSubmit = (submission: Submission): Promise<BackendAnswer> => {
    if (model) {
      const what = decodeIntents(submission, model.reader).map(describeIntent);
      const origin =
        submission.origin === "local" ? "" : ` (${submission.origin})`;
      log(`${what.join("; ")}${origin}`, "accepted");
    }
    return Promise.resolve({ status: "accepted" });
  };

  /** The next document: the shown graph plus the new nodes and connections. */
  const create = (intent: DelegatedIntent): BackendAnswer => {
    if (!model) return { status: "unknown", reason: "No model yet" };
    const doc = exportSnapshot(model);
    const next = freshId(doc);
    const nodes: NodeSnapshot[] = [];
    const connections = [...doc.connections];
    const portIds = new Map<string, string>();
    const ports = (
      old: readonly PortSnapshot[],
      key = (p: PortSnapshot) => p.id,
    ) =>
      old.map((p) => {
        const id = next();
        portIds.set(key(p), id);
        return { ...p, id };
      });
    let first: string | undefined;

    if (intent.kind === "create-node") {
      const type = registry.get(intent.type);
      if (!type) return refusal(`Unknown type ${intent.type}`);
      first = next();
      const specs = type.ports?.(intent.payload ?? null) ?? [];
      nodes.push({
        id: first,
        type: intent.type,
        position: intent.position,
        size: type.defaultSize,
        // The backend decides what a "create" makes: here, a step named after its new ID.
        title: `${type.label} ${first}`,
        ports: specs.map((spec) => ({ ...spec, id: next() })),
        payload: intent.payload ?? null,
      });
    } else if (intent.kind === "duplicate") {
      const nodeIds = new Map<string, string>();
      for (const id of intent.nodes) {
        const node = doc.nodes.find((n) => n.id === id);
        if (!node) return refusal(`The backend has no node ${id}`);
        const copy = next();
        nodeIds.set(id, copy);
        // Groups are not copied by this backend: a copy is a free node.
        const { group: _group, ...rest } = node;
        nodes.push({
          ...rest,
          id: copy,
          title: `${node.title ?? node.type} copy`,
          position: {
            x: node.position.x + intent.offset.x,
            y: node.position.y + intent.offset.y,
          },
          ports: ports(node.ports),
        });
      }
      for (const id of intent.connections) {
        const c = doc.connections.find((x) => x.id === id);
        if (!c) continue;
        // An end outside the copied nodes stays where it is.
        const end = (e: { node: string; port: string }) => ({
          node: nodeIds.get(e.node) ?? e.node,
          port: portIds.get(e.port) ?? e.port,
        });
        const { route: _route, ...plain } = c;
        connections.push({
          ...plain,
          id: next(),
          from: end(c.from),
          to: end(c.to),
        });
      }
    } else {
      // A paste: fragment nodes and ports are addressed by keys local to the fragment.
      const nodeIds = new Map<string, string>();
      for (const n of intent.nodes) {
        const id = next();
        nodeIds.set(n.key, id);
        const type = registry.get(n.type);
        nodes.push({
          id,
          type: n.type,
          position: {
            x: n.position.x + intent.offset.x,
            y: n.position.y + intent.offset.y,
          },
          size: type?.defaultSize ?? { width: 140, height: 64 },
          ...(n.title === undefined ? {} : { title: n.title }),
          ports: n.ports.map(({ key, ...p }) => {
            const portId = next();
            portIds.set(`${n.key}/${key}`, portId);
            return { ...p, id: portId };
          }),
          payload: n.payload,
        });
      }
      for (const c of intent.connections) {
        const end = (e: (typeof c)["from"]) =>
          e.in === "model"
            ? { node: e.node, port: e.port }
            : {
                node: nodeIds.get(e.node) ?? e.node,
                port: portIds.get(`${e.node}/${e.port}`) ?? e.port,
              };
        connections.push({
          id: next(),
          ...(c.kind === undefined ? {} : { kind: c.kind }),
          from: end(c.from),
          to: end(c.to),
        });
      }
    }

    // Sync first, then answer: a creation settles once a synced document holds its node.
    const synced = model.syncGraph({
      ...doc,
      nodes: [...doc.nodes, ...nodes],
      connections,
    });
    if (synced.status === "refused")
      return refusal(synced.rejection[0]?.message ?? "Sync refused");
    return first === undefined
      ? { status: "accepted" }
      : { status: "accepted", nodeId: nodeId(first) };
  };

  const onDelegate = (intent: DelegatedIntent): Promise<BackendAnswer> => {
    const what = describeDelegated(intent);
    const { answer, delayMs } = settings();
    log(what, `deciding for ${delayMs} ms`);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        const result =
          answer === "refuse"
            ? refusal("The backend refuses new nodes")
            : create(intent);
        log(what, result.status === "accepted" ? "accepted" : "refused");
        resolve(result);
      }, delayMs);
      timers.add(timer);
    });
  };

  return {
    onSubmit,
    onDelegate,
    connect(m) {
      model = m;
    },
    dispose() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      model = undefined;
    },
  };
}

function refusal(message: string): BackendAnswer {
  return {
    status: "rejected",
    rejection: rejectionOf("unsupported-command", message),
  };
}
