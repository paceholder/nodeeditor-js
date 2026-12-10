// The demos, in reading order. The index page shows `title` and `summary` and links
// `dir`; the smoke test calls `load` and mounts each one.
export interface DemoModule {
  /** Build the whole demo page into `root`; the returned function undoes it. */
  mount(root: HTMLElement): () => void;
}

export interface DemoInfo {
  /** The demo's folder, which holds its index.html. */
  readonly dir: string;
  readonly title: string;
  readonly summary: string;
  readonly load: () => Promise<DemoModule>;
}

export const DEMOS: readonly DemoInfo[] = [];
