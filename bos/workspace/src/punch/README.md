# Time card

Open Time → Yours. Push the bottom edge of the card into the slot or press Start the clock. Press Stop to print the second time. Tap a pair of times to edit that shift, or the day to add a shift. The card uses the shifts, corrections, leave and week that Time already shows you. Nothing about the card is saved separately.

## Three ways to punch

1. Slide a loose card from the side into a narrow slot. The fingers cover the line that should get ink and aiming takes both hands.
2. Pull a lever on a stationary machine. A good snap, but the paper would feel like a screen bolted to a box.
3. Rest the card in the slot and press its lower edge down. It follows the thumb, resists, then the rollers catch. The case dips as the stamp strikes. When the card springs back you see the ink. This takes a short stroke near the thumb, leaves each shift free to tap, and works as a single button with a keyboard. This is the one here.

The clock changes when the stamp hits. A drag released short of the catch springs back without writing. A short tap runs the whole stroke. With reduced motion the same action prints immediately.

## References

The inset dial and metal rim of a [Bundy clock](https://en.wikipedia.org/wiki/Time_clock), the horizontal paper guide on the [Amano TCX-35](https://amano.com/time-clocks-document-stamps/), the direct controls in [Things](https://culturedcode.com/things/), [Duolingo](https://design.duolingo.com/animation) character poses and the exposed card edge in [Apple Wallet](https://www.apple.com/wallet/) are visual references only. No third-party images, animation or application code are used. The interaction uses React (MIT) and browser pointer events and animations. The paper, machine and mouse are original SISO art. The face and shift editor are Agency OS components.

## Shortcuts and checks

On Home only someone with a prior shift sees an edge. Pull from the name to punch. After clocking out the edge stays tucked away until tomorrow. The clock on a task opens Time with the task chosen. A running shift keeps its original task until stopped. If a clock looks forgotten, Home opens Time for the existing prompt.

The case and window live separately in [case.css](case.css) and [mouse.css](mouse.css). Their oak, paper grain and two dormouse poses are cropped from the Desk team's original paintings. No new font is loaded. The stamp uses the app's own tabular figures.

From packages/siso-blocks run `node_modules/.bin/vitest run --project blocks bos/workspace/src/punch bos/test/workspace-weeks.test.ts`. For the phone gesture, check a short pull, a full pull and two rapid presses. On a shift crossing midnight, only the first row gets an IN and only the second gets an OUT.
