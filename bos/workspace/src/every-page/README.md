# Every page

Goes through every page of the app with **Next**, and says how each one is used in three steps, in English and Vietnamese.

**Open it.** Put `?walk` in the address. In the example it begins with the agency and goes on to the home shop for the pages an agency has no use for: `/workspace?walk`. The shop alone, in Vietnamese: `/workspace?shop&walk&lang=vi`. In somebody's own house, open **How to do this** and press **Walk through every page**: it takes the pages that person may open, in the order of a day.

**It begins with a question:** the pages that matter most, all of them, or the day of one job. A job is walked as somebody who has it, so what is hidden from them is hidden here too.

**The card** beside each page says what the owner does there, and on its other tab what the team does, with which jobs may change it, only look, or see only their own. Somebody with a job also reads what they may not do and do not see there. Nobody writes that: it is read from their rights (`may.ts`), so it is there for a job made tomorrow. **Play** goes on by itself: it reads the card, points at the buttons one after another, and opens the next page. A press on the page stops it.

**A voice** says the card when it opens, once, where the round has recordings (`voice` in `ask.ts`, a folder; `voice.ts`). Nothing moves by itself but in **Play**, and there the next page waits until the voice has finished. It is quiet at once on Next, back, pause, **Sound off** and when the page is left, and off stays off. The folder holds `clips.json`, `{ "clips": [{ "text": "…", "file": "home-you.m4a" }] }`, and the files it names. A recording is found by the exact words of the card: when the words change, the card is silent until it is recorded again, and never says something else than it shows. A browser lets a page speak only after a press, so the first press on the question at the start opens the sound.

The bar stands under the app and covers nothing, so every page can be tried on the way. Press the name in it for the map: all pages by the part of the day they belong to, with a tick on those already seen. The arrow keys work in the bar. **Stop here** ends it.

**Show me.** The arrow in the bar, and “Show me on the page” in **How to do this** go through the three steps on the page itself: a light stands on the button each step names. It finds the button by the words in “ ”, so nothing has to be kept up to date; a step that names none, or one that is not on the page just now, stands in the middle.

**A new page** needs three steps in `guide-en.ts` and in `guide-vi.ts`, and two lines in `duty-en.ts` and `duty-vi.ts`: what the owner does there, and what the team does; a third where the team changes something, for a job that only looks. What stands in “ ” must be written in the app letter for letter. The test fails when a page has no guide, or when a guide names a button that is gone:

`npx vitest run --project blocks bos/test/workspace-round.test.ts`
