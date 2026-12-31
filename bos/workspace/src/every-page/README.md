# Every page

Goes through every page of the app with **Next**, and says how each one is used in three steps, in English and Vietnamese.

**Open it.** Put `?walk` in the address. In the example it begins with the agency and goes on to the home shop for the pages an agency has no use for: `/workspace?walk`. The shop alone, in Vietnamese: `/workspace?shop&walk&lang=vi`. In somebody's own house, open **How to use** and press **Walk through every page**: it takes the pages that person may open, in the order of a day.

The bar stands under the app and covers nothing, so every page can be tried on the way. Press the name in it for the three steps, the other language, and all pages with a tick on those already seen. The arrow keys work in the bar. **Stop here** ends it.

**A new page** needs three steps in `guide-en.ts` and in `guide-vi.ts`. What stands in “ ” must be written in the app letter for letter. The test fails when a page has no guide, or when a guide names a button that is gone:

`npx vitest run --project blocks bos/test/workspace-round.test.ts`
