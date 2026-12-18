# The rules of an app, in one place

Audience: everyone who writes rules for an editor.

An app puts its rules into the model as options of `createGraphModel`. Each rule is a separate
hook, so you can use one and ignore the rest. Each hook gets whole records, so it can read a
port's signature or a node's payload.

| Hook | Decides | Answers |
| --- | --- | --- |
| `connectionPolicy` | may two ports join, and with what plan | accept, reject, choice or pending |
| `capabilityPolicy` | what a node may do: move, resize, delete | `true`, `false`, or `undefined` to ask the next layer |
| `sizeLimits` | the smallest and largest size of one node | limits, or `undefined` to keep the type's |
| `addValidator` | whether any staged change may commit | a rejection, or `undefined` |
| `connectionValidator` | the backend's verdict on a connection | `{ valid: true }` or `{ valid: false, rejection }` |

## One rule at a time

**Which ports may join.** The default policy does the generic checks; your function adds the
meaning. For inputs and outputs, `dataflow.policy()` is this policy with the dataflow rule
already in place.

```ts
const connections = createDefaultConnectionPolicy({
  compatible: (a, b) => sameDomain(a, b) || "the domains differ",   // true, or the reason
});
```

**What a node may do.** Answer for the actions you care about, and defer on the rest.

```ts
const capabilities: CapabilityPolicy = {
  decide: (action, node) => (action === "delete" && isLocked(node) ? false : undefined),
};
```

**How big a node may be.**

```ts
const sizes: SizeLimitPolicy = (node) =>
  isIcon(node) ? { min: { width: 40, height: 40 }, max: { width: 40, height: 40 } } : undefined;
```

**Any change, as a last check.** The validator sees the graph as it will be after the patch.

```ts
const limitNodes: PatchValidator = {
  validate: (staged) =>
    staged.nodes().length > 500
      ? rejectionOf("limit-exceeded", "A document holds at most 500 nodes")
      : undefined,
};
```

**The backend's say on a connection.** The answer comes later, and the connection stays pending until it arrives.

```ts
const askBackend: ConnectionValidator = async (request) => {
  const answer = await backend.checkConnection(request);
  return answer.ok
    ? { valid: true }
    : { valid: false, rejection: rejectionOf("backend-rejected", answer.message) };
};
```

## All together

```ts
const model = createGraphModel({
  registry,
  connectionPolicy: connections,       // which ports join
  capabilityPolicy: capabilities,      // what a node may do
  capabilityDefaults: { resize: false },   // the default for every node
  sizeLimits: sizes,                   // how big a node may be
  connectionValidator: askBackend,     // the backend's verdict
  timeoutMs: 3000,                     // how long to wait for it
});
const stopLimit = model.addValidator(limitNodes);   // returns a function that removes it
```

## The order in which they decide

1. **Planning.** A command such as `connect` asks the connection policy for a plan. With a
   `connectionValidator`, the policy reads the backend's verdicts from a cache. A verdict that is
   missing makes the command answer `unverified` and list what to request; the answer comes
   later, and the policy then uses it. A committed change drops every cached verdict that touches the proposal's two ports or their
   nodes, and a change elsewhere keeps them. A rule on the backend that looks at more than those
   two ports and their nodes can therefore go stale. When a port's signature changes, the policy
   (with `compatible`) re-checks the port's connections at commit, but a verdict the backend
   already gave for one of them is not asked for again: the backend is the authority, as for a
   pushed snapshot.
2. **Validating the patch.** The planned patch passes the validators in the order they were
   registered. The built-in ones come first: the capability check (read-only, your
   `capabilityPolicy`, the node's own settings, the type's, then `capabilityDefaults`; `undefined`
   from a layer means "ask the next"), then a re-check of the connections that the patch touches.
   Your validators from `addValidator` follow, and they see the graph as it will be after the patch.
3. **Commit.** The first refusal ends the edit. Nothing changes and no history entry is made.

## What does not belong here

- The drawing side has its own settings: how much detail to draw at a zoom level, themes and
  painters. They are options of the view and never decide what the model accepts.
- Switches such as `selfLoops` and `parallel` are options of the default connection policy,
  and `dataflow.policy()` takes them too.

Previous: [Applying it](applying-it.md) | Next: [Installing](../guides/installing.md)
