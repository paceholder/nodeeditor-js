/**
 * History kept by the backend for the snapshot adapter.
 *
 * No local stack exists and nothing is recorded. Undo and redo call the backend's callbacks
 * and are pending until the backend answers; their effect arrives as an ordinary sync.
 * Availability and labels come from the backend's `historyState` provider, which is read
 * whenever the state is asked for; a `history` event is published after a commit, a sync
 * or an answer whenever the provider's value changed.
 */
import type { OperationId } from "../../base/ids/ids.js";
import type { SubmitResult } from "../../edit/adapter/types.js";
import { readAnswer } from "./host-answer.js";
import { refuse, settlement } from "./submit-flow.js";
import {
  emptyStep,
  historyAnnouncer,
  type SyncHistory,
  stepOrQueue,
  unavailable,
} from "./sync-history.js";
import type { SyncState } from "./sync-state.js";
import type { BackendAnswer, SyncHistoryOptions } from "./sync-types.js";

type BackendHistory = Extract<SyncHistoryOptions, { history: "backend" }>;

const thrown = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export function createBackendSyncHistory(
  state: SyncState,
  backend: BackendHistory,
): SyncHistory {
  const read = () => backend.historyState();
  const announce = historyAnnouncer(state, read);

  function step(kind: "undo" | "redo", operationId: OperationId): SubmitResult {
    const now = read();
    if (!(kind === "undo" ? now.canUndo : now.canRedo))
      return refuse(
        state,
        emptyStep(state, kind, operationId),
        unavailable(now, kind),
      );
    const { settled, resolve } = settlement(state, operationId);
    let answered = false;
    let timer: unknown;
    const finish = (answer: BackendAnswer): void => {
      if (answered || state.disposed) return;
      answered = true;
      if (timer !== undefined) state.timers.clearTimeout(timer);
      if (answer.status === "accepted") {
        resolve({
          ok: true,
          status: "accepted",
          operationId,
          revision: state.displayed.reader.revision(),
          changed: { nodes: [], ports: [], connections: [], groups: [] },
        });
      } else if (answer.status === "rejected") {
        refuse(state, emptyStep(state, kind, operationId), answer.rejection);
        resolve({
          ok: false,
          status: "rejected",
          operationId,
          rejection: answer.rejection,
        });
      } else {
        state.log({
          operationId,
          message: `The backend's ${kind} ${operationId} has an unknown outcome: ${answer.reason}`,
        });
        resolve({
          ok: false,
          status: "unknown",
          operationId,
          reason: answer.reason,
        });
        state.hub.emit("resync-requested", {
          operationId,
          reason: answer.reason,
        });
      }
      announce();
    };
    const unknown = (reason: string) => finish({ status: "unknown", reason });
    let answer: Promise<BackendAnswer>;
    try {
      answer = Promise.resolve(
        (kind === "undo" ? backend.onUndo : backend.onRedo)({ operationId }),
      );
    } catch (error) {
      unknown(`The undo or redo callback threw: ${thrown(error)}`);
      return { status: "pending", operationId, settled };
    }
    const ms = state.timeoutMs;
    if (ms !== undefined)
      timer = state.timers.setTimeout(() => {
        timer = undefined;
        unknown(`The backend did not answer within ${ms} ms`);
      }, ms);
    answer.then(
      (value) => {
        const checked = readAnswer(value);
        if (typeof checked === "string")
          unknown(`The backend answered with a malformed value: ${checked}`);
        else finish(checked);
      },
      (error: unknown) =>
        unknown(`The undo or redo callback failed: ${thrown(error)}`),
    );
    return { status: "pending", operationId, settled };
  }

  return {
    committed: () => {},
    settled: () => {},
    announce,
    undo: () => stepOrQueue(state, "undo", step),
    redo: () => stepOrQueue(state, "redo", step),
    state: read,
    clear: () => {},
  };
}
