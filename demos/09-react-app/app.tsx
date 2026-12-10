// The React tree of the page. NodeEditor mounts the view; EditorProvider lets components
// outside it (the panel parts, rendered into the page's sections through portals) use the
// same hooks. Each part says in its heading which hook or component it uses.
import { EditorProvider, NodeEditor } from "@paceholder/nodeeditor-js/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { addLegend } from "../shared/controls.js";
import type { DemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  type Scheme,
  watchScheme,
} from "../shared/scheme.js";
import { ColourReadouts } from "./colour-readout.js";
import { DragValuesProvider } from "./drag-values.js";
import { Inspector } from "./inspector.js";
import type { Demo } from "./model.js";
import { UndoList } from "./undo-list.js";
import { ValueSliders } from "./value-slider.js";

type ThemeChoice = "page" | "dark" | "light";

// Drag a wire near one of its ends to move that end to another port. Kept outside the
// component, so a render passes the same object and the view is not updated for nothing.
const INPUT = { toolOptions: { reconnect: {} } } as const;

function useScheme(): Scheme {
  const [scheme, setScheme] = useState(currentScheme);
  useEffect(() => watchScheme(setScheme), []);
  return scheme;
}

function Settings(props: {
  readonly theme: ThemeChoice;
  readonly onTheme: (choice: ThemeChoice) => void;
  readonly scale: boolean;
  readonly onScale: (on: boolean) => void;
}) {
  const choices: readonly (readonly [ThemeChoice, string])[] = [
    ["page", "Follow the page"],
    ["dark", "Dark"],
    ["light", "Light"],
  ];
  return (
    <>
      <div className="g-setting">
        <span>Editor theme</span>
        <div className="g-radios">
          {choices.map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="theme"
                checked={props.theme === value}
                onChange={() => props.onTheme(value)}
              />{" "}
              {label}
            </label>
          ))}
        </div>
        <p className="g-help">
          The <code>theme</code> prop of NodeEditor: a new value repaints the
          view without remounting it.
        </p>
      </div>
      <div className="g-setting">
        <label>
          <input
            type="checkbox"
            checked={props.scale}
            onChange={(e) => props.onScale(e.currentTarget.checked)}
          />{" "}
          Sliders scale with zoom
        </label>
        <p className="g-help">
          The <code>scale</code> prop of NodeOverlay; off, a slider keeps its
          size.
        </p>
      </div>
    </>
  );
}

export function App(props: {
  readonly demo: Demo;
  readonly settings: HTMLElement;
  readonly state: HTMLElement;
}) {
  const { model, geometry, painters } = props.demo;
  const scheme = useScheme();
  const [choice, setChoice] = useState<ThemeChoice>("page");
  const [scale, setScale] = useState(true);
  const light = choice === "light" || (choice === "page" && scheme === "light");
  return (
    <EditorProvider>
      <DragValuesProvider>
        <NodeEditor
          model={model}
          geometry={geometry}
          painters={painters}
          theme={light ? LIGHT_EDITOR_THEME : {}}
          initialFit
          input={INPUT}
        >
          <ValueSliders
            model={model}
            scale={scale}
            color={light ? "#1f1f24" : "#e8e9ec"}
          />
          <ColourReadouts
            model={model}
            scale={scale}
            color={light ? "#1f1f24" : "#e8e9ec"}
          />
        </NodeEditor>
        {createPortal(
          <Settings
            theme={choice}
            onTheme={setChoice}
            scale={scale}
            onScale={setScale}
          />,
          props.settings,
        )}
        {createPortal(
          <>
            <Inspector model={model} />
            <div className="g-part">
              <h3>Colour · NodeOverlay, useNode</h3>
              <p className="g-help">
                Computed by this page from the wires: the library stores the
                graph; propagating values is the host's job. Each input row
                reads its Value node with useNode; which node is wired to which
                input is read from the model after each change event
                (graph-hooks.ts); a slider's value while it is dragged comes
                from a small React context (drag-values.tsx); the mix itself is
                in mix.ts.
              </p>
            </div>
            <UndoList model={model} />
          </>,
          props.state,
        )}
      </DragValuesProvider>
    </EditorProvider>
  );
}

/** The legend strip is static text, so it is plain DOM. */
export function addReactLegend(page: DemoPage, mod: string): void {
  addLegend(page.legend(), "React", [
    ["NodeOverlay", "slider in a Value node, readout in the Colour node"],
    ["useSelection, useNode", "inspector"],
    ["useCommand, useHistory", "undo and redo"],
  ]);
  addLegend(page.legend(), "Keys", [
    ["`Enter`", "commit a field"],
    ["`Esc`", "drop the edit"],
    [`\`${mod}+Z\` \`${mod}+Shift+Z\``, "undo, redo"],
    ["`Delete`", "delete"],
  ]);
}
