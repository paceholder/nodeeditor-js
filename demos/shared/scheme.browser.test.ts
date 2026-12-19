import { afterEach, describe, expect, it } from "vitest";
import { createSchemeSwitch, resolvedScheme, schemeChoice } from "./scheme.js";

afterEach(() => localStorage.removeItem("nodeeditor-demos:scheme"));

const click = (group: HTMLElement, label: string) =>
  [...group.querySelectorAll("button")]
    .find((b) => b.textContent === label)
    ?.click();

describe("the gallery's colour scheme switch", () => {
  it("light or dark is set on the page root and kept for the next page; auto follows the system again", () => {
    const group = createSchemeSwitch();
    document.body.append(group);
    click(group, "Dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(schemeChoice()).toBe("dark");
    expect(resolvedScheme()).toBe("dark");
    click(group, "Light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(group.querySelector('[aria-checked="true"]')?.textContent).toBe(
      "Light",
    );
    click(group, "Auto");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(schemeChoice()).toBe("auto");
    group.remove();
  });

  it("an editor token pair follows the choice", () => {
    const probe = document.createElement("div");
    probe.style.color = "light-dark(rgb(1, 2, 3), rgb(4, 5, 6))";
    document.body.append(probe);
    const group = createSchemeSwitch();
    click(group, "Dark");
    expect(getComputedStyle(probe).color).toBe("rgb(4, 5, 6)");
    click(group, "Light");
    expect(getComputedStyle(probe).color).toBe("rgb(1, 2, 3)");
    probe.remove();
  });
});
