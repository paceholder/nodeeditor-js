/**
 * Hold to connect: the pairs of ports a snapped node brings together and how long they have
 * been held. Pure: the time comes in as a number with every event, so tests drive it. The
 * move tool keeps a `Hold` in its drag state, and moves the pairs of a confirmed one to the
 * drag's joined pairs, which stay joined wherever the node goes next.
 */
import type { PortId } from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import type { HeldPair } from "../../render/paint/previews/preview-types.js";

/** Connecting ports by holding a node where port snapping has put them together. */
export interface HoldToConnectOptions {
  /** How long the ports must be held together, in ms; 0 confirms at once. */
  readonly holdMs: number;
}

export const DEFAULT_HOLD_TO_CONNECT: HoldToConnectOptions = deepFreeze({
  holdMs: 400,
});

export type Hold =
  | { readonly kind: "none" }
  | {
      /** `confirmed`: held long enough, and every pair is accepted. */
      readonly kind: "holding" | "confirmed";
      readonly pairs: readonly HeldPair[];
      /** When this set of pairs came together, and the last time seen, in ms. */
      readonly since: number;
      readonly now: number;
    };

export const NO_HOLD: Hold = deepFreeze({ kind: "none" });

/** Names a pair by its two ports. */
export const pairKey = (moving: PortId, target: PortId): string =>
  `${moving}>${target}`;

const keyOf = (pairs: readonly HeldPair[]): string =>
  pairs.map((p) => pairKey(p.moving.port, p.target.port)).join(" ");

/** Whether both hold the same pairs, whatever their answers. */
export function samePairs(
  a: readonly HeldPair[],
  b: readonly HeldPair[],
): boolean {
  return keyOf(a) === keyOf(b);
}

/**
 * The hold after an event at `now` (undefined: the event carries no time, so the last one
 * counts). Another set of pairs starts over. The hold is confirmed once it has lasted
 * `holdMs` and the policy accepts every pair: a rejected or unanswered one would touch
 * without a wire next to joined ones, so it keeps them all from connecting.
 */
export function advanceHold(
  hold: Hold,
  pairs: readonly HeldPair[],
  now: number | undefined,
  { holdMs }: HoldToConnectOptions,
): Hold {
  if (pairs.length === 0) return NO_HOLD;
  const time = now ?? (hold.kind === "none" ? 0 : hold.now);
  const since =
    hold.kind !== "none" && samePairs(hold.pairs, pairs) ? hold.since : time;
  const confirmed =
    time - since >= holdMs &&
    pairs.every((p) => p.evaluation.state === "compatible");
  return {
    kind: confirmed ? "confirmed" : "holding",
    pairs,
    since,
    now: time,
  };
}

/**
 * How far a hold has come, 0 to 1; undefined while time alone will not confirm it, because a
 * pair is rejected or unanswered.
 */
export function holdProgress(
  hold: Hold,
  { holdMs }: HoldToConnectOptions,
): number | undefined {
  if (hold.kind === "none") return undefined;
  if (hold.pairs.some((p) => p.evaluation.state !== "compatible"))
    return undefined;
  // A frame's time may lie a little before that of the event that began the hold.
  return Math.min(1, Math.max(0, (hold.now - hold.since) / holdMs));
}
