# Design

## Context

About 6,400 lines in 14 files under `docs/`, plus `README.md`. `architecture.md` mixes
orientation, a QtNodes comparison and design rationale; the guides each re-explain the
model, patches and the adapter in their own words; `spec-coverage.md` and `fable-analysis-and-suggestions.md`
are working notes rather than reader documentation. Diagrams exist only in `architecture.md`.
See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- A reader can go from first page to last without meeting an undefined word.
- Each idea has one home page; other pages link to it.
- Pages work as the source for a later documentation site.

**Non-Goals:**
- The site, the API reference generation and any code change.
- Rewriting the specs or the archived baseline.
- Renaming the API (done in a separate change before this one).

## Decisions

1. **Rework in place, no parallel tree.** Keep the file names where they fit; add only
   `docs/index.md` (reading order) and `docs/glossary.md`. Alternative: a new `docs/handbook/`
   folder. Rejected: it leaves two sets of docs that drift apart.
2. **Folders by kind.** `docs/index.md` and `docs/glossary.md` at the top; `concepts/`
   (architecture), `guides/` (installing, model, synced-model, view, react, groups),
   `reference/` (interaction, format, geometry) and `contributing/` (releasing). File names
   drop the `guide-` prefix (`guides/view.md`). The folders become the menu of a later site.
   Alternative: keep one flat folder with prefixes. Rejected: eight files shared one prefix
   that says nothing, and a site menu needs folders anyway.
3. **Audience line and Previous / Next.** Under the title one line: who the page is for. At
   the bottom one line, as on Read the Docs: "Previous: ... | Next: ...", following the order
   of `docs/index.md`. A script test checks the lines, that the chain equals the index order,
   and the relative links, the way other repository checks work. The old "Read first" line is
   dropped: Previous covers it.
4. **Diagrams as Mermaid in the Markdown.** They diff well and VitePress renders them.
   Alternative: images. Rejected: not reviewable and go stale.
5. **Interfaces diagram shows composition.** The code base forbids inheritance hierarchies,
   so the diagram shows which object holds which and which interface each part implements.
6. **Working notes leave `docs/`.** `spec-coverage.md` (545 lines, a tracker against the
   archived baseline, which is not authoritative) and `fable-analysis-and-suggestions.md` move
   to `docs/archive/`. Readers get the backlog for what is open and a short "what is missing"
   section in the index instead. Decided by the owner.
7. **No comparisons.** The two code bases are independent. Pages explain this library only;
   the QtNodes table, the size comparison and phrases such as "unlike QtNodes" or "Qt gives
   for free" are removed or rewritten as a plain statement of the principle. `AGENTS.md`
   stops describing `architecture.md` as a QtNodes comparison. The sibling checkout stays a
   private behavioural reference for contributors.
8. **Current state only.** `docs/` holds how the library works now. Research and audit notes
   stay with their change under `openspec/changes/`, finished history goes to `docs/archive/`
   and open work lives in `openspec/backlog.md`. "(planned)" markers in pages are replaced by
   one "not built yet" section in the index. Alternative: keep planned sections inline.
   Rejected: a reader cannot tell a feature from a plan.
9. **Vocabulary.** The chain is backend, app code, synced model, view. "Host" and "store" are
   not used for the backend ("host" means the app or the server, "store" a Redux-style state
   container). The guide formerly named host authority is renamed to match.

## Risks / Trade-offs

- A large diff that is hard to review: split by tier, one pull request each.
- Docs drift from code again: the header and link check catches structure, not facts; the
  existing guides' code samples stay covered by the tests that already compile them.
- Some code comments and interface names still say "host" (`CommandHost`, `AutoPanHost` mean an
  object a tool talks to, a different sense); the glossary says so.

## Open Questions

None.
