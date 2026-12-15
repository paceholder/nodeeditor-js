/**
 * A number that grows each time a font finishes loading in a document. Text measurements are
 * cached by font string, and the string does not change when a web font arrives, so a cache
 * includes this number in its key and starts afresh after a load. It mirrors a fact about the
 * document (which fonts are ready), not state of any view, so it is kept per document and
 * shared by every cache in it.
 */
const epochs = new WeakMap<Document, number>();

export function fontEpoch(doc: Document | undefined): number {
  if (!doc) return 0;
  let epoch = epochs.get(doc);
  if (epoch === undefined) {
    epoch = 0;
    epochs.set(doc, epoch);
    doc.fonts?.addEventListener("loadingdone", () => {
      epochs.set(doc, (epochs.get(doc) ?? 0) + 1);
    });
  }
  return epoch;
}
