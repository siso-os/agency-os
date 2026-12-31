// origin: siso build. What the made-up company's pages have been through: their versions, who keeps them, who opened them, and a sentence
// whose number has moved on since it was written.
import type { Box } from './base/box.ts'
import { asNow, factId } from './base/facts.ts'
import type { Doc, Held, Past, Row } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { monthsOn } from './docs/keeper.ts'
import { thinned } from './docs/past.ts'
import { textOf, write, type Block } from './docs/write.ts'

const DAY = 86_400_000
export function written(held: Held): { doc: Doc[]; past: Past[] } {
  const now = Date.now(), at = (days: number, hour: number, minute = 0) => Math.min(now - 60_000, dayStart(now + days * DAY) + (hour * 60 + minute) * 60_000), docs = new Map((held.doc ?? []).map((one) => [one.id, one])), past: Past[] = []
  const box = { one: (of: keyof Held, id: string) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) } as unknown as Box, row = (held.row ?? []).find((one) => one.id === 'office')
  const set = (id: string, part: Partial<Doc>) => { const one = docs.get(id); if (one) docs.set(id, { ...one, ...part }) }
  // The spending on the move has gone up since this was written.
  if (row) {
    const fact = { of: 'row' as const, id: 'office', field: 'spent', was: '' }, before = { one: (of: keyof Held, id: string) => (id === 'office' && of === 'row' ? ({ ...row, values: { ...row.values, spent: 8200 } } as Row) : box.one(of as 'row', id)) } as unknown as Box, plan = docs.get('plan')
    if (plan) { const body = plan.body as Block[], where = body.findIndex((one) => one.type === 'view'); set('plan', { body: [...body.slice(0, where), ...write(`So far the move has cost @[fact:${factId(asNow(before, fact))}] out of @[fact:${factId(asNow(box, { ...fact, field: 'budget' }))}].`), ...body.slice(where)] }) }
  }
  const staff = ['ines', 'tom', 'priya', 'marcus', 'linh', 'hana', 'leo', 'amara'], read = (n: number) => Object.fromEntries(staff.slice(0, n).map((one, i) => [one, now - (i + 1) * DAY]))
  for (const [id, n] of [['plan', 8], ['handbook', 7], ['firstweek', 3], ['timeoff', 6], ['voice', 4], ['money', 5], ['meetings', 4], ['monday', 5], ['move', 6]] as const) set(id, { opened: read(n) })
  set('handbook', { keeper: 'amara', pen: ['amara', 'ines'], look: { every: 6, next: monthsOn(now, 4), by: 'amara', at: at(-60, 10) } }); set('timeoff', { keeper: 'amara', look: { every: 12, next: monthsOn(now, 7), by: 'amara', at: at(-150, 10) } }); set('money', { keeper: 'ines', look: { every: 3, next: monthsOn(at(-3, 9), 0), by: 'ines', at: at(-95, 9) } })
  docs.set('autumn', { id: 'autumn', parent: null, order: 90, title: 'Plan for autumn', icon: 'Target:warn', cover: 'law library', by: 'ines', at: at(-120, 15), made: at(-210, 9), shelf: at(-60, 11), body: write('What we said we would do before the winter, and what came of it.\n[x] New prices\n[x] Handbook, second edition\n[ ] A partner in the north') })
  /** Its versions, each made out of the next: what they wrote, then what stood there before. */
  const history = (id: string, steps: [who: string, at: number, back: (body: Block[]) => Block[], part?: Partial<Past>][]) => {
    const doc = docs.get(id); if (!doc) return
    let body = doc.body as Block[]; const made: Past[] = []
    for (const [n, [who, when, back, part]] of steps.entries()) { body = back(body); made.unshift({ id: `${id}-v${steps.length - n}`, doc: id, at: when, who: [who], had: { by: steps[n + 1]?.[0] ?? doc.by, at: (steps[n + 1]?.[1] ?? when - 3 * DAY) + 1_200_000 }, title: doc.title, body, ...part }) }
    past.push(...thinned(made, now))
  }
  const early = Math.min(at(0, 7, 20), now - 95 * 60_000)
  const say = (from: string, to: string) => (body: Block[]) => body.map((one) => ({ ...one, content: Array.isArray(one.content) ? one.content.map((bit) => (bit.type === 'text' ? { ...bit, text: bit.text.replace(from, to) } : bit)) : one.content })), has = (one: Block, word: string) => textOf([one]).includes(word), less = (...gone: string[]) => (body: Block[]) => body.filter((one) => !gone.some((word) => has(one, word))), more = (after: string, text: string) => (body: Block[]) => body.flatMap((one) => (has(one, after) ? [one, ...write(text)] : [one])), both = (...all: ((body: Block[]) => Block[])[]) => (body: Block[]) => all.reduce((now, one) => one(now), body)
  history('plan', [
    ['ines', at(0, 7, 52), say('The move is on time.', 'The move is a week late.')], ['quill', early, less('Decided this month', 'Harbour Street signed', 'Prices on the website', 'Who hosts'), { deeds: ['d-plan'] }], ['tom', at(-1, 17, 20), both(less('So far the move has cost'), more('A second product', '- A bigger office than we need'))], ['priya', at(-2, 11, 5), less('Say less, better')], ['leo', at(-3, 15, 30), say(' needs a day with ', ' is working on it with ')], ['hana', at(-5, 9, 40), less('Hiring for sales', 'Anything that needs')], ['priya', at(-8, 14), both(less('If it does not help'), say('Three things by April', 'Four things by May'))], ['ines', at(-12, 10, 15), (body) => body.slice(0, 5)], ['ines', at(-13, 9), (body) => body.slice(0, 1)],
  ])
  history('handbook', [['amara', at(-1, 16, 20), less('Everything a new person asks')], ['ines', at(-9, 11), say('When you do not know, ask in the room called Everyone.', 'When you do not know, ask Ines.')], ['amara', at(-30, 10), (body) => body.slice(0, 5)]])
  history('voice', [['quill', early, (body) => body.slice(0, -1), { deeds: ['d-voice'] }], ['hana', at(-10, 9), (body) => body.slice(0, 4)]])
  return { doc: [...docs.values()], past }
}
