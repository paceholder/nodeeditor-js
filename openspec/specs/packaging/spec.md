# packaging Specification

## Purpose

Defines how the library is distributed: the @paceholder/nodeeditor-js package, its entry points and
peer dependencies, runtime independence from servers and frameworks, examples, the support
matrix, and deployment-friendly optional assets.

## Requirements

### Requirement: ESM package with typed entry points
The library SHALL be published as the MIT-licensed package `@paceholder/nodeeditor-js` containing ESM JavaScript, TypeScript declarations, and explicit exports for the core, view, view-advanced, react and dataflow entry points. The view entry point SHALL export what app code uses to mount and customize an editor; engine building blocks SHALL be exported only from the view-advanced entry point. The dataflow entry point SHALL depend on the core entry point only, and no other entry point SHALL import it. Each public name SHALL have exactly one entry point that exports it. Plain JavaScript users SHALL NOT need a TypeScript build step.

#### Scenario: Plain JavaScript import
- **WHEN** a plain JavaScript module imports `@paceholder/nodeeditor-js` and `@paceholder/nodeeditor-js/view` from a static page
- **THEN** both resolve without a build step and type declarations are available to TypeScript users

#### Scenario: Unexported path
- **WHEN** a consumer imports an internal path that is not listed in the package exports
- **THEN** module resolution fails

#### Scenario: One import path per name
- **WHEN** the export lists of all entry points are compared
- **THEN** no name is exported by more than one entry point, and neither the view nor the dataflow entry point re-exports core names

#### Scenario: Building blocks are separate
- **WHEN** an app mounts an editor with custom node painters, geometry, connection policy and tools
- **THEN** every import it needs comes from `@paceholder/nodeeditor-js` and `@paceholder/nodeeditor-js/view`, and none from `@paceholder/nodeeditor-js/view/advanced`

#### Scenario: Dataflow stays optional
- **WHEN** an app imports only the core and view entry points
- **THEN** its bundle holds no code from the dataflow entry point, and the layer check finds no import of the dataflow entry point from core, view or react

### Requirement: No required infrastructure
The library SHALL NOT require an application server, framework store, router, theme system, mandatory WASM, or startup network access. The minimal local example SHALL work from ordinary static hosting.

#### Scenario: Offline static example
- **WHEN** the minimal example is served from a local static file server with networking disabled
- **THEN** the editor loads and edits a graph

### Requirement: Headless core in Node
The core entry point SHALL be importable and testable in Node without DOM or browser globals. Browser-only setup SHALL occur only during explicit view mounting.

#### Scenario: Core typecheck without DOM
- **WHEN** the core sources are type-checked with only the ES2022 library and no DOM types
- **THEN** type checking succeeds

### Requirement: Examples
The package SHALL ship small complete examples for plain JavaScript, a React application shell, custom geometry and policy (including an image-symbol node with typed ports that carry signatures and placements), composite ports and references, and external-model and history integration.

#### Scenario: Examples run
- **WHEN** each example is built and opened in a supported browser
- **THEN** it loads without errors and demonstrates its feature

### Requirement: No global side effects
The library SHALL NOT apply global CSS resets, require fonts, bundle React, create application singletons, or resolve remote assets implicitly. Style injection or scoping and peer dependencies SHALL be documented.

#### Scenario: The app's page styles untouched
- **WHEN** an editor is mounted on a page with its own styles
- **THEN** no style outside the editor container changes

### Requirement: Published support and versioning policy
Before R1 the project SHALL publish its tested support matrix (current and previous stable Chromium, Firefox, and Safari; React 19; ES2022; Node 20 or later), feature detection and fallbacks, license and dependency notices, bundle measurements, and API versioning policy.

#### Scenario: Matrix covered by CI
- **WHEN** the release checklist is evaluated
- **THEN** the browser tests run on each listed browser engine and the headless tests run on Node 20

### Requirement: Configurable optional assets
Optional workers, router, and renderer assets SHALL be explicitly configurable for bundlers, CSP, offline deployments, and embedded webviews. Ordinary editing SHALL NOT require shared-memory features.

#### Scenario: Worker unavailable
- **WHEN** the configured worker cannot be created under a restrictive CSP
- **THEN** the editor falls back to main-thread work and reports the fallback

#### Scenario: No cross-origin isolation
- **WHEN** the page is not cross-origin isolated
- **THEN** all editing features work

### Requirement: Tree-shakable features and default preset (SHOULD)
Optional features SHALL be tree-shakable, and a default preset SHALL provide usable basic tools without manual assembly.

#### Scenario: Unused router not bundled
- **WHEN** an application uses only straight connections and the default preset
- **THEN** the orthogonal router code is absent from its production bundle

### Requirement: Published package
The library SHALL be publishable to the npm registry as the scoped package `@paceholder/nodeeditor-js` with public access. The package SHALL NOT be marked private. The published tarball SHALL contain only the built `dist/` output, `package.json`, `README.md` and `LICENSE`, and SHALL NOT contain sources, tests, examples, documentation or scripts. Its `version` SHALL equal the release tag name, and the automated release SHALL refuse to publish when they differ and SHALL publish with a provenance attestation. The release procedure SHALL be documented.

#### Scenario: Tarball contents
- **WHEN** the file list of `npm pack --dry-run` is read
- **THEN** every file is under `dist/` or is `package.json`, `README.md` or `LICENSE`

#### Scenario: Public scoped metadata
- **WHEN** `package.json` is read
- **THEN** the name is `@paceholder/nodeeditor-js`, `private` is absent and `publishConfig.access` is `public`

#### Scenario: Tag differs from version
- **WHEN** a release is triggered by a tag whose name differs from the package version
- **THEN** the release fails before publishing

### Requirement: Consumable build
The built `dist/` output SHALL install and build in a fresh consumer project that uses a
current Vite and TypeScript, with React 19 as an optional peer dependency and no import-time
side effects. The package SHALL be ESM only and ship its type declarations. A dependency on the
git repository, pinned to a tag or commit, SHALL produce a working `dist/` through a build step
that runs at install time, with the build tools available at that time; this matters for apps
that build in containers and CI, where a sibling folder does not exist. The consumption path (git dependency, packed tarball,
registry status) SHALL be documented.

#### Scenario: Packed tarball
- **WHEN** `npm pack` output is installed in a fresh project and imports every entry point
- **THEN** `vite build` and `tsc --noEmit` succeed, and a bundle that imports only the core entry point contains no code from the view or react entry points

#### Scenario: Git install
- **WHEN** a fresh empty project installs the library from a git URL pinned to a commit and imports the core, view, view-advanced and react entry points
- **THEN** every import resolves to built files with types, with no manual build step

#### Scenario: The consumer bundle contains exactly one React copy
- **WHEN** a consumer project that depends on the library and on React 19 is bundled with Vite, including when the library is linked from a folder instead of installed
- **THEN** the bundle contains exactly one copy of React, the one the consumer's own components use, because React is a peer dependency of the library and is never bundled into `dist/`

#### Scenario: Missing React
- **WHEN** the consumer imports only core and view without React installed
- **THEN** installation and build succeed

### Requirement: README tells a newcomer how to start
The README that ships in the package SHALL show a short example that creates a model and mounts a view, a short React example, a stability statement, the line "ESM only, Node 20+, evergreen browsers", and a note that TypeScript needs `moduleResolution` set to `bundler`, `node16` or `nodenext`.

#### Scenario: Required content
- **WHEN** the README is read
- **THEN** it contains a core-and-view example, a React example, the support line and the module resolution note

### Requirement: README makes only true, resolvable statements
The README SHALL link to documentation only by absolute address, SHALL NOT present contributor commands as the quick start, SHALL NOT claim availability that is not true, and SHALL NOT name a demo address that does not exist.

#### Scenario: Links resolve outside the repository
- **WHEN** the README is read on a page that is not inside the repository checkout
- **THEN** every link to documentation is an absolute address

### Requirement: Client directive on the React entry
The built React entry point SHALL begin with the `"use client"` directive so that a server-component framework treats it as client code, and no other built entry point SHALL carry the directive.

#### Scenario: First line of the built files
- **WHEN** the first line of each built entry file is read
- **THEN** the React entry's is `"use client";` and the others' are not

### Requirement: Guarded release automation
The release workflow SHALL run in a protected `release` environment, SHALL refuse to publish when the tagged commit is not on the `main` branch, SHALL reference every third-party action by full commit identifier with the version in a comment, SHALL install an exact npm version, and SHALL stage a version with a pre-release part under the `next` distribution tag. The release workflow SHALL only stage a version on the registry, which means submitting it so that nobody can install it until a maintainer approves it with two-factor authentication, and SHALL NOT publish a version directly. The check workflow SHALL grant only read access to repository contents.

#### Scenario: Pre-release tag
- **WHEN** the package version is `1.0.0-rc.1`
- **THEN** the staging command passes `--tag next`

#### Scenario: Staged, not published
- **WHEN** the release workflow has passed its checks for a pushed version tag
- **THEN** it runs `npm stage publish`, no step runs `npm publish`, and the version is installable only after a maintainer approves it

### Requirement: Project policy files
The repository SHALL contain a changelog, a security policy that says how to report a vulnerability, and contribution instructions, and none of these three files SHALL be shipped in the published package. The package manifest SHALL name an author and the address of the public repository, and SHALL list `@types/react` as an optional peer dependency.

#### Scenario: Optional type peer
- **WHEN** `package.json` is read
- **THEN** `@types/react` is a peer dependency marked optional

### Requirement: One source-map reference per built file
Each built JavaScript file SHALL end with at most one source-map comment.

#### Scenario: Duplicate comment
- **WHEN** the last lines of every built JavaScript file are read
- **THEN** none contains two source-map comments

### Requirement: Entries export only names an app needs
Each public entry point SHALL export only names an app needs to mount, configure or extend the editor, including the names for writing a custom geometry, router, painter, connection policy, tool or model adapter. A name only the library's own modules use, such as a low-level math helper, a finiteness predicate or an internal gesture step, SHALL NOT be exported. The number of exported names and of runtime values per entry SHALL NOT exceed a ceiling the repository states and checks.

#### Scenario: Removed internal name stays out
- **WHEN** the entries are built
- **THEN** none of the names recorded as removed internal helpers is exported by any entry

#### Scenario: Growth needs a decision
- **WHEN** a change adds an export so that an entry has more exported names than its stated ceiling
- **THEN** the repository tests fail until the ceiling is raised in the same change

### Requirement: Live demo site
A workflow SHALL build the demo site from the `main` branch with the script `demo:site` on every push to it and deploy the result as the project's GitHub Pages site; a pull request to `main` SHALL only build it. Only the deploy job SHALL have write access, limited to the Pages site and the identity token the deploy needs; the build job SHALL only read repository contents. Every third-party action in the workflow SHALL be referenced by full commit identifier with the version in a comment.

#### Scenario: Push to main
- **WHEN** a commit is pushed to `main`
- **THEN** the workflow builds the demo and deploys it to the Pages site

#### Scenario: Pull request
- **WHEN** a pull request to `main` is opened or updated
- **THEN** the workflow builds the demo and deploys nothing

#### Scenario: Least access
- **WHEN** the workflow file is read
- **THEN** the build job can only read contents, and only the deploy job may write to Pages and request an identity token

### Requirement: Demo gallery
The repository SHALL contain a demo gallery: an index page and one small page per feature area, each built only on the public entry points. The live demo site SHALL serve the gallery index at its root and SHALL serve no page that lacks the gallery's explanation of what it shows. A browser test SHALL mount every gallery demo and fail on any console error.

#### Scenario: Every demo mounts cleanly
- **WHEN** the browser tests run
- **THEN** each demo in the catalog mounts, paints and disposes without a console error and leaves its container empty

#### Scenario: Public API only
- **WHEN** a gallery file imports from the library's source folder instead of a package entry point
- **THEN** a test fails and names the file

#### Scenario: Index lists every demo
- **WHEN** the index page is opened
- **THEN** it links every demo in the catalog

### Requirement: Demo pages explain themselves
Each gallery demo page SHALL show, beside the editor, a short description, steps to try, a link to its source, and, where the demo has them, settings that change it live with a line of explanation each and a legend for what the picture shows.

#### Scenario: A setting changes the demo
- **WHEN** a visitor changes a setting in a demo's side panel
- **THEN** the editor shows the change at once, and the line beside the setting says what it does

### Requirement: README shows the editor
The README SHALL open with a picture of the editor, referenced by an absolute address, that links to the live demo, and SHALL name the live demo address and say that the demo is built from `main`.

#### Scenario: Picture and link
- **WHEN** the README is read on npm or GitHub
- **THEN** a picture of the editor is shown above the first section and links to the live demo
