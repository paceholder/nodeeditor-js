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
      "React components inside nodes and in the panel, all editing the same model with " +
      "undo. The model is the store: hooks read it, so no other store is needed. The " +
      "page mixes the colour from the wires.",
    tryThis: [
      "Drag the slider in Red: one drag, one undo step.",
      "Delete the wire from Blue, then wire Green into b.",
      "Select Green and edit it in the inspector.",
      `Press \`${mod}+Z\`: everything steps back together.`,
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
