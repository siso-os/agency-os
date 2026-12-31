// origin: kit build. Our own drawn families in the parts' catalogue: scenes, grounds, moments, medals, agents' figures, rooms
// and icons that move. The names come out of the families themselves, so a new drawing is found the day it is drawn.
import { AWARD_NAMES } from '../awards/catalog.ts'
import type { PartEntry, PropDoc } from '../core/entry.ts'
import { GROUND_NAMES } from '../grounds/types.ts'
import { TURN_PAIRS } from '../icon-moves/turn-glyphs.ts'
import { MOMENTS, WAITINGS } from '../moments/moments-data.ts'
import { CUTS } from '../papercut/cuts.ts'
import { ROOM_IDS } from '../rooms/rooms.ts'
import { CARD_PICTURES } from '../scenery/cards.ts'
import { CLAY_NAMES } from '../scenery/clay-data.ts'
import { OBJECT_LIST } from '../scenery/objects-list.ts'
import { SCENERY_NAMES } from '../scenery/scenery.ts'
import { SOUNDS } from '../sounds/index.ts'

const p = (name: string, type: string, note?: string, required?: boolean): PropDoc => ({ name, type, ...(required ? { required } : {}), ...(note ? { note } : {}) })
const list = (names: readonly string[]) => names.join(', ')
/** In the app every family comes through `base/art.tsx`, which loads it when a page first shows one. */
const LATE = 'In the app take it from base/art.tsx: it loads with the first page that shows one.'
export const CREW_NAMES = ['seller', 'bookkeeper', 'stock', 'buyer', 'support', 'marketer', 'planner', 'researcher', 'writer', 'coach', 'producer', 'scout', 'checker', 'dispatcher', 'cashier', 'deputy'] as const

export const DRAWN_ENTRIES: PartEntry[] = [
  {
    id: 'scenery', name: 'Scenery', origin: 'kit build, drawn by us', files: ['bos/src/scenery/scenery.tsx', 'bos/src/scenery/drawings.tsx', 'bos/src/scenery/scenery.css'],
    summary: `${SCENERY_NAMES.length} large scenes in the house's colours, each with one small movement of its own: ${list(SCENERY_NAMES)}.`,
    import: "import { Scenery } from '@siso-blocks/bos/scenery'", props: [p('name', 'SceneryName', LATE, true), p('width', 'number', 'Height follows, 480 to 300.')], states: ['moving once', 'still', 'dark'],
    use_when: ['An empty place, a first visit, a finished day, a page that is not there: <Nothing scene="stock-room">.'], avoid_when: ['Beside work: a scene is for a page with nothing on it yet.'],
  },
  {
    id: 'grounds', name: 'Ground', origin: 'kit build, drawn by us', files: ['bos/src/grounds/ground.tsx', 'bos/src/grounds/drawn.tsx', 'bos/src/grounds/covers.tsx', 'bos/src/grounds/shaders.ts', 'bos/src/grounds/grounds.css'],
    summary: `${GROUND_NAMES.length} grounds and covers in the house's colours, some of them living: ${list(GROUND_NAMES)}.`,
    import: "import { Ground } from '@siso-blocks/bos/grounds'", props: [p('name', 'GroundName', LATE, true), p('still', 'boolean', 'No movement.'), p('quiet', 'boolean', 'Dialled back, for text on top.')], states: ['living', 'still', 'quiet', 'dark', 'no WebGL: drawn'],
    use_when: ['The cover of a page, a person, a course; behind a sign-in card.'], avoid_when: ['Behind a table or a form.'],
  },
  {
    id: 'moments', name: 'Moment', origin: 'kit build, drawn by us', files: ['bos/src/moments/moment.tsx', 'bos/src/moments/moment-drawings.tsx', 'bos/src/moments/moments.css'],
    summary: `${MOMENTS.length} short drawings that play once when something went well: ${list(MOMENTS)}.`,
    import: "import { Moment } from '@siso-blocks/bos/moments'", props: [p('name', 'MomentName', LATE, true), p('size', 'number'), p('label', 'string', 'Read aloud.')], states: ['playing', 'at rest', 'less motion'],
    use_when: ['The one act a page is for has just been done: paid, sent, signed, counted.'], avoid_when: ['Something that happens forty times a day beside a till: 28 px, and never over the sum.'],
  },
  {
    id: 'waiting', name: 'Waiting, Pulse, Rolling', origin: 'kit build, drawn by us', files: ['bos/src/moments/waiting.tsx', 'bos/src/moments/pulse.tsx', 'bos/src/moments/rolling.tsx', 'bos/src/moments/moments.css'],
    summary: `${WAITINGS.length} drawings for a wait that say what is being waited for (${list(WAITINGS)}), a calm dot for what is live, and figures that roll to their new sum.`,
    import: "import { Waiting, Pulse, Rolling } from '@siso-blocks/bos/moments'", props: [p('Waiting name', 'WaitingName', LATE, true), p('Pulse tone', 'PulseTone'), p('Rolling value', 'number')], states: ['after 250 ms', 'long wait', 'less motion'],
    use_when: ['A wait longer than a blink.', 'A figure that changes while somebody looks at it.'], avoid_when: ['A list whose shape is known: Skeleton.'],
  },
  {
    id: 'awards', name: 'Award, AwardCard, AwardWall', origin: 'kit build, drawn by us', files: ['bos/src/awards/award.tsx', 'bos/src/awards/award-card.tsx', 'bos/src/awards/award-wall.tsx', 'bos/src/awards/catalog.ts', 'bos/src/awards/awards.css'],
    summary: `${AWARD_NAMES.length} medals in bronze, silver and gold with a ring for how far somebody is, one to turn in the hand, and a shelf of them: ${list(AWARD_NAMES)}.`,
    import: "import { Award, AwardCard, AwardWall } from '@siso-blocks/bos/awards'", props: [p('name', 'AwardName', LATE, true), p('tier', 'AwardTier'), p('progress', 'number', '0 to 1.'), p('locked', 'boolean'), p('size', 'number')], states: ['won', 'locked', 'on the way', 'just won'],
    use_when: ['Something a person or a team reached, with the day it happened.'], avoid_when: ['A state of a row: Badge.', 'Money: a medal is never for a sum.'],
  },
  {
    id: 'progression', name: 'Level, Streak, Rank, QuestBar', origin: 'kit build, drawn by us', files: ['bos/src/awards/progression.tsx', 'bos/src/awards/awards.css'],
    summary: 'How far somebody is: a level as a stone that grows, a streak as a flame that rests on days off, a rank, and a bar with stops and a prize at each.',
    import: "import { Level, Streak, Rank, QuestBar } from '@siso-blocks/bos/awards'", props: [p('Level n', 'number', LATE, true), p('Streak days', 'number'), p('QuestBar stops', 'QuestStop[]')], states: ['new', 'rising', 'resting', 'highest'],
    use_when: ['A game at work that people may leave.'], avoid_when: ['A plan with a date: Progress.'],
  },
  {
    id: 'trophy-cabinet', name: 'Cabinet, LiftOut, TurningTrophy', origin: 'kit build, drawn by us', files: ['bos/src/awards/cabinet.tsx', 'bos/src/awards/lift.tsx', 'bos/src/awards/turning.tsx', 'bos/src/awards/turning-clay.ts', 'bos/src/awards/stands.ts'],
    summary: 'A lit cabinet of clay trophies on blocks of bronze, silver, gold or the house colour. What was earned stands in it, the next ones as an outline with how far they are. Pressed, one lifts off its shelf, turns round once by itself and then in the hand, and has its day and its deed cut into the back.',
    import: "import { Cabinet, LiftOut, TurningTrophy } from '@siso-blocks/bos/awards'", props: [p('Cabinet items', 'CabinetItem[]', LATE, true), p('CabinetItem thing', 'string', 'Which clay thing it is, so the picture stands exactly as the model that is turned.'), p('Cabinet onPick', '(id, from) => void', 'Gives the thing that was pressed, for LiftOut.'), p('LiftOut from', 'HTMLElement | null'), p('TurningTrophy name', 'string', 'One of twelve clay things; any other one stays as `still`.'), p('TurningTrophy cut', '{ front, back }', 'What is cut into its block.'), p('--aw-turning', 'CSS length', 'How large it may be: 480px unless the page says otherwise.')], states: ['earned', 'on the way', 'lifted out', 'turned round', 'empty', 'no graphics card'],
    use_when: ['What one person earned, on their own page.'], avoid_when: ['A comparison of people: it draws no order and knows none.', 'A state of a row: Badge.'],
  },
  {
    id: 'person-page', name: 'PersonShell, PersonPart, YourDays, PersonCard', origin: 'kit build', files: ['bos/src/profile/person.tsx', 'bos/src/profile/days.tsx', 'bos/src/profile/person-card.tsx', 'bos/src/profile/person.css'],
    summary: 'One page for anybody: their place behind a large face, what they do, the time where they are, what they are on, three ways to reach them, and parts under it. With it the small card for any face, and the hours of a day, a week and a year as calm squares.',
    import: "import { PersonShell, PersonPart, YourDays, PersonCard } from '@siso-blocks/bos'", props: [p('PersonShell face, name', 'ReactNode', 'As words, or as a field on one\'s own page.', true), p('PersonShell place, clock, facts, ways', 'ReactNode'), p('PersonShell side, below', 'ReactNode', 'Beside the parts, and under both over the full width.'), p('YourDays now, week, year', 'days', 'Only for the one whose hours they are.')], states: ['own page', 'somebody else', 'an agent', 'left', 'no place chosen', 'phone'],
    use_when: ['A colleague, an agent, a customer.', 'A face somebody rests on.'], avoid_when: ['Hours of other people: YourDays is for the one who worked them.'],
  },
  {
    id: 'crew', name: 'Crew, CrewLine', origin: 'kit build, drawn by us', files: ['bos/src/crew/crew.tsx', 'bos/src/crew/roles.tsx', 'bos/src/crew/crew.css'],
    summary: `The agents as ${CREW_NAMES.length} drawn figures, each busy with its trade and in seven states (resting, listening, thinking, working, asking, done, stuck): ${list(CREW_NAMES)}.`,
    import: "import { Crew, CrewLine } from '@siso-blocks/bos/crew'", props: [p('role', 'CrewRole', LATE, true), p('state', 'CrewState'), p('bust', 'boolean', 'Head and shoulders, from 24 px.'), p('size', 'number')], states: ['resting', 'listening', 'thinking', 'working', 'asking', 'done', 'stuck'],
    use_when: ['Wherever an agent stands beside people.'], avoid_when: ['A person: Face.'],
  },
  {
    id: 'rooms', name: 'Building, Room', origin: 'kit build, drawn by us', files: ['bos/src/rooms/building.tsx', 'bos/src/rooms/room.tsx', 'bos/src/rooms/pieces.ts', 'bos/src/rooms/rooms.css'],
    summary: `A company as a house one walks into: ${ROOM_IDS.length} rooms (${list(ROOM_IDS)}) with people at work and a light where somebody is needed.`,
    import: "import { Building, Room } from '@siso-blocks/bos/rooms'", props: [p('Building rooms', 'BuildingRoom[]', LATE, true), p('onOpen', '(room) => void'), p('Room room', 'RoomId')], states: ['busy', 'quiet', 'closed', 'needs somebody'],
    use_when: ['The whole company at a glance; the head of a department\'s page.'], avoid_when: ['More than twenty rooms: a list.'],
  },
  {
    id: 'turn-icon', name: 'TurnIcon, MoveIcon', origin: 'kit build, drawn by us', files: ['bos/src/icon-moves/turn-icon.tsx', 'bos/src/icon-moves/move-icon.tsx', 'bos/src/icon-moves/icon-moves.css'],
    summary: `One icon that turns into another when what it does changes (${list(TURN_PAIRS.map((one) => `${one.from} to ${one.to}`))}). Every icon of ours also moves under the pointer by itself; a house can switch that off.`,
    import: "import { TurnIcon } from '@siso-blocks/bos/icon-moves'", props: [p('from', 'string', LATE, true), p('to', 'string', undefined, true), p('on', 'boolean'), p('size', 'number')], states: ['off', 'turning', 'on', 'less motion'],
    use_when: ['Copy that was copied, play and pause, light and dark, open and shut.'], avoid_when: ['An icon that says the same before and after.'],
  },
  {
    id: 'living-cards', name: 'Living', origin: 'kit build, painted for us', files: ['bos/src/scenery/living.tsx', 'bos/src/scenery/living.ts', 'bos/src/scenery/living.css', 'bos/src/scenery/cards.ts'],
    summary: `${Object.keys(CARD_PICTURES).length} cards in cut paper with a lamp behind them and real depth under the pointer: animals with a job, thanks, and a tree that grows with the years.`,
    import: "import { Living } from '@siso-blocks/bos/cards'", props: [p('name', 'string', LATE, true), p('children', 'ReactNode'), p('self', 'boolean'), p('label', 'string'), p('className', 'string')], states: ['still', 'moving', 'less motion', 'light', 'dark'],
    use_when: ['Something to collect or to give: a helper, a thank-you, a milestone.'], avoid_when: ['A row of facts: a picture that says nothing about them is in the way.'],
  },
  {
    id: 'paper-sheet', name: 'PaperSheet, CutMark, CutPick', origin: 'kit build, drawn by us', files: ['bos/src/papercut/sheet.tsx', 'bos/src/papercut/cuts.ts', 'bos/src/papercut/sheet.css'],
    summary: `A sheet of paper with a lamp behind it and one hole for each time something has to happen (${list(Object.keys(CUTS))}): light falls through those that are done. CutMark is one small in a list, CutPick picks one.`,
    import: "import { PaperSheet } from '@siso-blocks/bos/papercut'", props: [p('cut', 'string', LATE, true), p('need', 'number', undefined, true), p('have', 'number', undefined, true), p('is', 'string'), p('small', 'boolean'), p('children', 'ReactNode')], states: ['shut', 'some open', 'done', 'less motion', 'light', 'dark'],
    use_when: ['A small goal that is counted: a quest, a checklist, days in a row.'], avoid_when: ['A figure somebody has to read exactly: a bar or the number.'],
  },
  {
    id: 'paper-lantern', name: 'Lanterns, Lantern', origin: 'kit build, drawn by us', files: ['bos/src/papercut/lantern.tsx', 'bos/src/papercut/lantern.css'],
    summary: 'Paper lanterns on one string. One burns when it can be had, and its icon falls as a shadow on the paper; the others hang dark.',
    import: "import { Lantern, Lanterns } from '@siso-blocks/bos/papercut'", props: [p('n', 'number', undefined, true), p('lit', 'boolean', undefined, true), p('shade', 'ReactNode', undefined, true), p('children', 'ReactNode', undefined, true)], states: ['lit', 'dark', 'less motion'],
    use_when: ['A handful of things to choose from, some of them within reach: rewards, treats, places.'], avoid_when: ['A shop with prices and pictures: product cards.'],
  },
  {
    id: 'paper-guest', name: 'PaperGuest', origin: 'kit build, drawn by us', files: ['bos/src/papercut/puppet.tsx', 'bos/src/papercut/puppets.ts', 'bos/src/papercut/puppet.css'],
    summary: 'A wolf, a moose and a giraffe cut from paper, whose face goes with what is said to them: cross, listening, not so sure, glad, gone. Their mouth moves with each answer and they look up when somebody writes.',
    import: "import { PaperGuest } from '@siso-blocks/bos/papercut'", props: [p('id', 'string', LATE, true), p('mood', 'string'), p('beat', 'number'), p('hears', 'boolean'), p('className', 'string')], states: ['first', 'heard', 'doubt', 'glad', 'gone', 'less motion'],
    use_when: ['A talk that is practised or played, where a face says how it goes.'], avoid_when: ['A real customer or a colleague: their own picture.'],
  },
  {
    id: 'clay-spot', name: 'ClaySpot', origin: 'kit build, drawn by us', files: ['bos/src/scenery/clay.tsx', 'bos/src/scenery/clay-files.ts', 'bos/src/scenery/clay.css'],
    summary: `${CLAY_NAMES.length} things in soft clay, painted in the house's own colour as they are drawn (${list(CLAY_NAMES)}). Resting ones lose their colour.`,
    import: "import { ClaySpot } from '@siso-blocks/bos/scenery'", props: [p('name', 'string', LATE, true), p('size', 'number'), p('dim', 'boolean'), p('tint', 'string'), p('label', 'string')], states: ['in colour', 'resting', 'light', 'dark'],
    use_when: ['One warm picture on a card of its own: a prize, a guide, an offer, a slide.'], avoid_when: ['Beside a drawn scene or a line mark: one hand on a page.'],
  },
  {
    id: 'machined-object', name: 'MachinedObject', origin: 'kit build, drawn by us', files: ['bos/src/scenery/objects.tsx', 'bos/src/scenery/objects-s1.ts', 'bos/src/scenery/objects-biz.ts', 'bos/src/scenery/objects.css'],
    summary: `${OBJECT_LIST.length} things in cut metal and glass with one light in the house's colour (${list(OBJECT_LIST.map((one) => one.name))}).`,
    import: "import { MachinedObject } from '@siso-blocks/bos/scenery'", props: [p('name', 'string', LATE, true), p('size', 'number'), p('quiet', 'boolean'), p('label', 'string')], states: ['lit', 'quiet', 'light', 'dark'],
    use_when: ['The cover of a guide or a course, a system page, a place in a shop window.'], avoid_when: ['Under 64 px: a mark or an icon.'],
  },
  {
    id: 'light-moves', name: 'RingLap, EdgeLight', origin: 'kit build, drawn by us', files: ['bos/src/moments/light.tsx', 'bos/src/moments/light.css', 'bos/src/moments/warm.ts'],
    summary: 'A ring that fills towards a goal and takes a lap when something happens, and a light that runs once along the edge of a sheet when the goal is reached.',
    import: "import { EdgeLight, RingLap } from '@siso-blocks/bos/moments'", props: [p('share', 'number', undefined, true), p('won', 'boolean'), p('playKey', 'string'), p('size', 'number'), p('contained', 'boolean')], states: ['on the way', 'a lap', 'warm', 'reached', 'less motion'],
    use_when: ['A goal people work towards together, on a page or a wall screen.'], avoid_when: ['A figure that only tells: a bar.'],
  },
  {
    id: 'wave', name: 'wave', origin: 'kit build, drawn by us', files: ['bos/src/moments/wave.ts', 'bos/src/moments/wave.css'],
    summary: 'One wave of light that starts where somebody pressed or let go of something, runs over the whole page in under a second, and leaves the page changed behind it. The same way back.',
    import: "import { placeOf, wave } from '@siso-blocks/bos/moments'", props: [p('change', '() => void', undefined, true), p('from', '{ x, y }', undefined, true), p('way', "'out' | 'back'"), p('tint', 'string'), p('carry', '{ from, to }')], states: ['out', 'back', 'with the thing carried along', 'less motion: the change alone'],
    use_when: ['The whole page changes at one press and somebody should see where it came from: a look, a logo, day and night.'], avoid_when: ['A page that opens, a list that changes, anything that happens more than once in a while.'],
  },
  {
    id: 'sounds', name: 'playSound', origin: 'Kenney Interface Sounds, CC0', files: ['bos/src/sounds/index.ts', 'bos/src/sounds/clips', 'bos/src/sounds/LICENSE-kenney-cc0.txt'],
    summary: `${SOUNDS.length} short sounds (${list(SOUNDS)}), off until the house turns them on, one at a time, fetched when first heard.`,
    import: "import { playSound } from '@siso-blocks/bos/sounds'", props: [], states: ['off', 'on'],
    use_when: ['Work done with the eyes elsewhere: a till, a scanner, a wall screen.'], avoid_when: ['A page somebody reads.'],
  },
]
