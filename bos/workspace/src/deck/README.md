# Friday cards

Every Friday (or the last open day before it) three doors stand on the table, and a fan of them on Home. An owner turns them over and hires one
helper; that switches on a real automation from `rules/ready.ts`. Next Friday it says what it did. Undo gives it back, Automations switches it off.
Open **See all 12 automations** under **Your crew** to see each trigger, action and current status.
Finished runs give the card its edge: 10 bronze, 50 silver, 250 gold.

- A new helper: a ready rule in `rules/ready.ts`, its name, trigger, actions and what it counts in `helpers.ts` (both languages), and a picture with the rule's
  id: put the PNG (2:3, the lowest quarter calm) in a folder and run `python3 bin/cards/cut.py <folder> <depth model>` from `bos`.
- `HelperCard` and `ClosedDoor` come from `deck/public.ts`; the picture itself is `Living` from `@siso-blocks/bos/cards`.
- `demo.ts` gives a made-up business the crew its own rules make up: nothing in it is counted that was not done.
