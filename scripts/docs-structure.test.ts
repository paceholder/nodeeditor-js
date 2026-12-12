import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The documentation pages: every tracked Markdown file under docs/ except the archive. A
 * local untracked note in the folder is not a page.
 */
const DOCS = "docs";
const README =
  "https://github.com/paceholder/nodeeditor-js/blob/main/README.md";

const pages = execFileSync("git", ["ls-files", "-z", DOCS], {
  encoding: "utf8",
})
  .split("\0")
  .filter(
    (f) =>
      f.endsWith(".md") && !f.startsWith(`${DOCS}/archive/`) && existsSync(f),
  )
  .sort();

const text = new Map(pages.map((p) => [p, readFileSync(p, "utf8")]));

function lines(page: string): string[] {
  return (text.get(page) ?? "").split("\n");
}

/** Lines outside fenced code blocks, so a "#" comment in a sample is not a heading. */
function proseLines(content: string): string[] {
  const out: string[] = [];
  let fence = "";
  for (const line of content.split("\n")) {
    const open = /^\s*(```+|~~~+)/.exec(line);
    if (open) {
      const mark = open[1]?.[0] ?? "";
      if (fence === "") fence = mark;
      else if (mark === fence) fence = "";
      continue;
    }
    if (fence === "") out.push(line);
  }
  return out;
}

/** GitHub's heading anchor: lowercase, punctuation dropped, spaces to hyphens. */
function slug(heading: string): string {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/** Every anchor a Markdown file offers; a repeated heading gets -1, -2 and so on. */
function anchors(content: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const line of proseLines(content)) {
    const match = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const base = slug(match[1] ?? "");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    out.add(count === 0 ? base : `${base}-${count}`);
  }
  return out;
}

/** Inline links outside code: [text](target). */
function links(content: string): string[] {
  return proseLines(content)
    .map((line) => line.replace(/`[^`]*`/g, ""))
    .flatMap((line) =>
      [...line.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? ""),
    );
}

const NAV =
  /^Previous: \[[^\]]+\]\(([^)\s]+)\)(?: \| Next: \[[^\]]+\]\(([^)\s]+)\))?$/;

/** The last non-empty line, parsed as "Previous: [..](..) | Next: [..](..)". */
function navigation(
  page: string,
): { previous: string; next: string | undefined } | null {
  const last = lines(page)
    .filter((l) => l.trim() !== "")
    .at(-1);
  const match = last === undefined ? null : NAV.exec(last);
  if (!match) return null;
  return { previous: match[1] ?? "", next: match[2] };
}

/** A link target as a path from the repository root, without its anchor. */
function resolve(page: string, target: string): string {
  if (/^https?:/.test(target)) return target;
  const file = target.split("#")[0] ?? "";
  return normalize(join(dirname(page), file))
    .split("\\")
    .join("/");
}

/** The reading order: the pages docs/index.md links from its numbered list, each at its first mention. */
function readingOrder(): string[] {
  const order = [`${DOCS}/index.md`];
  for (const line of lines(`${DOCS}/index.md`)) {
    const item = /^\d+\.\s+\[[^\]]+\]\(([^)\s]+)\)/.exec(line);
    const target = item?.[1];
    if (target === undefined || /^https?:|^\.\.\//.test(target)) continue;
    const page = resolve(`${DOCS}/index.md`, target);
    if (!order.includes(page)) order.push(page);
  }
  return order;
}

describe("documentation structure", () => {
  it("finds the pages in their folders by kind", () => {
    expect(pages).toContain(`${DOCS}/index.md`);
    expect(pages).toContain(`${DOCS}/glossary.md`);
    for (const page of pages) {
      expect(page, page).toMatch(
        /^docs\/((index|glossary)\.md|(concepts|guides|reference|contributing)\/[a-z0-9-]+\.md)$/,
      );
    }
  });

  it("every page says who it is for in an audience line under its title", () => {
    const missing = pages.filter(
      (page) =>
        !lines(page)
          .slice(0, 8)
          .some((l) => l.startsWith("Audience: ")),
    );
    expect(missing).toEqual([]);
  });

  it("every page ends with a Previous and Next line, and only the last page has no Next", () => {
    const order = readingOrder();
    const wrong = pages.filter((page) => {
      const nav = navigation(page);
      const isLast = page === order.at(-1);
      return nav === null || (nav.next === undefined) !== isLast;
    });
    expect(wrong).toEqual([]);
  });

  it("the index lists every page, and Previous and Next walk the pages once each in the index's order", () => {
    const order = readingOrder();
    expect([...order].sort()).toEqual(pages);
    const wrong: string[] = [];
    for (const [i, page] of order.entries()) {
      const nav = navigation(page);
      const previous = i === 0 ? README : order[i - 1];
      const next = order[i + 1];
      if (nav === null) {
        wrong.push(`${page}: no navigation line`);
        continue;
      }
      if (resolve(page, nav.previous) !== previous)
        wrong.push(
          `${page}: Previous is ${nav.previous}, the index says ${previous}`,
        );
      if (
        (nav.next === undefined ? undefined : resolve(page, nav.next)) !== next
      )
        wrong.push(`${page}: Next is ${nav.next}, the index says ${next}`);
    }
    expect(wrong).toEqual([]);
  });

  it("the anchor rule matches GitHub's for punctuation, code and repeated headings", () => {
    expect(
      slug("5. Who decides: adapters, confirmed and displayed state"),
    ).toBe("5-who-decides-adapters-confirmed-and-displayed-state");
    expect(slug("Reconnecting a wire's end")).toBe("reconnecting-a-wires-end");
    expect(slug("The `view` lock")).toBe("the-view-lock");
    expect([
      ...anchors("# A\n## A\n```\n# not a heading\n```\n## A\n"),
    ]).toEqual(["a", "a-1", "a-2"]);
  });

  it("every relative link and heading anchor in a page points to a file and heading that exist", () => {
    const broken: string[] = [];
    for (const page of pages) {
      for (const target of links(text.get(page) ?? "")) {
        if (/^[a-z]+:/i.test(target)) continue;
        const [file = "", anchor] = target.split("#");
        const path = file === "" ? page : resolve(page, file);
        let content: string | undefined;
        try {
          content = statSync(path).isFile()
            ? readFileSync(path, "utf8")
            : undefined;
        } catch {
          broken.push(`${page}: ${target} (no such file)`);
          continue;
        }
        if (anchor === undefined || !path.endsWith(".md")) continue;
        if (content === undefined || !anchors(content).has(anchor))
          broken.push(`${page}: ${target} (no such heading)`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("no relative link in a page leads outside the repository", () => {
    for (const page of pages) {
      for (const target of links(text.get(page) ?? "")) {
        if (/^[a-z]+:/i.test(target) || target.startsWith("#")) continue;
        expect(
          relative(".", resolve(page, target)),
          `${page}: ${target}`,
        ).not.toMatch(/^\.\./);
      }
    }
  });

  it("no page compares the library with another one: QtNodes is named only in the README", () => {
    const named = pages.filter((p) =>
      /\bQtNodes\b|\bQt\b/.test(text.get(p) ?? ""),
    );
    expect(named).toEqual([]);
  });

  it("no page keeps a dated working note or a plan: pages describe the library as it is", () => {
    const notes = /last checked|audit ran|\(planned\b|planned:/i;
    const found = pages.flatMap((p) =>
      lines(p)
        .map((line, i) =>
          notes.test(line) ? `${p}:${i + 1}: ${line.trim()}` : "",
        )
        .filter((l) => l !== ""),
    );
    expect(found).toEqual([]);
  });

  it("no page uses a name the backend or the synced model had before they were named", () => {
    // Built from pieces so this file holds none of the phrases itself.
    const phrases = [
      ["snapshot", " model"],
      ["host", "-owned"],
      ["host", " authority"],
      ["pushing", " snapshots"],
    ].map((parts) => new RegExp(parts.join(""), "i"));
    const found = pages.flatMap((p) =>
      phrases
        .filter((re) => re.test(text.get(p) ?? ""))
        .map((re) => `${p}: ${re.source}`),
    );
    expect(found).toEqual([]);
  });
});
