// The two places the app decides whether a connection is allowed.
//
// 1. The policy: synchronous, sees only the graph. Here it is the default policy with the
//    dataflow entry's rule as its `compatible` (an output joins an input of the same type,
//    and two bus ports without a flow join each other; each port keeps its limit), with
//    three additions: its own words for a type mismatch, refusals put in words with the
//    port names, and a number link from a sensor to a controller can be one of two kinds,
//    so the user is asked which.
// 2. The validator: asynchronous, stands in for a backend. It answers after a delay and,
//    when the backend says so, refuses links whose input is on the Logger. Like the rule,
//    it reads the flows of the two ports, never the order of the ends, so it answers the
//    same whichever end the user dragged from.
import {
  type ConnectionPolicy,
  type ConnectionValidator,
  createDefaultConnectionPolicy,
  type Endpoint,
  type GraphReader,
  type PortId,
  type PortRecord,
  type Rejection,
  rejectionOf,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

/** The connection kinds a sensor-to-controller number link can have. */
export const KINDS = [
  { key: "live", label: "Live: every sample" },
  { key: "averaged", label: "Averaged: one value a second" },
] as const;

/** "Sensor A.value", for messages. */
export function portName(graph: GraphReader, id: PortId): string {
  const port = graph.getPort(id);
  if (!port) return "a removed port";
  const node = graph.getNode(port.node);
  return `${node?.title ?? "node"}.${port.label ?? "port"}`;
}

/** "an event", "a number". */
const withArticle = (word: string) =>
  `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;

/**
 * Which ports may meet: the app's words for a type mismatch, then the dataflow rule (an
 * output with an input; ports without a flow, the bus, join each other). The answer is the
 * same for both orders.
 */
function portsMeet(a: PortRecord, b: PortRecord): true | string {
  if (a.type !== b.type) {
    return `Types differ: ${withArticle(a.type)} port cannot join ${withArticle(b.type)} port`;
  }
  return dataflow.compatible(a, b);
}

/** The default policy names ports in plain words; the app can say more. */
function inWords(
  rejection: Rejection,
  a: PortRecord | undefined,
  b: PortRecord | undefined,
  graph: GraphReader,
): string {
  if (!a || !b) return rejection.message;
  const name = (p: PortRecord) => portName(graph, p.id);
  switch (rejection.code) {
    case "capacity-exhausted": {
      const full = rejection.entities[0] === a.id ? a : b;
      const n =
        full.limit === 1
          ? "one connection"
          : `${String(full.limit)} connections`;
      return `${name(full)} takes ${n}; delete the old one first`;
    }
    case "duplicate-connection":
      return "These two ports are already connected";
    case "self-loop":
      return "A node cannot connect to itself";
    default:
      return rejection.message;
  }
}

export function createRulesPolicy(): ConnectionPolicy {
  const base = createDefaultConnectionPolicy({ compatible: portsMeet });
  return {
    evaluate(proposal, graph) {
      const outcome = base.evaluate(proposal, graph);
      if (outcome.kind === "reject") {
        const a = graph.getPort(proposal.ends[0].port);
        const b = graph.getPort(proposal.ends[1].port);
        const message = inWords(outcome.rejection, a, b, graph);
        return { kind: "reject", rejection: { ...outcome.rejection, message } };
      }
      if (outcome.kind !== "accept") return outcome;
      // The ends keep the order drawn; the flows say which end is the source.
      const from = dataflow.outputOf(graph, outcome.plan);
      const to = dataflow.inputOf(graph, outcome.plan);
      if (!from || !to) return outcome;
      const fromType = graph.getNode(from.node)?.type;
      const toType = graph.getNode(to.node)?.type;
      if (fromType !== "sensor" || toType !== "controller") return outcome;
      if (graph.getPort(to.port)?.type !== "number") return outcome;
      // A named choice, or the stored kind when the commit is validated again.
      const named = proposal.choice ?? proposal.kind;
      const kind = KINDS.find((k) => k.key === named);
      if (kind) {
        return {
          kind: "accept",
          plan: { ...outcome.plan, connectionKind: kind.key },
        };
      }
      return {
        kind: "choice",
        alternatives: KINDS.map((k) => ({
          ...outcome.plan,
          connectionKind: k.key,
          key: k.key,
          label: k.label,
        })),
      };
    },
  };
}

/** The two ends with the output first, whichever was drawn first. */
function sourceFirst(
  graph: GraphReader,
  ends: readonly [Endpoint, Endpoint],
): readonly [Endpoint, Endpoint] {
  const input = dataflow.inputOf(graph, { ends });
  return input?.port === ends[0].port ? [ends[1], ends[0]] : ends;
}

/** What the page can change while the demo runs. */
export interface BackendService {
  /** Milliseconds before the service answers. */
  delayMs: number;
  /** Refuse every link whose input is on the Logger. */
  refuseLogger: boolean;
  /** Called with each answer, for the panel's log. */
  onVerdict?: (text: string) => void;
}

/**
 * Stands in for a backend the editor cannot know about. The model asks it at most once per
 * proposal and aborts `signal` when nobody wants the answer any more. It reaches the graph
 * through `reader`, a closure over the model created after it.
 */
export function createBackendValidator(
  reader: () => GraphReader | undefined,
  service: BackendService,
): ConnectionValidator {
  return ({ proposal, signal }) =>
    new Promise((resolve) => {
      const asked = performance.now();
      let answered = false;
      const timer = setTimeout(() => {
        answered = true;
        const graph = reader();
        // The input end, read from the flows: a drag can start at either end.
        const ends = graph ? sourceFirst(graph, proposal.ends) : proposal.ends;
        const input = graph && dataflow.inputOf(graph, proposal);
        const into =
          input && graph?.getNode(input.node)?.type === "logger"
            ? input
            : undefined;
        const link = graph
          ? `${portName(graph, ends[0].port)} → ${portName(graph, ends[1].port)}`
          : "a link";
        const after = `${Math.round(performance.now() - asked)} ms`;
        if (service.refuseLogger && into) {
          service.onVerdict?.(`Backend refused ${link} after ${after}`);
          resolve({
            valid: false,
            rejection: rejectionOf(
              "backend-rejected",
              "The backend accepts no new links into the Logger",
              [into.port],
            ),
          });
          return;
        }
        service.onVerdict?.(`Backend allowed ${link} after ${after}`);
        resolve({ valid: true });
      }, service.delayMs);
      signal.addEventListener(
        "abort",
        () => {
          if (answered) return;
          clearTimeout(timer);
          service.onVerdict?.(
            "Backend request withdrawn: the pointer moved on",
          );
        },
        { once: true },
      );
    });
}
