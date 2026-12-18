import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Headless tests that import the public core entry point resolve it to source.
const src = (p: string) =>
  fileURLToPath(new URL(`./src/${p}`, import.meta.url));
const coreSource = src("core/index.ts");

/** The browser project: the same tests, run in the browser that `instance` names. */
function browserProject(
  name: string,
  provider: ReturnType<typeof playwright>,
  browser: "chromium" | "firefox" | "webkit",
) {
  return {
    // The demos smoke test imports the demos, which use the package specifiers.
    resolve: {
      alias: [
        {
          find: /^@paceholder\/nodeeditor-js\/react$/,
          replacement: src("react/index.ts"),
        },
        {
          find: /^@paceholder\/nodeeditor-js\/dataflow$/,
          replacement: src("dataflow/index.ts"),
        },
        {
          find: /^@paceholder\/nodeeditor-js\/view\/advanced$/,
          replacement: src("view/advanced.ts"),
        },
        {
          find: /^@paceholder\/nodeeditor-js\/view$/,
          replacement: src("view/index.ts"),
        },
        { find: /^@paceholder\/nodeeditor-js$/, replacement: coreSource },
      ],
    },
    test: {
      name,
      include: [
        "src/view/**/*.browser.test.ts",
        "src/react/**/*.browser.test.ts",
        "demos/**/*.browser.test.ts",
      ],
      browser: {
        enabled: true,
        headless: true,
        provider,
        instances: [{ browser }],
      },
    },
  };
}

// Browser tests drive the installed Google Chrome (no browser download).
export default defineConfig({
  test: {
    // Tests that cannot run everywhere carry a tag, and a script leaves them out with
    // `--tags-filter` (see `test:browser:firefox`).
    tags: [
      {
        name: "chromium",
        description:
          "needs the Chrome DevTools protocol (device pixel ratio or media emulation)",
      },
      {
        name: "synthetic-clipboard",
        description:
          "builds a clipboard event whose data Firefox does not carry",
      },
    ],
    projects: [
      {
        resolve: {
          alias: [
            {
              find: /^@paceholder\/nodeeditor-js\/dataflow$/,
              replacement: src("dataflow/index.ts"),
            },
            { find: /^@paceholder\/nodeeditor-js$/, replacement: coreSource },
          ],
        },
        test: {
          name: "node",
          include: [
            "src/**/*.test.ts",
            "src/**/*.test.tsx",
            "scripts/**/*.test.ts",
            "demos/**/*.test.ts",
          ],
          exclude: ["src/**/*.browser.test.ts", "demos/**/*.browser.test.ts"],
          environment: "node",
        },
      },
      browserProject(
        "browser",
        playwright({ launchOptions: { channel: "chrome" } }),
        "chromium",
      ),
      browserProject("browser-firefox", playwright(), "firefox"),
    ],
  },
});
