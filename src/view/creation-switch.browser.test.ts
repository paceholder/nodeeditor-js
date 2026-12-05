/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { cleanupScope, makeHost, selNode } from "./browser-support.js";
import { clipboardModel } from "./interact/clipboard/clipboard-fixtures.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

describe("refusing creation for the whole model in the view", () => {
  it("paste and duplicate report unavailable with the reason; copy still works", async () => {
    const model = clipboardModel(undefined, undefined, {
      capabilityDefaults: { create: false },
    });
    const view = mountView(makeHost(600, 400), { model });
    cleanup(() => view.dispose());
    view.selection.replace([selNode("a")]);
    expect(view.commands.run("edit.copy").ok).toBe(true);
    for (const id of ["edit.paste", "edit.duplicate"]) {
      const a = view.commands.availability(id);
      expect(a.available, id).toBe(false);
      if (!a.available) {
        expect(a.rejection.code, id).toBe("not-creatable");
        expect(a.rejection.message, id).toMatch(/capabilityDefaults\.create/);
      }
    }
    const nodes = model.reader.nodes().length;
    expect(view.commands.run("edit.duplicate").ok).toBe(false);
    expect(model.reader.nodes()).toHaveLength(nodes);
  });
});
