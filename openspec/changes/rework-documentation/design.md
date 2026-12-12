# Design

## Context

About 6,400 lines in 14 files under `docs/`, plus `README.md`. `architecture.md` mixes
orientation, the QtNodes comparison and design rationale; the guides each re-explain the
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
- Renaming the API (a separate, undecided change).

## Decisions

1. **Rework in place, no parallel tree.** Keep the file names where they fit; add only
   `docs/index.md` (reading order) and `docs/glossary.md`. Alternative: a new `docs/handbook/`
   folder. Rejected: it leaves two sets of docs that drift apart.
2. **Three tiers of pages.** Concepts (what and why: index, glossary, architecture, where
   code runs), guides (how: model, host authority, view, React, groups, installing, releasing)
   and reference (interaction, format, geometry). Each page names its tier in its header.
3. **Page header.** Three lines under the title: Audience, Read first, Next. A script test
   checks them and the relative links, the way other repository checks work.
4. **Diagrams as Mermaid in the Markdown.** They diff well and VitePress renders them.
   Alternative: images. Rejected: not reviewable and go stale.
5. **Interfaces diagram shows composition.** The code base forbids inheritance hierarchies,
   so the diagram shows which object holds which and which interface each part implements.
6. **Working notes leave `docs/`.** `spec-coverage.md` and `fable-analysis-and-suggestions.md`
   are not for readers. Decide per file: archive, or keep as a clearly marked contributor page.
7. **Order against the rename.** If the terminology change is accepted, it is applied first;
   otherwise the docs ship with the current names and the glossary notes the terms that are
   used loosely in code.

## Risks / Trade-offs

- A large diff that is hard to review: split by tier, one pull request each.
- Docs drift from code again: the header and link check catches structure, not facts; the
  existing guides' code samples stay covered by the tests that already compile them.
- Writing before the rename means rewriting terms later: mitigated by decision 7.

## Open Questions

- Is the rename accepted, and when does it land?
- What happens to `spec-coverage.md` and `fable-analysis-and-suggestions.md` (decision 6)?
