// The React tree of the page. NodeEditor mounts the view; EditorProvider lets components
// outside it (the panel parts, rendered into the page's sections through portals) use the
// same hooks. Each part says in its heading which hook or component it uses.
import { EditorProvider, NodeEditor } from "@paceholder/nodeeditor-js/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { addLegend } from "../shared/controls.js";
import type { DemoPage } from "../shared/page.js";
import { ColourReadouts } from "./colour-readout.js";
import { DragValuesProvider } from "./drag-values.js";
import { Inspector } from "./inspector.js";
import type { Demo } from "./model.js";
import { UndoList } from "./undo-list.js";
import { ValueSliders } from "./value-slider.js";

type ThemeChoice = "page" | "dark" | "light";

/** The class that fixes the colour scheme of the editor; the tokens' `light-dark()` follows it. */
const SCHEME_CLASS: Readonly<Record<ThemeChoice, string | undefined>> = {
  page: undefined,
  dark: "g-scheme-dark",
  light: "g-scheme-light",
};

// The node text follows the colour scheme of the editor, like the tokens.
const TEXT = "light-dark(#1f1f24, #e8e9ec)";

// Drag a wire near one of its ends to move that end to another port. Kept outside the
// component, so a render passes the same object and the view is not updated for nothing.
const INTERACTION = { reconnect: {} } as const;

function Settings(props: {
  readonly theme: ThemeChoice;
  readonly onTheme: (choice: ThemeChoice) => void;
}) {
  const choices: readonly (readonly [ThemeChoice, string])[] = [
    ["page", "Follow the page"],
    ["dark", "Dark"],
    ["light", "Light"],
  ];
  return (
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
        A class on the component: the colours are CSS custom properties, so no
        remount and no
        <code>theme</code> prop.
      </p>
    </div>
  );
}

export function App(props: {
  readonly demo: Demo;
  readonly settings: HTMLElement;
  readonly state: HTMLElement;
}) {
  const { model, geometry, painters, decorations } = props.demo;
  const [choice, setChoice] = useState<ThemeChoice>("page");
  return (
    <EditorProvider>
      <DragValuesProvider>
        <NodeEditor
          model={model}
          geometry={geometry}
          painters={painters}
          decorations={decorations}
          {...(SCHEME_CLASS[choice] ? { className: SCHEME_CLASS[choice] } : {})}
          initialFit
          interaction={INTERACTION}
        >
          <ValueSliders model={model} color={TEXT} />
          <ColourReadouts model={model} color={TEXT} />
        </NodeEditor>
        {createPortal(
          <Settings theme={choice} onTheme={setChoice} />,
          props.settings,
        )}
        {createPortal(
          <>
            <Inspector model={model} />
            <div className="g-part">
              <h3>Colour · NodeOverlay, useNode</h3>
              <p className="g-help">
                Computed by this page from the wires, not by the library
                (mix.ts).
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
