# Style by data

Status: for analysis. Nothing is decided; this records the question and the options so the
owner can choose later.

## Why

Today a node, port or connection gets its look from the theme and from override tables keyed by
its type, kind or ID. An app often wants the look to follow something the node holds instead:
a disabled block drawn greyed, a parameter out of range drawn amber, a node owned by another
user drawn with that user's colour. With types and IDs only, the app has to rewrite
`nodeOverrides` whenever that data changes: one theme change per affected node, kept in step
by hand.

The common case, a node that is in error or has a warning, is already covered by the node
status record (`status: { level, message }`), which the decoration policy draws as a status
border. This proposal is about everything beyond that.

## The question

Where does the choice "this entity is drawn in style X" live?

### Option A: a style key stored in the document

Each node (and maybe port and connection) gets an optional `style` field, like the one groups
already have, and the theme gets tables keyed by it (`nodeStyles: { disabled: {...} }`).

- Plus: simple; the same mechanism as groups; survives save and load; every view of the
  document agrees.
- Minus: style becomes part of the document, so changing it is an edit with a history entry
  and a patch; two views cannot show the same node differently; the app has to keep the key
  in step with the data it derives from, in its own commands.
- Open: is a style change undoable? Does it travel in copy and paste? Does a backend that
  owns the document have to store it?

### Option B: a view function from data to a style key

The view takes `styleKeyOf(entity) => string | undefined` (one per kind of entity), called
when painting, and the theme gets tables keyed by its answer. The function reads whatever the
entity holds (payload, status, the app's own state).

- Plus: nothing new in the document, no history entries; each view decides; the look follows
  the data the moment it changes.
- Minus: the view must know when the answer changes (an app state outside the model needs a
  way to ask for a repaint); a function called on every paint must be cheap and its keys few,
  or the style cache grows; a saved document does not carry the look.
- Open: one function or one per kind; the order against the existing tables (after the type,
  before the ID?); how an answer that depends on state outside the model invalidates.

### Both

A stored key for looks that are part of the document (an annotation colour the user picked),
a function for looks derived from data. Costs two mechanisms.

### Open: tables or selector rules

A second question sits under the first: how the theme matches looks to entities.

- **Tables (today):** fixed places keyed by node type, node ID, port type, port ID,
  connection kind and connection ID, in a fixed, documented order. Data would add one more
  key, for example a class table between the node type and the node ID.
- **Selector rules:** an ordered stylesheet whose rules match by type, class, state or data
  (`node[type = "pump"].disabled`); when several match, the most specific wins, as in CSS.

Rules can express any condition; tables only what they have a key for. Tables are typed and
predictable ("why is this node red" has at most five answers, in order); rules need a small
matching language and bring specificity puzzles. Both can be fast: rules can be evaluated
once per entity and cached, but the cache has to be cleared whenever the data a rule reads
changes. Going from tables to rules later is an extension; going back takes features away.

A canvas cannot use CSS directly: the theme reads CSS custom properties from the editor's
element and turns them into tokens, and that bridge carries values for the whole editor only.
If looks by type or class should come from the page's stylesheet, the browser could be the
rule engine: hidden elements carry a class combination in use (`ne-node pump disabled`), the
page styles them with ordinary selectors, and the view reads the resulting custom properties
once per combination and caches them. Matching and specificity are the browser's; painting
still sees only finished values; the cost is a style read per new combination, when the
theme or the page changes.

Recommendation: keep the tables and give data its effect through a class key (option B
returning class names, or option A storing them), with rules left possible if a real need
appears. Not decided.

## Not in scope

- The status border, which already follows the node status record.
- Behaviour constants (hover growth, reaction distances, callout and card sizes), a separate
  question.

## Next step

The owner picks A, B or both; then this becomes a full proposal with a spec and tasks.
