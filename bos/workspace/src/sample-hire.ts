// origin: siso build. A part of the made-up company that is not there yet: a desk to hire their cameras out. An agent has it ready and waits
// for a yes, so whoever looks around can walk through it, and press.
import type { Change, Checklist, Choice, Field, Kind, Kinds, PartOf, Room, Row, Step, Table, Tone } from './base/model.ts'

const ONE_DAY = 86_400_000
const pick = (...all: [string, Tone][]): Choice[] => all.map(([label, tone]) => ({ id: label.toLowerCase().replaceAll(' ', '-'), label, tone }))
const field = (id: string, name: string, type: Field['type'], part: Partial<Field> = {}): Field => ({ id, name, type, ...part })
const view = (id: string, name: string, kind: Table['views'][number]['kind'], part: Partial<Table['views'][number]> = {}) => ({ id, name, kind, tests: [], sort: [], hidden: [], ...part })

export function hireDesk(by: string, at: number, start: number, key: (at: number) => string, currency: string): Change[] {
  const day = (n: number, hour = 9) => start + n * ONE_DAY + hour * 3_600_000
  const table = (id: string, name: string, one: string, icon: string, order: number, fields: Field[], views: Table['views']): Table => ({ id, name, one, icon, order, by, at, fields, views })
  const all: { [K in Kind]?: Kinds[K][] } = {
    table: [
      table('h-kit', 'Kit', 'Item', 'Camera:action', 90, [field('name', 'Item', 'text'), field('state', 'State', 'choice', { options: pick(['On the shelf', 'ok'], ['Out', 'info'], ['In repair', 'crit']) }), field('kind', 'Kind', 'choice', { options: pick(['Camera', 'info'], ['Lens', 'action'], ['Light', 'warn'], ['Sound', 'neutral']) }), field('rate', 'A day', 'money', { currency }), field('worth', 'Worth', 'money', { currency }), field('looked', 'Last looked at', 'date')],
        [view('all', 'Everything', 'grid', { group: 'kind' }), view('board', 'Where it is', 'board', { group: 'state' })]),
      table('h-out', 'Hires', 'Hire', 'CalendarDays:info', 91, [field('name', 'Hire', 'text'), field('state', 'State', 'choice', { options: pick(['Asked', 'neutral'], ['Booked', 'info'], ['Out', 'warn'], ['Late', 'crit'], ['Back', 'ok']) }), field('what', 'Item', 'link', { to: 'h-kit' }), field('who', 'For', 'link', { to: 'companies' }), field('from', 'From', 'date'), field('until', 'Back by', 'date', { due: true }), field('days', 'Days', 'number'), field('owed', 'To pay', 'sum', { sum: '{Days} * {Item.A day}', currency })],
        [view('board', 'By state', 'board', { group: 'state' }), view('time', 'Who has what', 'timeline', { date: 'from', until: 'until' }), view('all', 'Every hire', 'grid', { sort: [{ field: 'from' }] })]),
      table('h-fix', 'Repairs', 'Repair', 'Wrench:warn', 92, [field('name', 'What is wrong', 'text'), field('state', 'State', 'choice', { options: pick(['Found', 'crit'], ['At the workshop', 'warn'], ['Mended', 'ok']) }), field('what', 'Item', 'link', { to: 'h-kit' }), field('cost', 'Cost', 'money', { currency }), field('since', 'Since', 'date')], [view('all', 'Everything', 'grid'), view('board', 'By state', 'board', { group: 'state' })]),
    ] satisfies Table[],
    // "Hire desk: open hires as tickets, how many kit are out, kit that is on the shelf, …", as that sentence lays it out.
    screen: [{ id: 'h-screen', name: 'Hire desk', icon: 'Store:action', ground: 'clean lobby', order: 3, top: true, by, at }],
    part: ([
      [{ is: 'press', words: 'New hire', does: { way: 'row', table: 'h-out' } }, 12], [{ is: 'press', words: 'A camera is back', does: { way: 'say', room: 'h-room', words: 'A camera is back' } }, 12],
      [{ is: 'number', ask: { of: 'table', table: 'h-kit', tests: [{ field: 'state', is: 'is', value: ['out'] }] }, as: 'number' }, 4, true], [{ is: 'rows', table: 'h-out', as: 'tickets', tests: [{ field: 'state', is: 'not', value: ['back'] }], sort: { field: 'until' } }, 8, true],
      [{ is: 'rows', table: 'h-kit', as: 'queue', tests: [{ field: 'state', is: 'is', value: ['on-the-shelf'] }], sort: { field: 'looked' } }, 12, true],
    ] satisfies [PartOf, number, true?][]).map(([what, wide, tall], n) => ({ id: `h-part-${n}`, screen: 'h-screen', order: n + 1, what, wide, ...(tall ? { tall } : {}), by, at })),
    room: [{ id: 'h-room', name: 'hire desk', kind: 'room', about: 'What goes out, what comes back, what is broken', people: [], order: 90, read: {} }] satisfies Room[],
  }
  const row = (of: string, order: number, id: string, values: Row['values']) => (all.row ??= []).push({ id, table: of, order, by, at, made: at, values } as Row)
  ;([['k-a', 'Cinema camera A', 'out', 'camera', 180, 6200], ['k-b', 'Cinema camera B', 'on-the-shelf', 'camera', 180, 6200], ['k-35', 'Lens 35 mm', 'out', 'lens', 38, 1450], ['k-85', 'Lens 85 mm', 'on-the-shelf', 'lens', 38, 1600], ['k-panel', 'Light panel', 'on-the-shelf', 'light', 25, 520], ['k-lamp', 'Lamp on a stand', 'in-repair', 'light', 18, 340], ['k-mic', 'Clip microphones, a pair', 'on-the-shelf', 'sound', 30, 610]] as const).forEach(([id, name, state, kind, rate, worth], n) => row('h-kit', n, id, { name, state, kind, rate, worth, looked: key(day(-3 - n * 4)) }))
  ;([['o-1', 'Harvest film', 'out', 'k-a', 'northline', -1, 2], ['o-2', 'Product pictures', 'out', 'k-35', 'mira', -3, 1], ['o-3', 'Open day', 'booked', 'k-b', 'orchard', 4, 6], ['o-4', 'Interviews', 'booked', 'k-mic', 'aldgate', 5, 5], ['o-5', 'Shop window', 'asked', 'k-panel', 'mira', 9, 12], ['o-6', 'Workshop', 'back', 'k-85', 'northline', -9, -7]] as const).forEach(([id, name, state, what, who, from, until], n) => row('h-out', n, id, { name, state, what: [what], who: [who], from: key(day(from)), until: key(day(until)), days: until - from + 1 }))
  row('h-fix', 0, 'x-1', { name: 'The stand does not lock', state: 'at-the-workshop', what: ['k-lamp'], cost: 45, since: key(day(-5)) })
  const step = (id: string, words: string, part: Partial<Step> = {}): Step => ({ id, words, ask: 'tick', ...part })
  const list = (id: string, name: string, icon: string, order: number, steps: Step[]): Checklist => ({ id, name, icon, order, steps, repeat: { every: 'never' }, start: key(at), who: [], by, at })
  all.list = [
    list('h-hand', 'Hand it over', 'Package:info', 90, [step('a', 'Everything on the hire is in the case'), step('b', 'Batteries full'), step('c', 'Picture of it as it leaves', { ask: 'photo' }), step('d', 'They know when it is due back')]),
    list('h-home', 'It comes back', 'Warehouse:ok', 91, [step('a', 'Everything is in the case'), step('b', 'Scratches or knocks?', { ask: 'choice', choices: ['None', 'Some, written down'] }), step('c', 'Cards emptied'), step('d', 'Batteries on the charger'), step('e', 'Put it back on the shelf')]),
  ]
  return (Object.entries(all) as [Kind, { id: string }[]][]).flatMap(([of, some]) => some.map((one) => ({ id: `hire-${one.id}`, of, item: one.id, was: null, now: one as Change['now'], by, at })))
}
