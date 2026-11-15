# Tasks

## 1. Asset service

- [ ] 1.1 Add a colour check for tints (D3) as a pure function with a test named for the rule that an unsafe tint is ignored: accepted forms, and rejected ones including a quote, a semicolon, an angle bracket, a keyword name and an empty string; verify `npm run typecheck` and `npm run lint`
- [ ] 1.2 Key the service by reference and tint, keep the screened SVG text per reference, decode one entry per tint with `currentColor` replaced, and extend `drawAsset(ref, rect, tint?)`, `status(ref, tint?)`, `retry` and `invalidate` for all variants (D1, D2, D5); verify `asset-service.test.ts` and `asset-service.browser.test.ts` named for the tinted monochrome icons rule: two tints and one resolver call, a theme change resolves nothing again, no tint looks as before, an unsafe tint draws untinted with the markup unchanged, invalidate drops every tint, a raster asset ignores the tint, and the budget evicts an unused tint

## 2. Theme and painter

- [ ] 2.1 Add the optional `iconTint` node style token and pass it from the image-symbol painter (D4); verify a painter test named for the tinted monochrome icons rule that a theme change alone changes the drawn colour and that a node without the token draws as before, and `src/view/entry-points.test.ts`

## 3. Docs and gates

- [ ] 3.1 Document tints in the asset section of the guide and the theme token table (identity, `currentColor`, raster ignored, the colour grammar) and add a `CHANGELOG.md` line; check `scripts/public-surface.test.ts` and raise a ceiling only if a name was added
- [ ] 3.2 Run `npm run typecheck`, `npm test`, `npm run test:browser`, `npm run lint`, `openspec validate add-icon-tint --strict`; add the row to `openspec/backlog.md` and remove P2 from the ideas line
