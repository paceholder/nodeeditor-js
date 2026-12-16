/// <reference types="@vitest/browser-playwright" />
/** Describing the browser under test and writing a suite's result file. */
import { commands } from "vitest/browser";

export interface BrowserInfoRaw {
  readonly name: string;
  readonly version: string;
  readonly headless: boolean;
}

/** The browser actually running: name from its brand list, full version when exposed. */
export async function browserInfo(): Promise<BrowserInfoRaw> {
  const ua = navigator.userAgent;
  const data = (
    navigator as Navigator & {
      userAgentData?: {
        getHighEntropyValues(hints: string[]): Promise<{
          fullVersionList?: Array<{ brand: string; version: string }>;
        }>;
      };
    }
  ).userAgentData;
  const list = (await data?.getHighEntropyValues(["fullVersionList"]))
    ?.fullVersionList;
  const chrome = list?.find((b) => /^(Google Chrome|Chromium)$/.test(b.brand));
  const fallback = /Chrome\/(\S+)/.exec(ua)?.[1] ?? "unknown";
  const isChrome = chrome?.brand === "Google Chrome";
  return {
    name: isChrome || /Chrome\//.test(ua) ? "chrome" : "unknown",
    version: chrome?.version ?? fallback,
    headless: /HeadlessChrome/.test(ua),
  };
}

/** Write a JSON result through the browser-mode server file command. */
export async function saveBrowserResult(
  file: string,
  data: unknown,
): Promise<void> {
  await commands.writeFile(
    `bench/.results/${file}.json`,
    `${JSON.stringify(data, null, 2)}\n`,
  );
}
