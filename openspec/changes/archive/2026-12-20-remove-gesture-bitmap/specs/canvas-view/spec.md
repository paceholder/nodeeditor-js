# Spec Delta

## REMOVED Requirements

### Requirement: Gesture bitmap reuse (SHOULD)
**Reason**: Drawing the last frame stretched during a pan or zoom blurs the view, and the cost it hid, a slow zoomed-out overview, is gone: the overview of 10,000 nodes now paints in about 14 ms. It was a second painting path to keep correct for no remaining gain.
**Migration**: Remove the `gestureBitmap` option from mount options and React props. Every scene frame is an exact repaint; read `scenePaints` as a plain count of painted scene frames instead of `{ exact, reused }`.
