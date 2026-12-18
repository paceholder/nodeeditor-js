# Design

## Goal

An app reproduces the left-to-right dataflow editor in a few lines, and the general editor keeps
no idea of input or output. The layer composes ready-made parts for extension points core already
has; it adds no hook to core.

| Old behaviour | Core mechanism | Set by the dataflow entry |
| --- | --- | --- |
| Inputs left, outputs right | `sideOf` on the card | `card()` |
| An input takes one wire | the port's `limit` | `inputPort` gives limit 1 |
| Pressing a full input pulls its wire off | a port at its limit | follows from limit 1 |
| Output joins input only | `compatible` on the default policy | `policy()` |

## Decisions

- **The signature is `{ flow: "input" | "output" }`.** An object, so an app can add fields
  (`{ flow: "input", socket: "image" }`) and still use the layer. `flow` is set by the helper
  and cannot be overridden through the options.
- **The rule is symmetric.** The user may drag from either port and revalidation uses the stored
  order, so the rule checks both orders: one end an output and the other an input. Two ports
  without a flow join each other when their types are equal, so plain ports keep the default
  behaviour; a port with a flow never joins one without.
- **Reasons in words.** Each refusal names both ports by label, else name, else id, and says
  what is wrong. The default policy turns the reason into an `incompatible` rejection.
- **Policy options are the default policy's switches** (`selfLoops`, `parallel`, `kindOf`) and
  not `compatible`. The rule is exported as `compatible` for an app that mixes rules: it writes
  one `compatible` that sends each pair to the right rule.
- **Card sides.** Inputs left and outputs right by default; `inputs` and `outputs` name any side;
  `layout: "vertical"` is shorthand for inputs top and outputs bottom. Ports without a flow go to
  the app's own `sideOf` when given, else to the card's alternation.
- **Readers take a `GraphReader`.** `outputOf` and `inputOf` return the end of a connection whose
  port has that flow, when exactly one end has it; `inputsOf` and `outputsOf` keep the node's
  port order.
- **Layering.** `src/dataflow/` is a layer above the core facade. It imports core only through
  `src/core/index.ts`, and the layer check refuses an import of it from core, view or react.
  Its export list is capped like the other entries.
