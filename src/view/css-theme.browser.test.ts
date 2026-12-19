/// <reference types="@vitest/browser-playwright" />

import { describe, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import {
  createGeometryRegistry,
  createImageSymbolGeometry,
} from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  until,
} from "./browser-support.js";
import { mountView } from "./mount-view.js";
import { createImageSymbolPainter } from "./render/presets/image-symbol-painter.js";
import { createPainterRegistries } from "./render/registries/painters.js";
import { resolveTheme } from "./render/theme/resolve-style.js";
import { DEFAULT_THEME } from "./render/theme/tokens.js";
import type { ViewOptions } from "./view-types.js";

const cleanup = cleanupScope();

/** A style sheet in the page for the length of the test. */
function sheet(css: string): HTMLStyleElement {
  const el = document.createElement("style");
  el.textContent = css;
  document.head.append(el);
  cleanup(() => el.remove());
  return el;
}

/** A container whose inline style carries the given properties. */
function hostWith(style: string, size = [400, 300] as const): HTMLElement {
  const host = makeHost(size[0], size[1]);
  host.style.cssText += style;
  return host;
}

function mount(host: HTMLElement, options: Partial<ViewOptions> = {}) {
  const view = mountView(host, {
    model: buildModel([twoPortNode("a", 100, 100)]),
    ...options,
  });
  cleanup(() => view.dispose());
  return view;
}

const background = (view: ReturnType<typeof mount>) =>
  pixelAt(view.canvases.background, 307, 33).slice(0, 3);

describe("reading the theme from CSS custom properties", () => {
  it("colours, numbers, the dash pattern, the font and the port shape come from the element's properties", () => {
    const view = mount(
      hostWith(
        "--nodeeditor-node-fill:#102030;--nodeeditor-connection-width:3;--nodeeditor-connection-dash:6 3;--nodeeditor-font:14px serif;--nodeeditor-port-shape:square;--nodeeditor-node-radius:9px",
      ),
    );
    expect(view.theme()).toMatchObject({
      nodeFill: "#102030",
      connectionWidth: 3,
      connectionDash: [6, 3],
      font: "14px serif",
      portShape: "square",
      nodeRadius: 9,
    });
  });

  it("an app's own variable reached through var() feeds the token, with no library option", () => {
    sheet(".app { --card: #203040; --brand: #aa5500 }");
    const host = hostWith(
      "--nodeeditor-node-fill:var(--card);--nodeeditor-selection-color:var(--brand)",
    );
    host.classList.add("app");
    expect(mount(host).theme()).toMatchObject({
      nodeFill: "#203040",
      selectionColor: "#aa5500",
    });
  });

  it("light-dark() follows the colour scheme of the element, and a change of it is noticed by itself", async () => {
    const host = hostWith(
      "color-scheme:light;--nodeeditor-background-color:light-dark(#f7f7f8,#1e2024)",
    );
    const view = mount(host);
    await frames();
    expect(view.theme().backgroundColor).toBe("#f7f7f8");
    expect(background(view)).toEqual([0xf7, 0xf7, 0xf8]);
    host.style.colorScheme = "dark";
    await frames();
    expect(view.theme().backgroundColor).toBe("#1e2024");
    expect(background(view)).toEqual([0x1e, 0x20, 0x24]);
  });

  it("light-dark() under color-scheme: light dark follows the system's colour scheme", {
    tags: ["chromium"],
  }, async () => {
    const emulate = (value: "light" | "dark") =>
      cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value }],
      });
    await emulate("light");
    cleanup(async () => {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] });
    });
    const view = mount(
      hostWith(
        "color-scheme:light dark;--nodeeditor-background-color:light-dark(#f7f7f8,#1e2024)",
      ),
    );
    await frames();
    expect(view.theme().backgroundColor).toBe("#f7f7f8");
    await emulate("dark");
    await until(() => view.theme().backgroundColor === "#1e2024");
    await emulate("light");
    await until(() => view.theme().backgroundColor === "#f7f7f8");
  });

  it("colours from color-mix() and other colour spaces arrive as plain sRGB the canvas and the icons accept", () => {
    const view = mount(
      hostWith(
        "--nodeeditor-selection-color:color-mix(in oklch, red, blue);--nodeeditor-connection-color:oklch(60% 0.2 30)",
      ),
    );
    const plain = /^(#[0-9a-f]{6}|rgba?\([^)]*\))$/;
    expect(view.theme().selectionColor).toMatch(plain);
    expect(view.theme().connectionColor).toMatch(plain);
    expect(view.theme().selectionColor).not.toBe(view.theme().connectionColor);
  });

  it("a tie written in CSS: a port fill set to the text colour's variable is painted in that colour", () => {
    const theme = mount(
      hostWith(
        "--nodeeditor-text-color:#123456;--nodeeditor-port-fill:var(--nodeeditor-text-color)",
      ),
    ).theme();
    expect(resolveTheme(theme).portFill).toBe("#123456");
  });

  it("the alignment guide colour follows the selection colour, is read from the page and falls back when the value is bad", () => {
    const guide = (css: string) =>
      resolveTheme(mount(hostWith(css)).theme()).alignmentGuideColor;
    expect(guide("--nodeeditor-selection-color:#aa0000")).toBe("#aa0000");
    expect(mount(hostWith("")).theme().alignmentGuideColor).toBeUndefined();
    expect(
      mount(hostWith("--nodeeditor-alignment-guide-color:#112233")).theme()
        .alignmentGuideColor,
    ).toBe("#112233");
    expect(
      mount(hostWith("--nodeeditor-alignment-guide-color:not-a-colour")).theme()
        .alignmentGuideColor,
    ).toBeUndefined();
  });

  it("an undefined variable, a value that is not a colour, currentColor, a negative width, a zero grid and a bad font are ignored", () => {
    const view = mount(
      hostWith(
        "--nodeeditor-node-fill:not-a-colour;--nodeeditor-selection-color:currentColor;--nodeeditor-connection-width:-2;--nodeeditor-grid-spacing:0;--nodeeditor-grid-major-every:2.5;--nodeeditor-font:;--nodeeditor-error-color:var(--nothing-here)",
      ),
    );
    const t = view.theme();
    expect(t.nodeFill).toBe("#2b3039");
    expect(t.selectionColor).toBe("#4ea1f3");
    expect(t.connectionWidth).toBe(2);
    expect(t.gridSpacing).toBe(20);
    expect(t.gridMajorEvery).toBe(5);
    expect(t.font).toBe(DEFAULT_THEME.font);
    expect(t.errorColor).toBe("#ef5350");
  });

  it("the grid pattern and the mark colour come from their custom properties, and an unknown pattern is ignored", () => {
    const t = mount(
      hostWith(
        "--nodeeditor-grid-pattern:dots;--nodeeditor-grid-mark-color:#b8b8c0",
      ),
    ).theme();
    expect(t.gridPattern).toBe("dots");
    expect(t.gridMarkColor).toBe("#b8b8c0");
    expect(
      mount(hostWith("--nodeeditor-grid-pattern:stripes")).theme().gridPattern,
    ).toBe("lines");
  });

  it("two views on one page take their own element's values", async () => {
    const a = mount(hostWith("--nodeeditor-background-color:#101010"));
    const b = mount(hostWith("--nodeeditor-background-color:#e0e0e0"));
    await frames();
    expect(background(a)).toEqual([0x10, 0x10, 0x10]);
    expect(background(b)).toEqual([0xe0, 0xe0, 0xe0]);
  });

  it("with no property defined the view paints the built-in default", async () => {
    const view = mount(hostWith(""));
    await frames();
    expect(background(view)).toEqual([0x1c, 0x1f, 0x25]);
  });

  it("cssTheme: false does not read the page", () => {
    const view = mount(hostWith("--nodeeditor-node-fill:#102030"), {
      cssTheme: false,
    });
    expect(view.theme().nodeFill).toBe("#2b3039");
  });

  it("a container that is detached at mount is read when it gets a size", async () => {
    const host = document.createElement("div");
    host.style.cssText =
      "width:300px;height:200px;--nodeeditor-background-color:#202020";
    const view = mountView(host, { model: buildModel([]) });
    cleanup(() => view.dispose());
    expect(view.theme().backgroundColor).toBe("#1c1f25");
    document.body.append(host);
    cleanup(() => host.remove());
    await until(() => view.theme().backgroundColor === "#202020");
  });
});

describe("layers: the page, then the code", () => {
  it("code wins over CSS, undefined takes the code value away, and replace keeps the CSS", () => {
    const view = mount(hostWith("--nodeeditor-selection-color:#ff0000"), {
      theme: { nodeFill: "#010101" },
    });
    expect(view.theme().selectionColor).toBe("#ff0000");
    expect(view.theme().nodeFill).toBe("#010101");
    view.setTheme({ selectionColor: "#0000ff" });
    expect(view.theme().selectionColor).toBe("#0000ff");
    view.setTheme({ selectionColor: undefined });
    expect(view.theme().selectionColor).toBe("#ff0000");
    view.setTheme({ connectionColor: "#00ff00" });
    view.setTheme({}, { replace: true });
    expect(view.theme().selectionColor).toBe("#ff0000");
    expect(view.theme().connectionColor).toBe("#7a8396");
    expect(view.theme().nodeFill).toBe("#2b3039");
  });
});

describe("the view follows the page", () => {
  it("a class that changes the properties repaints and raises one theme event; one that does not, does neither", async () => {
    sheet(".dark-mode { --nodeeditor-background-color:#101010 }");
    const outer = makeHost(500, 400);
    const host = document.createElement("div");
    host.style.cssText = "width:400px;height:300px;position:relative";
    outer.append(host);
    const view = mount(host);
    const events: unknown[] = [];
    view.on("theme", (t) => events.push(t));
    await frames();
    outer.classList.add("unrelated");
    await frames();
    expect(events).toHaveLength(0);
    outer.classList.add("dark-mode");
    await frames();
    expect(events).toHaveLength(1);
    expect(view.theme().backgroundColor).toBe("#101010");
    expect(background(view)).toEqual([0x10, 0x10, 0x10]);
    outer.classList.remove("dark-mode");
    await frames();
    expect(events).toHaveLength(2);
    expect(view.theme().backgroundColor).toBe("#1c1f25");
  });

  it("a theme attribute on an ancestor is noticed", async () => {
    sheet(
      "[data-theme='blueprint'] .scope { --nodeeditor-background-color:#173a63 }",
    );
    const outer = makeHost(500, 400);
    const host = document.createElement("div");
    host.className = "scope";
    host.style.cssText = "width:400px;height:300px;position:relative";
    outer.append(host);
    const view = mount(host);
    await frames();
    outer.dataset.theme = "blueprint";
    await frames();
    expect(view.theme().backgroundColor).toBe("#173a63");
  });

  it("a swapped style sheet is read after refreshTheme", async () => {
    const css = sheet(".scope { --nodeeditor-background-color:#303030 }");
    const host = hostWith("");
    host.classList.add("scope");
    const view = mount(host);
    expect(view.theme().backgroundColor).toBe("#303030");
    css.textContent = ".scope { --nodeeditor-background-color:#404040 }";
    view.refreshTheme();
    expect(view.theme().backgroundColor).toBe("#404040");
    view.refreshTheme();
  });

  it("a view inside a shadow root follows a class on its host", async () => {
    sheet(".shadow-host.alt { --nodeeditor-background-color:#242424 }");
    const shadowHost = document.createElement("div");
    shadowHost.className = "shadow-host";
    document.body.append(shadowHost);
    cleanup(() => shadowHost.remove());
    const inner = document.createElement("div");
    inner.style.cssText = "width:400px;height:300px;position:relative";
    shadowHost.attachShadow({ mode: "open" }).append(inner);
    const view = mount(inner);
    await frames();
    expect(view.theme().backgroundColor).toBe("#1c1f25");
    shadowHost.classList.add("alt");
    await frames();
    expect(view.theme().backgroundColor).toBe("#242424");
  });

  it("nothing is read or repainted for a change that touches no property", async () => {
    const view = mount(hostWith("--nodeeditor-background-color:#202020"));
    let repaints = 0;
    view.on("theme", () => repaints++);
    await frames();
    document.documentElement.classList.add("no-property-uses-this");
    cleanup(() =>
      document.documentElement.classList.remove("no-property-uses-this"),
    );
    await frames();
    expect(repaints).toBe(0);
  });
});

describe("monochrome SVG icons take the theme's tint", () => {
  const GLYPH =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"><rect width="100" height="60" fill="currentColor"/></svg>';

  function glyphView(host: HTMLElement) {
    const model = buildModel([
      { id: "a", x: 150, y: 100, w: 100, h: 60, ports: [] },
    ]);
    const geometry = createGeometryRegistry();
    geometry.register("t", createImageSymbolGeometry());
    const painters = createPainterRegistries();
    painters.nodes.replace(
      "t",
      createImageSymbolPainter({ assetOf: () => "glyph" }),
    );
    return mount(host, {
      model,
      geometry,
      painters,
      assets: { resolve: async () => ({ kind: "svg", text: GLYPH }) },
    });
  }

  it("a tint written as color-mix() colours the icon, and a change of the property recolours it", async () => {
    const host = hostWith(
      "--nodeeditor-icon-tint:color-mix(in srgb, #ff0000 100%, #0000ff)",
    );
    const view = glyphView(host);
    const centre = () => pixelAt(view.canvases.scene, 150, 100);
    await until(() => centre()[0] > 240 && centre()[2] < 15);
    host.style.setProperty("--nodeeditor-icon-tint", "#0000ff");
    await until(() => centre()[2] > 240 && centre()[0] < 15);
  });

  it("without a tint the icon follows the text colour, and a text colour set by the page moves it", async () => {
    const host = hostWith("--nodeeditor-text-color:#00ff00");
    const view = glyphView(host);
    const centre = () => pixelAt(view.canvases.scene, 150, 100);
    await until(() => centre()[1] > 240 && centre()[0] < 15);
  });
});

describe("fonts", () => {
  it("the view asks the browser to load the font of the theme, and again when it changes", async () => {
    const asked: string[] = [];
    const real = document.fonts.load.bind(document.fonts);
    document.fonts.load = (font: string, text?: string) => {
      asked.push(font);
      return real(font, text);
    };
    cleanup(() => {
      document.fonts.load = real;
    });
    const view = mount(
      hostWith('--nodeeditor-font:15px "Only Used By A Canvas"'),
    );
    expect(asked).toContain('15px "Only Used By A Canvas"');
    view.setTheme({ font: "16px serif" });
    expect(asked).toContain("16px serif");
  });

  it("a font that finishes loading repaints the view", async () => {
    const view = mount(hostWith(""));
    await frames();
    const before = view.renderStats().scenePaints.exact;
    document.fonts.dispatchEvent(new Event("loadingdone"));
    await frames();
    expect(view.renderStats().scenePaints.exact).toBeGreaterThan(before);
  });
});

describe("installing a theme: the two forms", () => {
  const theme = {
    backgroundColor: "#173a63",
    gridMinorColor: "#1d4472",
    gridMajorColor: "#285487",
    nodeFill: "#336699",
    nodeStroke: "#d6e6fa",
    textColor: "#f2f7ff",
    connectionColor: "#ffd75e",
    selectionColor: "#ffd75e",
    groupFill: "rgba(214, 230, 250, 0.08)",
  } as const;
  const css =
    "--nodeeditor-background-color:#173a63;--nodeeditor-grid-minor-color:#1d4472;--nodeeditor-grid-major-color:#285487;" +
    "--nodeeditor-node-fill:hsl(210 50% 40%);--nodeeditor-node-stroke:rgb(214 230 250);" +
    "--nodeeditor-text-color:color-mix(in srgb, #f2f7ff 100%, #000000);" +
    "--nodeeditor-connection-color:#ffd75e;--nodeeditor-selection-color:#ffd75e;" +
    "--nodeeditor-group-fill:rgb(214 230 250 / 8%)";

  const pixels = (canvas: HTMLCanvasElement): Uint8ClampedArray => {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  };

  it("a theme set as CSS properties and the same theme as an object paint the same pixels", async () => {
    const model = () =>
      buildModel(
        [twoPortNode("a", 100, 100), twoPortNode("b", 260, 160)],
        [["c1", "a", "aR", "b", "bL"]],
      );
    const byCss = mount(hostWith(css, [400, 300]), { model: model() });
    const byCode = mount(hostWith("", [400, 300]), { model: model(), theme });
    await frames(6);
    for (const layer of ["background", "scene"] as const) {
      const a = pixels(byCss.canvases[layer]);
      const b = pixels(byCode.canvases[layer]);
      expect(a.length).toBe(b.length);
      let different = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) different++;
      expect(different, layer).toBe(0);
    }
  });
});

describe("what triggers a re-read", () => {
  it("several changes in one turn raise one theme event", async () => {
    sheet(
      ".turn-a { --nodeeditor-background-color:#101010 } [data-theme='b'] .turn-a { --nodeeditor-selection-color:#00ff00 }",
    );
    const outer = makeHost(500, 400);
    const host = document.createElement("div");
    host.className = "turn-a";
    host.style.cssText = "width:400px;height:300px;position:relative";
    outer.append(host);
    const view = mount(host);
    await frames();
    const events: unknown[] = [];
    view.on("theme", (t) => events.push(t));
    outer.classList.add("x1");
    outer.dataset.theme = "b";
    outer.style.setProperty("--unrelated", "1");
    await frames();
    expect(events).toHaveLength(1);
    expect(view.theme().selectionColor).toBe("#00ff00");
  });

  it("a change of the contrast preference is noticed", {
    tags: ["chromium"],
  }, async () => {
    sheet(
      "@media (prefers-contrast: more) { .contrast-a { --nodeeditor-background-color:#000000 } }",
    );
    const emulate = (value: "no-preference" | "more") =>
      cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-contrast", value }],
      });
    await emulate("no-preference");
    cleanup(async () => {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] });
    });
    const host = hostWith("");
    host.classList.add("contrast-a");
    const view = mount(host);
    await frames();
    expect(view.theme().backgroundColor).toBe("#1c1f25");
    await emulate("more");
    await until(() => view.theme().backgroundColor === "#000000");
  });

  it("a write to the view's own element, such as the cursor, is not a trigger", async () => {
    const view = mount(hostWith("--nodeeditor-background-color:#202020"));
    await frames();
    const events: unknown[] = [];
    view.on("theme", (t) => events.push(t));
    view.element.style.cursor = "grab";
    view.element.style.cursor = "";
    await frames();
    expect(events).toHaveLength(0);
  });
});
