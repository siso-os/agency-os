# The game layer: what it does and why

`bos/src/game` turns finished work into points, levels, a weekly rhythm, quests, badges, a board, a ladder for time with
the business and a race to a shared goal. `engine.ts` works all of it out from one list of `WorkEvent`s, so a host only has
to say what was finished, by whom and when. `starterPlan()` is a full plan that suits any office on day one.

## The rules it holds to

| Rule | Why |
|---|---|
| Points are never money, and no screen shows them beside pay. | Paying for points turns a game into piecework, and people then work the points. |
| The rhythm is by the week, with passes for quiet weeks. Days off never count against anyone. | A daily streak punishes weekends, holidays and sick days. |
| Work that is easy to repeat is capped by the day. Undoing work takes its points back. | Without this the fastest way up the board is to make noise. |
| Every event becomes a line in the points book, and a line that gave nothing says why. | People stop trusting a score they cannot check. |
| Nobody is ranked last for having no points. A manager can turn the board off, or show it by team. | A board helps the people near the top and puts off everyone else. |
| A badge once earned stays earned. | Taking back a reward costs more goodwill than the reward made. |
| Confetti only for something this person just did. | A celebration of someone else's work is an interruption. |
| Anyone can turn the game off for themselves, and nothing else on the screen changes. | It is a layer over the work, never a gate in front of it. |

These came from the game screens we already run, design feedback, and published studies of games at work. The
studies were read second-hand on 23 Dec 2026 and are not cited here as proof. The last two rows are the host's job: the
parts draw what they are given.

## In the workspace

`workspace/src/wins` is the whole of it at work. `work.ts` reads what is finished out of the business itself (rows, checklists, answers to
customers, shifts taken over, thank-yous), so nothing is scored twice and nothing is entered for the score. `road.ts` is time with the
business: a step promises nothing until an owner writes what it gives, and whoever answers for somebody is asked to arrange it a week
before. Anybody can say they do not want to be counted; the road and the thank-yous stay theirs.

## Use it

```tsx
import { ledger, levelAt, pointsOf, starterPlan, LevelCard, WinsStrip } from '@siso-blocks/bos'

const plan = starterPlan({ locale: 'en', zone: 'Europe/London' })
const book = ledger(plan, events)      // events: { id, who, at, rule }[]
```

- **Rules:** `finish` 10, `forward` 3, `decide` 5, `add` 2, `thanks` 4. A business renames them or adds its own.
- **Where events come from:** an audit log is enough. `packages/client-os` derives them from its own (`os_audit`).
- **Pictures:** badges are `Emblem`s (`bos/src/art`): a shape, a mark, a tone and a tier. No image files.
- **Shapes of the parts** follow Trophy UI (`trophyso/ui`, MIT), redrawn on the kit's tokens. No file was copied.
