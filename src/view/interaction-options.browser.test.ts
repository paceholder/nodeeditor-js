import { describe, expect, it } from "vitest";
import { createGraphModel } from "../core/index.js";
import { cleanupScope, makeHost } from "./browser-support.js";
import {
  DEFAULT_INTERACTION_OPTIONS,
  type InteractionOptionsInput,
  mountView,
} from "./index.js";

const cleanup = cleanupScope();

function mount(
  model = createGraphModel(),
  interaction?: InteractionOptionsInput,
) {
  const view = mountView(makeHost(400, 300), {
    model,
    ...(interaction ? { interaction } : {}),
  });
  cleanup(() => view.dispose());
  return view;
}

describe("interaction options in one place", () => {
  it("a view has the settings given at mount and the default of every other one", () => {
    expect(mount().interactionOptions()).toEqual(DEFAULT_INTERACTION_OPTIONS);
    expect(
      mount(undefined, {
        gridStep: 20,
        reconnect: {},
      }).interactionOptions(),
    ).toEqual({
      ...DEFAULT_INTERACTION_OPTIONS,
      gridStep: 20,
      reconnect: { onEmptyDrop: "cancel" },
    });
  });

  it("two views of one model have settings of their own", () => {
    const model = createGraphModel();
    const first = mount(model, { gridStep: 20 });
    const second = mount(model, { gridStep: 5 });
    first.setInteractionOptions({ snapMode: "free" });
    expect(second.interactionOptions()).toMatchObject({
      gridStep: 5,
      snapMode: "grid",
    });
    expect(first.interactionOptions()).toMatchObject({
      gridStep: 20,
      snapMode: "free",
    });
  });

  it("the painters of the interaction layer have a name of their own, so `interaction` means only the options", () => {
    const view = mount();
    expect("interaction" in view).toBe(false);
    expect(Object.keys(view.interactionPainters)).toEqual(["add"]);
  });

  it("the view has no member under an old name", () => {
    const view = mount();
    for (const old of [
      "toolOptions",
      "setToolOptions",
      "interaction",
      "routes",
    ])
      expect(old in view, old).toBe(false);
    expect(view.routers.defaultRouter).toBeDefined();
    // @ts-expect-error the settings are no longer part of `input`
    mountView(makeHost(400, 300), { input: { toolOptions: {} } }).dispose();
    // @ts-expect-error the item state is no longer called viewState
    mountView(makeHost(400, 300), { viewState: undefined }).dispose();
    // @ts-expect-error the free mode is no longer called off
    view.setInteractionOptions({ snapMode: "off" });
  });
});
