/**
 * `@paceholder/nodeeditor-js/dataflow`: the optional layer that gives the words input and
 * output a meaning. Built only from the core entry; core, view and react never import it.
 * It never moves or computes values.
 *
 * The names (`policy`, `card`, `compatible`) are short and generic on purpose: the intended
 * style is a namespace import, `import * as dataflow from "@paceholder/nodeeditor-js/dataflow"`,
 * so they read `dataflow.policy()`, `dataflow.card()`, `dataflow.compatible` and
 * `dataflow.direction`.
 */
export type { DataflowCardOptions } from "./card.js";
export { card } from "./card.js";
export { direction } from "./direction.js";
export type { DataflowPolicyOptions } from "./policy.js";
export { policy } from "./policy.js";
export type { DataflowPortOptions } from "./ports.js";
export { inputPort, outputPort } from "./ports.js";
export { inputOf, inputsOf, outputOf, outputsOf } from "./readers.js";
export { compatible } from "./rule.js";
export type { DataflowSignature } from "./signature.js";
export { flowOf } from "./signature.js";
