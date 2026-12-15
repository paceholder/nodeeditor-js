# Proposal

## Why

An app that switches its theme by setting an attribute or a class, or by loading a stylesheet,
has to tell the view when the new values are in place, because the view cannot see a stylesheet
finish loading. Today it calls `refreshTheme()` on the view handle from a component written
for that. In a React app the theme is state, and the usual way to react to state is a prop.

## What Changes

- The React `NodeEditor` takes an optional `themeKey` prop, a string or a number. When its value
  changes, the view reads the page's `--nodeeditor-*` custom properties again, after the commit
  and every effect of it, so an attribute or class set by a component above is already in place.
  The first value is ignored. The prop is a live one: no remount.
- `refreshTheme()` stays for code outside React.

## Capabilities

### Modified Capabilities

- `react-integration`: the mount component's live props gain `themeKey`.

## Impact

`src/react/node-editor.ts`, `src/react/node-editor-props.ts`, `docs/guides/react.md`,
`docs/guides/theming.md`, `CHANGELOG.md`.
