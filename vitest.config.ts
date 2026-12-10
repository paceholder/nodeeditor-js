import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Headless examples import the public core entry point; tests resolve it to source.
const src = (p: string) =>
  fileURLToPath(new URL(`./src/${p}`, import.meta.url));
const coreSource = src("core/index.ts");

// Browser tests drive the installed Google Chrome (no browser download).
export default defineConfig({
  test: {
    projects: [
      {
        resolve: {
          alias: [
            { find: /^@paceholder\/nodeeditor-js$/, replacement: coreSource },
          ],
        },
        test: {
          name: "node",
          include: [
            "src/**/*.test.ts",
            "src/**/*.test.tsx",
            "scripts/**/*.test.ts",
            "examples/**/*.test.ts",
          ],
          exclude: [
            "src/**/*.browser.test.ts",
            "examples/**/*.browser.test.ts",
          ],
          environment: "node",
        },
      },
      {
        // The gallery smoke test imports the demos, which use the package specifiers.
        resolve: {
          alias: [
            {
              find: /^@paceholder\/nodeeditor-js\/react$/,
              replacement: src("react/index.ts"),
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
          name: "browser",
          include: [
            "src/view/**/*.browser.test.ts",
            "src/react/**/*.browser.test.ts",
            "examples/gallery/**/*.browser.test.ts",
          ],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({ launchOptions: { channel: "chrome" } }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
