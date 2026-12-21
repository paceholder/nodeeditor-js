/**
 * Reports what a painter threw. `entity` is the ID of the node, port, connection or group it
 * was painting, when the call site knows one.
 */
export type PaintFault = (error: unknown, entity?: string) => void;

/**
 * Remembers which painters failed for which entity, so a painter that throws is not called
 * again on every frame. A failure stands for one scene entry (entries are replaced when their
 * node or connection changes), one painter object and one theme: a changed entity, a
 * replaced painter or a new theme gets a fresh try. The scene layer draws an error state for
 * a failed entity in the painter's place.
 */
export interface PainterFaults {
  /** Whether `painter` already failed on `entry` while `theme` was current. */
  has(entry: object, painter: object, theme: object): boolean;
  add(entry: object, painter: object, theme: object): void;
}

export function createPainterFaults(): PainterFaults {
  const failed = new WeakMap<
    object,
    { readonly painter: object; readonly theme: object }
  >();
  return {
    has(entry, painter, theme) {
      const seen = failed.get(entry);
      return seen?.painter === painter && seen.theme === theme;
    },
    add(entry, painter, theme) {
      failed.set(entry, { painter, theme });
    },
  };
}
