// Makes the gallery index thumbnails: demos/thumbs/<demo>-<scheme>.webp.
//
//   npm run screenshots                 build the site, then shoot every demo
//   npm run screenshots -- --no-build   reuse demo-dist
//   npm run screenshots -- 01 09        only demos whose folder starts with these
//   npm run screenshots -- --readme     the README pictures instead: docs/images/editor.png and editor-dark.png
//
// It serves demo-dist from a throwaway static server on a free port and drives the
// installed Google Chrome with Playwright (the dependency and channel the browser tests
// use). Each demo is opened at a fixed viewport, in the light and the dark colour scheme;
// the editor area only (not the side panel) is captured, cropped to the thumbnail's aspect
// ratio around its centre, scaled to 480 by 300 and encoded as WebP by the same Chrome.
// The README pictures are the showcase pages (demos/showcase in the light scheme, demos/showcase-flow in the dark one), shot the same way at twice
// the pixel density and kept as a PNG at its own pixel size.
// The demos start from seeded content and nothing is clicked, so a rerun writes the same
// images.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SITE = join(ROOT, "demo-dist");
const GALLERY = join(ROOT, "demos");
const OUT = join(GALLERY, "thumbs");
const VIEWPORT = { width: 1280, height: 800 };
const THUMB = { width: 480, height: 300 };
const QUALITY = 0.6;
const SCHEMES = /** @type {const} */ (["light", "dark"]);
const README = [
  {
    dir: "showcase",
    scheme: /** @type {const} */ ("light"),
    file: "docs/images/editor.png",
  },
  {
    dir: "showcase-flow",
    scheme: /** @type {const} */ ("dark"),
    file: "docs/images/editor-dark.png",
  },
];

/**
 * @typedef {import("playwright").Page} Page
 */

/**
 * Steps for a demo before the picture, through real mouse and keyboard input, so the
 * thumbnail shows what the demo is about rather than one more graph. Points are in CSS
 * pixels of the editor area, as the page lays it out for the picture (860 x 538).
 * A step that leaves a gesture held returns true, so the focus stays where the gesture needs it.
 * @type {Record<string, (page: import("playwright").Page, scheme: "light" | "dark") => Promise<void | boolean>>}
 */
const PREPARE = {
  // Wire shapes up close, with one wire selected so its route handles show.
  connections: async (page) => {
    await click(page, 505, 283);
    await zoomAt(page, 430, 250, 3);
  },
  // A wire held over a port that rejects it: the answers of every port and the callout.
  "ports-and-rules": async (page) => {
    await press(page, 256, 373);
    await moveTo(page, 352, 438);
    return true;
  },
  // A symbol held where it snaps into line with the ports of its neighbour.
  snapping: async (page) => {
    await press(page, 329, 450);
    await moveTo(page, 474, 428);
    return true;
  },
  // Each scheme in a theme of the demo's own rather than the gallery's.
  themes: async (page, scheme) => {
    const theme = scheme === "light" ? "Solarized light" : "Blueprint";
    await page.getByLabel(theme, { exact: true }).check();
  },
  // The two views differ: one is zoomed in, the other has a selection.
  "two-views": async (page) => {
    await click(page, 93, 220);
    await zoomAt(page, 645, 270, 2);
  },
  // Close enough to read the steps the backend marks as required.
  "backend-and-saving": async (page) => {
    await zoomAt(page, 430, 270, 0.5);
  },
  // The performance page opens zoomed in to a readable size; the picture shows it all.
  performance: async (page) => {
    await page.locator(".g-editor [tabindex]").first().focus();
    await page.keyboard.press("f");
  },
};

/**
 * A point of the editor area in page coordinates.
 * @param {Page} page @param {number} x @param {number} y
 */
async function at(page, x, y) {
  const box = await page.locator(".g-editor").boundingBox();
  if (!box) throw new Error("no editor area");
  return { x: box.x + x, y: box.y + y };
}
/** @param {Page} page @param {number} x @param {number} y */
async function click(page, x, y) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}
/**
 * Press and keep the button down: the picture is taken mid-gesture.
 * @param {Page} page @param {number} x @param {number} y
 */
async function press(page, x, y) {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
}
/** @param {Page} page @param {number} x @param {number} y */
async function moveTo(page, x, y) {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y, { steps: 12 });
}
/**
 * Zoom in about a point with the wheel: `notches` wheel steps, a fraction for less.
 * @param {Page} page @param {number} x @param {number} y @param {number} notches
 */
async function zoomAt(page, x, y, notches) {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y);
  for (let left = notches; left > 0; left -= 1)
    await page.mouse.wheel(0, -100 * Math.min(1, left));
  // Park the pointer outside the editor, so no hover shows.
  await page.mouse.move(1, 1);
}

/** @type {Record<string, string>} */
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
};

/** The demo folders, found the way the gallery's Vite config finds the pages, less the README pictures' pages. */
function demoDirs() {
  const readme = new Set(README.map((r) => r.dir));
  return readdirSync(GALLERY, { withFileTypes: true })
    .filter(
      (e) =>
        e.isDirectory() &&
        !readme.has(e.name) &&
        existsSync(join(GALLERY, e.name, "index.html")),
    )
    .map((e) => e.name)
    .sort();
}

/** Serves SITE on a free port. @returns {Promise<{ server: import("node:http").Server, origin: string }>} */
function serve() {
  const server = createServer((req, res) => {
    const path = normalize(
      decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname),
    );
    let file = join(SITE, path);
    if (!file.startsWith(SITE + sep) && file !== SITE)
      return void res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory())
      file = join(file, "index.html");
    if (!existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    });
    res.end(readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      done({ server, origin: `http://127.0.0.1:${port}` });
    }),
  );
}

/** Waits for a few animation frames, so the canvases have painted. @param {import("playwright").Page} page */
const frames = (page, n = 3) =>
  page.evaluate(
    (count) =>
      new Promise((done) => {
        /** @param {number} left */
        const step = (left) =>
          left === 0
            ? done(undefined)
            : requestAnimationFrame(() => step(left - 1));
        step(count);
      }),
    n,
  );

/**
 * Scale a PNG to a size and encode it (WebP by default), in the page's own Chrome.
 * @param {import("playwright").Page} page
 * @param {Buffer} png
 * @returns {Promise<Buffer>}
 */
async function encode(page, png, size = THUMB, type = "image/webp") {
  const dataUrl = await page.evaluate(
    async ({ source, size, quality, type }) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no 2D context");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, size.width, size.height);
      return canvas.toDataURL(type, quality);
    },
    {
      source: `data:image/png;base64,${png.toString("base64")}`,
      size,
      quality: QUALITY,
      type,
    },
  );
  if (!dataUrl.startsWith(`data:${type};base64,`))
    throw new Error(`this Chrome cannot encode ${type}`);
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}

/**
 * @param {import("playwright").Browser} browser
 * @param {string} origin
 * @param {string} dir
 * @param {"light" | "dark"} scheme
 * @param {(typeof README)[number]} [readme] the README picture instead of a thumbnail
 */
async function shoot(browser, origin, dir, scheme, readme) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: readme ? 2 : 1,
    colorScheme: scheme,
  });
  const page = await context.newPage();
  /** @type {string[]} */
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(String(e)));
  // Size the viewport so the editor area has the thumbnail's aspect ratio, then load the
  // page again: the demos fit their graph to the editor area once, at load.
  await page.goto(`${origin}/${dir}/`);
  await page.waitForSelector(".g-editor canvas");
  const first = await page.locator(".g-editor").boundingBox();
  if (!first) throw new Error(`${dir}: no editor area`);
  const wanted = Math.round(first.width / (THUMB.width / THUMB.height));
  await page.setViewportSize({
    width: VIEWPORT.width,
    height: VIEWPORT.height + wanted - Math.round(first.height),
  });
  await page.reload();
  await page.waitForSelector(".g-editor canvas");
  await page.waitForTimeout(600); // pictures load, the first fit settles
  const held = (await PREPARE[dir]?.(page, scheme)) === true;
  await page.waitForTimeout(200);
  // No focus ring and no hover in the picture, unless a gesture is held for it.
  if (!held)
    await page.evaluate(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement) active.blur();
    });
  await frames(page);
  const box = await page.locator(".g-editor").boundingBox();
  if (!box) throw new Error(`${dir}: no editor area`);
  // The largest centred crop with the thumbnail's aspect ratio.
  const ratio = THUMB.width / THUMB.height;
  const width = Math.min(box.width, box.height * ratio);
  const height = width / ratio;
  const png = await page.screenshot({
    clip: {
      x: Math.round(box.x + (box.width - width) / 2),
      y: Math.round(box.y + (box.height - height) / 2),
      width: Math.round(width),
      height: Math.round(height),
    },
  });
  // The README picture keeps the screenshot's own pixels: scaling it down blurs thin lines.
  const image = readme ? png : await encode(page, png);
  await context.close();
  if (problems.length > 0) throw new Error(`${dir}: ${problems.join("; ")}`);
  if (readme) {
    mkdirSync(join(ROOT, "docs/images"), { recursive: true });
    writeFileSync(join(ROOT, readme.file), image);
    return console.log(
      `wrote ${readme.file} (${(image.length / 1024).toFixed(1)} KB)`,
    );
  }
  const webp = image;
  const file = join(OUT, `${dir}-${scheme}.webp`);
  writeFileSync(file, webp);
  console.log(
    `wrote demos/thumbs/${dir}-${scheme}.webp (${(webp.length / 1024).toFixed(1)} KB)`,
  );
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.filter((a) => !a.startsWith("--"));
  if (!args.includes("--no-build")) {
    const built = spawnSync("npm", ["run", "demo:site"], {
      cwd: ROOT,
      stdio: "inherit",
    });
    if (built.status !== 0) process.exit(built.status ?? 1);
  }
  mkdirSync(OUT, { recursive: true });
  const { server, origin } = await serve();
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    if (args.includes("--readme")) {
      for (const pic of README)
        await shoot(browser, origin, pic.dir, pic.scheme, pic);
      return;
    }
    for (const dir of demoDirs()) {
      if (only.length > 0 && !only.some((o) => dir.startsWith(o))) continue;
      for (const scheme of SCHEMES) await shoot(browser, origin, dir, scheme);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

await main();
