// origin: siso build. Every edge case of the game's parts, worked out by the engine from made-up work.
import { defineDemo, w } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, RTL_NAME, many } from '../core/fixtures.ts'
import { getLocale } from '@siso-blocks/ui'
import { addDays, board, ladderOf, ledger, levelAt, race, rhythm, standing } from './engine.ts'
import { starterPlan } from './presets.ts'
import { LevelCard, type LevelCardProps } from './level-card.tsx'
import { RhythmCard, type RhythmCardProps } from './rhythm-card.tsx'
import { QuestList, type QuestListProps } from './quest-list.tsx'
import { RankBoard, type RankBoardProps } from './rank-board.tsx'
import { BadgeWall, type BadgeWallProps } from './badge-wall.tsx'
import { RewardLadder, type RewardLadderProps } from './reward-ladder.tsx'
import { GoalRace, type GoalRaceProps } from './goal-race.tsx'
import { KudosList, type KudosListProps } from './kudos-list.tsx'
import { Celebrate, type CelebrateProps } from './celebrate.tsx'
import { PointsBook, type PointsBookProps } from './points-book.tsx'
import { WinsStrip, type WinsStripProps } from './wins-strip.tsx'
import { WinsCard, type WinsCardProps } from './wins-card.tsx'
import { madeUpWork } from './sample.ts'

const TODAY = '2026-12-23', NOW = `${TODAY}T08:00:00Z`, retry = () => {}
const TEAM = ['Hana Le', 'Marcus Bell', 'Priya Nair', 'Tom Ito', 'Zoe Okafor', 'Ivan Petrov', 'Lucia Marin', 'Sam Osei']
const people = () => TEAM.map((name, i) => ({ id: `p${i}`, name, role: [w('Kinh doanh', 'Sales'), w('Vận hành', 'Operations'), w('Hỗ trợ', 'Support')][i % 3]! }))

/** Worked out once for each language: a demo is drawn many times over. */
const once = <T,>(make: (locale: 'vi' | 'en') => T) => { const kept = new Map<string, T>(); return () => { const l = getLocale() === 'vi' ? 'vi' : 'en'; if (!kept.has(l)) kept.set(l, make(l)); return kept.get(l)! } }
const EVENTS = madeUpWork(TEAM.map((_, i) => `p${i}`))
const plan = once((locale) => starterPlan({ locale })), book = once(() => ledger(EVENTS, plan())), mine = once(() => standing(book(), plan(), 'p1', NOW))

/** The states every part shares, around its own ready one. */
export const around = <P extends object>(ready: P, own: Partial<Record<'empty' | 'readOnly' | 'longText' | 'huge' | 'negative' | 'zero' | 'manyItems' | 'narrow', Partial<P>>> & { rtl?: Partial<P> }) => ({
  ready, loading: { ...ready, status: 'loading' as const }, empty: { ...ready, status: 'empty' as const, why: w('Xong việc đầu tiên là có.', 'It starts with the first piece of work finished.'), ...own.empty },
  error: { ...ready, status: 'error' as const, onRetry: retry }, stale: { ...ready, status: 'stale' as const, why: w('Số của sáng nay.', 'This morning\'s figures.') }, offline: { ...ready, status: 'offline' as const },
  forbidden: { ...ready, status: 'forbidden' as const }, readOnly: { ...ready, readOnly: true, ...own.readOnly }, longText: { ...ready, ...own.longText }, huge: { ...ready, ...own.huge },
  negative: { ...ready, ...own.negative }, zero: { ...ready, ...own.zero }, manyItems: { ...ready, ...own.manyItems }, rtl: { ...ready, ...own.rtl }, narrow: { ...ready, ...own.narrow },
})

const wins = defineDemo<WinsStripProps>({ id: 'wins-strip', Component: WinsStrip, cases: once(() => {
  const p = plan(), none = standing([], p, 'p1', NOW)
  return around<WinsStripProps>({ standing: mine(), ladder: ladderOf(p.ladder, '2026-09-30', TODAY), href: '#wins' }, {
    zero: { standing: none }, negative: { standing: none, ladder: undefined }, manyItems: { ladder: undefined },
    longText: { standing: { ...mine(), quests: [{ ...mine().quests[0]!, name: LONG_NAME, done: false }] } }, huge: { standing: { ...mine(), level: levelAt(HUGE, p) } } })
}) })
const level = defineDemo<LevelCardProps>({ id: 'level-card', Component: LevelCard, cases: once(() => {
  const p = plan(), s = mine()
  return around<LevelCardProps>({ state: s.level, today: s.today, week: s.week }, { longText: { name: LONG_NAME }, huge: { state: levelAt(HUGE, p), week: 1_000_000 }, negative: { state: levelAt(-20, p), today: 0, week: 0 }, zero: { state: levelAt(0, p), today: 0, week: 0 }, manyItems: { state: levelAt(5200, p) } })
}) })
const steady = defineDemo<RhythmCardProps>({ id: 'rhythm-card', Component: RhythmCard, cases: once(() => {
  const p = plan()
  return around<RhythmCardProps>({ rhythm: mine().rhythm }, { zero: { rhythm: rhythm([], 'p1', p, TODAY) }, negative: { rhythm: rhythm(book().filter((l) => l.day < '2026-12-01'), 'p1', p, TODAY) }, manyItems: { rhythm: rhythm(book(), 'p0', p, TODAY, { count: 26 }) } })
}) })
const quests = defineDemo<QuestListProps>({ id: 'quest-list', Component: QuestList, cases: once(() => {
  const list = mine().quests
  return around<QuestListProps>({ quests: list, onOpen: retry }, { longText: { quests: [{ ...list[0]!, name: LONG_NAME }] }, huge: { quests: [{ ...list[0]!, need: 1_000_000, have: 420_000, points: 250_000, done: false }] }, negative: { quests: list.map((q) => ({ ...q, daysLeft: 0, per: 'week', done: false })) }, zero: { quests: list.map((q) => ({ ...q, have: 0, done: false })) }, manyItems: { quests: many(10_000, (i) => ({ ...list[i % list.length]!, id: `q${i}` })) }, rtl: { quests: [{ ...list[0]!, name: RTL_NAME }, ...list.slice(1)] } })
}) })
const ranks = defineDemo<RankBoardProps>({ id: 'rank-board', Component: RankBoard, cases: once(() => {
  const all = people(), rows = board(book(), all.map((x) => x.id), '2026-12-01', '2026-12-31')
  return around<RankBoardProps>({ rows, people: all, me: 'p4', onOpen: retry }, {
    readOnly: { names: 'mine' }, longText: { people: all.map((x) => ({ ...x, name: LONG_PERSON, role: LONG_NAME })) }, huge: { rows: rows.map((r) => ({ ...r, points: r.points * 1_000_000, gap: r.gap && r.gap * 1_000_000 })) },
    negative: { rows: rows.map((r) => ({ ...r, move: -3 })) }, zero: { rows: all.map((x) => ({ who: x.id, points: 0, rank: null, move: null, share: 0, gap: null })) },
    manyItems: { people: many(10_000, (i) => ({ id: `m${i}`, name: `${TEAM[i % TEAM.length]} ${i + 1}` })), rows: many(10_000, (i) => ({ who: `m${i}`, points: 10_000 - i, rank: i + 1, move: 0, share: 1 - i / 10_000, gap: i ? 1 : null })), me: 'm400' }, rtl: { people: all.map((x) => ({ ...x, name: RTL_NAME })) } })
}) })
const badges = defineDemo<BadgeWallProps>({ id: 'badge-wall', Component: BadgeWall, cases: once(() => {
  const list = mine().badges
  return around<BadgeWallProps>({ badges: list, today: TODAY, onOpen: retry }, { longText: { badges: list.map((b) => ({ ...b, name: LONG_NAME, why: LONG_NAME })) }, huge: { badges: list.map((b) => ({ ...b, need: 1_000_000, have: 420_000, at: null })) }, negative: { badges: list.map((b) => ({ ...b, at: '2024-02-29' })) }, zero: { badges: list.map((b) => ({ ...b, have: 0, at: null })) }, manyItems: { badges: many(10_000, (i) => ({ ...list[i % list.length]!, id: `b${i}` })) } })
}) })
const ladder = defineDemo<RewardLadderProps>({ id: 'reward-ladder', Component: RewardLadder, cases: once(() => {
  const steps = plan().ladder
  return around<RewardLadderProps>({ ladder: ladderOf(steps, '2026-09-30', TODAY), today: TODAY }, { longText: { ladder: ladderOf(steps.map((s) => ({ ...s, name: LONG_NAME, gives: LONG_NAME })), '2026-09-30', TODAY) }, huge: { ladder: ladderOf(steps, '1996-01-01', TODAY) }, negative: { ladder: ladderOf(steps, '2027-02-01', TODAY) }, zero: { ladder: ladderOf(steps, TODAY, TODAY) }, manyItems: { ladder: ladderOf(many(10_000, (i) => ({ ...steps[i % steps.length]!, id: `s${i}`, after: { days: i } })), TODAY, TODAY) } })
}) })
const goal = defineDemo<GoalRaceProps>({ id: 'goal-race', Component: GoalRace, cases: once(() => {
  const days = [1, 2, 3, 4, 5], at = (have: number, goal: number) => ({ have, goal, race: race(have, goal, '2026-12-01', '2026-12-31', TODAY, days) }), by = TEAM.slice(0, 4).map((name, i) => ({ id: `p${i}`, name, share: .4 - i * .1 }))
  return around<GoalRaceProps>({ title: w('Doanh thu tháng 12', 'December sales'), ...at(84_200, 120_000), money: true, by }, { longText: { title: LONG_NAME }, huge: at(HUGE * .7, HUGE), negative: { ...at(12, 90), money: false }, zero: { ...at(0, 90), money: false, by: [] }, manyItems: { ...at(130, 120), money: false }, narrow: { ...at(61, 90), money: false } })
}) })
const kudos = defineDemo<KudosListProps>({ id: 'kudos-list', Component: KudosList, cases: once(() => {
  const items = [
    { id: '1', from: TEAM[2]!, to: TEAM[4]!, day: TODAY, mark: 'rocket' as const, text: w('Ở lại giúp mình gói xong đơn cuối. Không có bạn là trễ rồi.', 'Stayed to pack the last order with me. It would have been late without you.') },
    { id: '2', from: TEAM[1]!, to: TEAM[0]!, day: '2026-12-22', mark: 'heart' as const, text: w('Gọi lại cho khách khó tính nhất tuần và họ đã cười.', 'Called back the hardest customer of the week, and they laughed.') },
    { id: '3', from: TEAM[5]!, to: TEAM[3]!, day: '2026-12-18', mark: 'book' as const, text: w('Viết lại hướng dẫn, người mới tự làm được.', 'Rewrote the guide, and the new people manage on their own.') },
  ]
  return around<KudosListProps>({ items, today: TODAY, onSay: retry }, { longText: { items: [{ ...items[0]!, from: LONG_PERSON, to: LONG_PERSON, text: `${LONG_NAME} ${LONG_NAME}` }] }, zero: { items: [] }, manyItems: { items: many(10_000, (i) => ({ ...items[i % 3]!, id: `k${i}` })) }, rtl: { items: [{ ...items[0]!, from: RTL_NAME }] } })
}) })
const cheer = defineDemo<CelebrateProps>({ id: 'celebrate', Component: Celebrate, cases: once(() => around<CelebrateProps>(
  { title: w('Năm mươi việc!', 'Fifty done!'), text: w('Bạn vừa xong việc thứ năm mươi.', 'You just finished your fiftieth.'), emblem: { shape: 'hex', mark: '50', tone: 'gold', tier: 4 }, points: 30, gains: [w('Lên cấp 6', 'Level 6')], onGo: retry, onMore: retry },
  { longText: { title: LONG_NAME, text: LONG_NAME, gains: [LONG_NAME] }, huge: { points: HUGE }, zero: { points: 0, gains: [] }, manyItems: { gains: many(10_000, (i) => w(`Quà ${i}`, `Gift ${i}`)) } })) })
const card = defineDemo<WinsCardProps>({ id: 'wins-card', Component: WinsCard, cases: once(() => {
  const p = plan(), none = standing([], p, 'p1', NOW), rich = { ...mine(), level: levelAt(98_765_432, { level: { first: 100, grow: 1.02 } }) }
  return around<WinsCardProps>({ standing: mine(), href: '#wins' }, { zero: { standing: none }, huge: { standing: rich }, longText: { standing: { ...mine(), quests: mine().quests.map((q) => ({ ...q, done: false, name: LONG_NAME })) } }, rtl: { standing: { ...mine(), quests: mine().quests.map((q) => ({ ...q, name: RTL_NAME })) } } })
}) })

const points = defineDemo<PointsBookProps>({ id: 'points-book', Component: PointsBook, cases: once(() => {
  const p = plan(), some = EVENTS.filter((e) => e.who === 'p1').slice(-9), last = some.at(-1)!
  const lines = ledger([...some, { ...last, at: `${TODAY}T07:00:00Z` }, ...many(7, (i) => ({ id: `add${i}`, who: 'p1', at: `${TODAY}T06:0${i}:00Z`, rule: 'add' })), { id: 'odd', who: 'p1', at: `${TODAY}T07:30:00Z`, rule: 'new-kind' }], p)
  return around<PointsBookProps>({ lines, plan: p }, { longText: { lines: lines.map((l) => ({ ...l, note: LONG_NAME, quest: undefined })) }, huge: { lines: lines.map((l) => ({ ...l, given: 1_000_000, asked: 1_000_000 })) }, negative: { lines: lines.map((l) => ({ ...l, given: 0, why: 'undone' })) }, zero: { lines: [] }, manyItems: { lines: many(10_000, (i) => ({ ...lines[i % lines.length]!, id: `l${i}` })) } })
}) })
export const GAME_DEMOS: import('../core/types.ts').BankDemo<any>[] = [wins, card, level, steady, quests, ranks, badges, ladder, goal, kudos, cheer, points]
