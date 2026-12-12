# Spec Delta

## MODIFIED Requirements

### Requirement: ESM package with typed entry points
The library SHALL be published as the MIT-licensed package `@paceholder/nodeeditor-js` containing ESM JavaScript, TypeScript declarations, and explicit exports for the core, dataflow, view, view-advanced, and react entry points. The view entry point SHALL export what an app uses to mount and customize an editor; engine building blocks SHALL be exported only from the view-advanced entry point. The dataflow entry point SHALL depend on the core entry point only, and no other entry point SHALL import it. Each public name SHALL have exactly one entry point that exports it. Plain JavaScript users SHALL NOT need a TypeScript build step.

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
- **WHEN** a bundle imports only the core and view entry points
- **THEN** it contains no code from the dataflow entry point, and the layer check finds no import of it from core, view or react

### Requirement: Examples
The package SHALL ship small complete examples for plain JavaScript, a React application shell, custom geometry and policy (including an image-symbol node with typed ports that have no role), a dataflow graph built with the dataflow entry point, composite ports and references, and external-model and history integration.

#### Scenario: Examples run
- **WHEN** each example is built and opened in a supported browser
- **THEN** it loads without errors and demonstrates its feature
