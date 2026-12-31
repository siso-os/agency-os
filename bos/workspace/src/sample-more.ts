// origin: siso build. The made-up company's lists that come round, with eight weeks of them behind it, its automations, and the whiteboard
// its move is planned on.
import type { Answer, Board, Checklist, Held, Ran, Round, Rule } from './base/model.ts'
import { HUE, Pen, type Look } from './boards/pen.ts'
import type { Point } from './boards/shapes.ts'
import { fromReady, READY } from './checks/ready.ts'
import { daysBack, daysOf, roundId } from './checks/rounds.ts'
import { dayAt } from './fields/values.ts'

/** The same throw of the dice every time: a page that is drawn twice says the same twice. */
const dice = (words: string) => { let n = 2166136261; for (const letter of words) n = Math.imul(n ^ letter.charCodeAt(0), 16777619); n = Math.imul(n ^ (n >>> 15), 2246822507); return ((n ^ (n >>> 13)) >>> 0) / 4294967296 }
const WHO: [string, string[], number][] = [['opening', ['marcus', 'ines'], 8.4], ['cold', ['hana'], 9.7], ['clean', ['linh', 'leo'], 16], ['closing', ['tom'], 18.2], ['safety', ['marcus'], 11], ['week', ['ines', 'priya'], 15.3], ['month', ['tom'], 10], ['starter', ['amara'], 9]]
const FIGURE: Record<string, [number, number]> = { 'Fridge': [2.6, 1.9], 'Fridge one': [2.4, 1.7], 'Fridge two': [3, 1.6], 'Freezer': [-20.6, 1.8], 'Till counted': [180, 60], 'In the bank today': [41_000, 9000] }

export function lists(): Pick<Held, 'list' | 'round'> {
  const today = daysBack(0), list: Checklist[] = WHO.map(([id, who], order) => ({ id: `l-${id}`, order, who, by: 'ines', at: 0, start: daysBack(60), icon: '', name: '', steps: [], repeat: { every: 'never' }, ...fromReady(READY.find((one) => one.id === id)!, 'en') }))
  const round: Round[] = list.flatMap((one, n) => daysOf(one, daysBack(56), today).flatMap((day): Round[] => {
    const [, who, hour] = WHO[n]!, by = who[Math.floor(dice(`${day}${one.id}who`) * who.length)]!, last = day === today, luck = dice(`${day}${one.id}`)
    if (last ? !['l-opening', 'l-cold'].includes(one.id) : luck < .06) return []
    const steps = last ? one.steps.slice(0, one.id === 'l-cold' ? 2 : 5) : one.steps, begun = dayAt(day) + (hour + luck * .5) * 3_600_000
    const answers = Object.fromEntries(steps.map((step, at): [string, Answer] => {
      const seed = dice(`${day}${one.id}${step.id}`), [low, wide] = FIGURE[step.words] ?? [10, 40], figure = Math.round((low + seed * wide + (seed > .97 ? wide : 0)) * (wide > 20 ? 1 : 10)) / (wide > 20 ? 1 : 10), wrong = step.most !== undefined && figure > step.most
      return [step.id, { by, at: begun + at * 90_000, value: step.ask === 'tick' ? true : step.ask === 'choice' ? step.choices![0] : step.ask === 'number' ? figure : step.ask === 'words' ? 'All good.' : null, ...(wrong ? { note: 'Door was left open. Moved the milk, checked again after an hour.' } : {}) }]
    }).filter(([, answer]) => answer.value !== null))
    return [{ id: roundId(one.id, day), list: one.id, day, steps: one.steps, answers, at: begun, ...(last ? {} : { done: begun + steps.length * 90_000, by }) }]
  }))
  round.push({ id: 'l-starter.noor', list: 'l-starter', day: daysBack(1), steps: list.at(-1)!.steps, answers: Object.fromEntries(list.at(-1)!.steps.slice(0, 3).map((step, n) => [step.id, { value: true, by: 'amara', at: dayAt(daysBack(1)) + n * 600_000 }])), at: dayAt(daysBack(1)), on: { of: 'person', id: 'noor' } })
  return { list, round }
}

export function rules(): Pick<Held, 'rule' | 'ran'> {
  const since = Date.now(), start = daysBack(40), of = (id: string, order: number, part: Pick<Rule, 'when' | 'then'> & Partial<Rule>): Rule => ({ id, on: true, tests: [], by: 'ines', at: dayAt(daysBack(40)) - order, since, ...part })
  const rule = [
    of('r-late', 0, { name: 'Late tasks: tell whoever is on them', when: { is: 'day', table: 'tasks', field: 'due', days: 1 }, then: [{ id: 'a', do: 'tell', who: ['@who'], words: '{Name} was due {Due}. What does it need?' }] }),
    of('r-won', 1, { when: { is: 'becomes', table: 'projects', field: 'state', value: 'done' }, then: [{ id: 'a', do: 'say', room: 'everyone', words: '{Name} is done. Thank you.' }, { id: 'b', do: 'page', template: 'looking-back', words: 'Looking back at {Name}' }, { id: 'c', do: 'job', agent: 'scout', words: 'Ask the customer of {Name} how it went, in three questions.' }] }),
    of('r-monday', 2, { name: 'Monday morning, one question', when: { is: 'round', repeat: { every: 'week', days: [1] }, start, time: '09:00' }, then: [{ id: 'a', do: 'say', room: 'work', words: 'Good morning. What are the three things you finish this week?' }] }),
    of('r-bill', 3, { when: { is: 'late' }, then: [{ id: 'a', do: 'job', agent: 'penny', words: 'Write a friendly reminder to {Who} about {Number}, {Amount}. Show it to me before it goes out.' }] }),
    of('r-starts', 4, { on: false, when: { is: 'joins' }, then: [{ id: 'a', do: 'list', list: 'l-starter' }, { id: 'b', do: 'say', room: 'everyone', words: 'Say hello to {Who}: {Role}.' }] }),
  ]
  const ran = (id: string, days: number[], did: Ran['did'], ons?: Ran['on'][]): Ran[] => days.map((back, n) => ({ id: `${id}.was${n}`, rule: id, at: dayAt(daysBack(back)) + 9 * 3_600_000, did, ...(ons?.length ? { on: ons[n % ons.length] } : {}) }))
  const lateOns: Ran['on'][] = ['t5', 't11', 't1', 't2', 't3', 't4', 't6', 't7', 't8', 't9', 't10'].map((id) => ({ of: 'row', id }))
  return { rule, ran: [...ran('r-late', [1, 2, 2, 4, 5, 5, 5, 8, 9, 11, 12], [{ id: 'a', do: 'tell' }], lateOns), ...ran('r-won', [3, 10], [{ id: 'a', do: 'say' }, { id: 'b', do: 'page' }, { id: 'c', do: 'job' }], [{ of: 'row', id: 'handbook' }, { of: 'row', id: 'brand' }]), ...ran('r-monday', [2, 9, 16, 23], [{ id: 'a', do: 'say' }], [{ of: 'room', id: 'work' }]), ...ran('r-bill', [6], [{ id: 'a', do: 'job' }], [{ of: 'bill', id: 'b4' }])] }
}

export function boards(): Pick<Held, 'board'> {
  const pen = new Pen('mark-'), wall: Look = { wide: 4 }, soft: Look = { fill: HUE.ink[1], stroke: 'transparent' }, at = (back: number, hour: number) => dayAt(daysBack(back)) + hour * 3_600_000
  pen.words(0, 0, 'Harbour Street: who sits where', { size: 40 })
  pen.box(0, 90, 1180, 660, '', { fill: HUE.ink[0], stroke: 'transparent', round: false })
  pen.line([[120, 750], [0, 750], [0, 90], [1180, 90], [1180, 750], [260, 750]], wall)
  pen.line([[760, 90], [760, 200]], wall); pen.line([[760, 300], [760, 400], [1180, 400]], wall); pen.line([[760, 400], [760, 520]], wall); pen.line([[760, 620], [760, 750]], wall)
  // Two long tables by the window, three people on each side.
  const table = (y: number, up: string[], down: string[]) => {
    pen.box(70, y, 600, 96, '', { fill: '#ffffff' })
    const seat = (name: string, n: number, low: boolean) => { const x = 120 + n * 200, on = !!name; pen.round(x + 28, low ? y + 106 : y - 54, 44, 44, '', on ? { fill: HUE.blue[1], stroke: 'transparent' } : { stroke: '#868e96', dash: 'dashed' }); pen.words(x + 50, low ? y + 54 : y + 14, name || 'Free', { size: 20, align: 'center', ink: on ? HUE.blue[2] : '#868e96' }) }
    up.forEach((name, n) => seat(name, n, false)); down.forEach((name, n) => seat(name, n, true))
  }
  table(210, ['Ines', 'Priya', 'Tom'], ['Hana', 'Amara', '']); table(500, ['Linh', 'Leo', 'Marcus'], ['Noor', '', ''])
  const meet = pen.round(870, 190, 200, 130, 'Room for ten', { fill: HUE.green[1], stroke: HUE.green[2], ink: HUE.green[2], size: 22 })
  pen.words(970, 112, 'Meetings', { size: 24, align: 'center' }); pen.words(970, 430, 'Kitchen', { size: 24, align: 'center' })
  pen.box(1090, 480, 60, 220, '', { ...soft, round: false }); pen.round(850, 510, 130, 130, 'Pizza at one', { fill: HUE.orange[1], stroke: HUE.orange[2], ink: HUE.orange[2], size: 20 })
  pen.words(190, 766, 'Lift', { size: 20, align: 'center' })
  pen.note(-330, 610, 'Van at noon on Friday. Desks first, then screens.', 'yellow', { w: 250, h: 130, size: 20 }); const screen = pen.note(1260, 170, 'Screen on this wall', 'yellow', { w: 220, h: 100, size: 20 }); pen.note(1260, 540, 'Kettle, day one!', 'yellow', { w: 220, h: 100, size: 20 })
  pen.line([[-72, 676], [84, 676]], { stroke: HUE.yellow[2] }, 'arrow'); pen.arrow(screen, meet, '', { stroke: HUE.yellow[2] }); pen.line([[1252, 590], [1160, 590]], { stroke: HUE.yellow[2] }, 'arrow')
  // Ringed by hand: the seat that is still being talked about.
  pen.line(Array.from({ length: 34 }, (_, n): Point => { const turn = n / 31 * Math.PI * 2 - 2, wave = 1 + Math.sin(n * 1.7) * .02 + n * .002; return [Math.round(570 + Math.cos(turn) * 70 * wave), Math.round(320 + Math.sin(turn) * 58 * wave)] }), { stroke: HUE.red[2] }, 'freedraw')
  pen.words(664, 336, '?', { size: 40, ink: HUE.red[2] })
  return { board: [{ id: 'harbour', title: 'Harbour Street', icon: 'Map:warn', by: 'marcus', made: at(9, 10), at: at(1, 16), hands: { marcus: at(1, 16), amara: at(2, 11), ines: at(3, 9) }, star: true, drawn: pen.drawn }] }
}
