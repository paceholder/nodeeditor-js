// Demo 9: what React adds on top of the plain view: components inside nodes, and two-way
// editing of node data with undo. The page furniture is the same plain DOM as every demo;
// the editor and the panel parts are one React tree.
import { createRoot } from "react-dom/client";
import { createDemoPage } from "../shared/page.js";
import { App, addReactLegend } from "./app.js";
import { createDemo } from "./model.js";

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "React app",
    dir: "09-react-app",
    description:
      "What React adds: components inside nodes, and two-way editing of node data with " +
      "undo. Red, Green and Blue hold a value each, set with a React slider in the node or " +
      "a React form in the panel; a React readout in the Colour node shows what arrives " +
      "and the mixed colour. The library has no data flow: it stores nodes, ports and " +
      "wires, and this page computes the colour from the wires, as a host would. The model " +
      "is the store: components read it through hooks built on React's " +
      "useSyncExternalStore, so no Redux or other store is needed. Only the value while " +
      "you drag lives in React state, shared through a small context, until the release " +
      "commits it to the model.",
    tryThis: [
      "Drag the slider in Red: the Colour node follows the slider as you drag; the whole drag is one undo step.",
      "Select the wire from Blue and press `Delete`: the Colour node shows b as not connected (0). Then wire Green's out to b: the colour changes at once.",
      "Select Green and type a new title or value in the inspector, then press `Enter`.",
      `Press \`${mod}+Z\`: the slider, the canvas, the form and the colour all step back.`,
    ],
  });
  addReactLegend(page, mod);

  const demo = createDemo();
  const reactRoot = createRoot(page.editor);
  reactRoot.render(
    <App
      demo={demo}
      settings={page.section("settings")}
      state={page.section("state")}
    />,
  );

  return () => {
    reactRoot.unmount();
    demo.model.dispose();
    root.replaceChildren();
  };
}
