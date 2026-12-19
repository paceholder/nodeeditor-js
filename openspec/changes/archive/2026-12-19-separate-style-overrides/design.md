# Design

## Tables

`ThemeTokens` has six override tables instead of two. Each is `Record<string, Partial<StyleTokens>>`, merged per key by `mergeTheme` and `mergePatches` as before (a key set to `undefined` removes it). The names say the kind of key: `nodeTypeOverrides`, `portTypeOverrides`, `connectionKindOverrides`, `nodeOverrides`, `portOverrides`, `connectionOverrides`. They stay code-only, like the old tables.

## Order

| Entity | Layers, last wins |
| --- | --- |
| node | theme, node type, node |
| connection | theme, connection kind, connection |
| port | theme, node type, node, port type, port |

Derived values are worked out after the layers, so a port on a node with its own border takes that border as its colour and the node's fill inside its ring.

## Resolution and caching

`resolveNodeStyle(theme, node)`, `resolvePortStyle(theme, port, node)` and `resolveConnectionStyle(theme, connection)` take the records (only their type or kind and id are read) and replace `resolveStyle(theme, key)` and `StyleKey`. One private function resolves a list of layers: with none it returns the resolved theme; otherwise it caches the result under the layer objects themselves, a chain of `WeakMap`s keyed by each present layer in order, so the same layers give the same object and nothing is mixed twice. A painting loop allocates nothing for an entity with no overrides. `createStyleLookup` becomes three lookups with the same reuse.

Callers that style a port find its node through the reader they already have; a port without its node falls back to the port layers alone.

## Alternatives

- One table keyed by a prefixed name (`port:signal`): rejected, a stringly convention an app can get wrong without an error.
- Ports inheriting only the node's colours: rejected, inheriting the whole node style is one rule and also carries the font and line width.
