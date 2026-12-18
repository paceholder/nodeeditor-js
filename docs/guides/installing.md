# Guide: installing the library in an application

Audience: application developers who add the library to an application.

This page answers how your application gets `@paceholder/nodeeditor-js`: what to depend on,
what the install builds, which TypeScript and Node settings work, and how to keep one copy of
React. The package is ESM only, ships its type declarations and has five entry points:

| Entry point | What it holds |
| --- | --- |
| `@paceholder/nodeeditor-js` | the core: the [model](../glossary.md#model), commands, the file format; runs without a browser |
| `@paceholder/nodeeditor-js/view` | what you need to show a model in the browser and customize it |
| `@paceholder/nodeeditor-js/view/advanced` | the view's building blocks, for custom tools and painters |
| `@paceholder/nodeeditor-js/react` | the React components and hooks |
| `@paceholder/nodeeditor-js/dataflow` | optional: input and output ports, their connection rule and card sides ([guide](dataflow.md)); runs without a browser |

The [architecture page](../concepts/architecture.md#1-the-big-picture) explains how they
depend on each other.

## 1. Where to install it from

This section answers which kinds of dependency work and when to use each.

From the npm registry, which is the normal way:

```bash
npm install @paceholder/nodeeditor-js
```

To try work that is not released yet, depend on the repository on GitHub, pinned to a tag or
to a commit:

```json
{
  "dependencies": {
    "@paceholder/nodeeditor-js": "git+https://github.com/paceholder/nodeeditor-js.git#0.1.0"
  }
}
```

Pin to a tag or a full commit hash, never to a branch, so every install gets the same code.
A tag works only after it has been pushed to the repository.

Two more ways, for local work:

- **A packed tarball.** Run `npm pack` in a checkout, then
  `npm install ./paceholder-nodeeditor-js-<version>.tgz`. It installs the same files the
  registry would. Use it to try a build on one machine.
- **A folder link.** `npm install ../nodeeditor-js`, or a workspace link, points at a
  checkout on your disk. It works only on a machine where that folder exists, so it does not
  suit containers or CI. Read [section 4](#4-react) before you use it with React.

How versions reach the registry is described in [releasing](../contributing/releasing.md).

## 2. What the install builds

This section answers where the built files come from when you install from git.

`dist/` is not committed. A git dependency runs the package's `prepare` script (`tsup`) when
it is installed. npm first installs the library's development dependencies, so the build
tools (`tsup` and TypeScript) are there at that moment. The result is `dist/`, with
JavaScript and `.d.ts` files for every entry point. You run no build step yourself.

So a git install needs network access for those development dependencies, and it takes a few
seconds longer than a registry install. If your package manager skips the build, install the
packed tarball instead: run `npm ci`, `npm run build` and `npm pack` in a checkout.

## 3. TypeScript and Node versions

This section answers which compiler settings and Node versions work.

TypeScript finds the types of the five entry points through the package's `exports` map. So
`tsconfig.json` needs `"moduleResolution": "bundler"` (for code a bundler builds), or
`"node16"` or `"nodenext"` (for code Node runs). The old `"node"` setting (also called
`node10`) does not read `exports` and reports the entry points as not found.

The built files run on Node 20 and later; the package's `engines` field says so. CI builds and
tests the library on Node 20 and Node 22. If your app builds with Vite, use the Node version
your Vite release asks for, which can be newer.

## 4. React

This section answers how to get exactly one copy of React into your bundle.

React 19 or newer is an optional peer dependency (`react` and `react-dom`). The core and the
view install and build without it. The library never bundles React: when your app imports
`@paceholder/nodeeditor-js/react`, it brings its own copy, and the bundle holds exactly one.

A folder link is the exception. The bundler can find a second copy of React next to the
linked source. Tell the bundler to resolve one copy (dedupe or alias), as described in the
[React guide](react.md).

## 5. Checking an install

This section answers how the repository proves that the package installs.

`node scripts/install-check.mjs` in this repository builds, packs and installs the package
into throwaway projects:

- the tarball with React: all five entry points import, build with Vite and type-check with
  `tsc`, and the bundle holds one React;
- the tarball without React: the core and the view install, build and type-check, and the
  dataflow entry imports;
- a linked folder: with the bundler's dedupe setting the bundle holds one React, and without
  it the check sees two (which shows the check can fail);
- a git URL pinned to a commit, in an empty project: the install builds `dist/` with types,
  and all five entry points import.

The check is not part of `npm test`, because it installs packages from the network; CI runs
it as a separate job.

Previous: [The rules of an app](../concepts/rules-together.md) | Next: [The core model](core-model.md)
