// origin: siso build. Three weeks of the made-up agency's rota: what each team does, how many that takes, who comes when, and the clock of whoever has come.
// The hours each team keeps are in staff.ts. One evening still needs somebody.
import type { Duty, Held, Need, Post, Shift } from '../../base/model.ts'
import { partNow } from '../../cover/shifts.ts'
import { mondayOn } from '../../rota/plan.ts'
import { dayKey } from '../../fields/api.ts'
import type { Agency } from './open.ts'
import { USUAL, staffOf, type Team } from './staff.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, ALL = [1, 2, 3, 4, 5, 6, 7]

export const rotaOf = (a: Agency): Held => {
  const { t, at, on, now, held } = a, duty: Duty[] = [], need = (id: string, days: number[], from: string, until: string, many: number): Need => ({ id, days, from, until, many })
  const post = (id: string, name: string, tone: Post['tone'], order: number, who: string[], needs: Need[], dates?: Post['dates']): Post => ({ id, name, tone, order, who, needs, ...(dates ? { dates } : {}), by: 'iris', at: at(-120) }), staff = staffOf(a), names = (of: Team) => USUAL[of].map(([who]) => who)
  const first = Math.round((new Date(`${mondayOn(on(0))}T12:00`).getTime() - at(0, 12)) / (24 * HOUR))
  for (let day = first - 7; day < first + 14; day++) for (const of of Object.keys(USUAL) as Team[]) for (const who of new Set(names(of))) {
    const one = staff.on(who, at(day)); if (!one) continue
    const said = { who, start: one.from, end: one.until, post: `ag-${of}` }; duty.push({ id: `ag-duty-${who}-${on(day)}`, ...said, by: 'iris', at: at(-12), told: { ...said, at: at(-12) } })
  }
  // June cannot on one of the evenings to come, and somebody who is free would: whoever plans has the last word.
  const free = (day: string) => names('shows').find((who) => !duty.some((one) => one.who === who && dayKey(one.start) === day)), evening = duty.find((one) => one.who === 'june' && one.start > now && free(dayKey(one.start)))
  if (evening) evening.give = { by: 'june', taker: free(dayKey(evening.start)), at: at(0, 0), why: t('Dentist visit at 18:30', 'Đi nha sĩ lúc 18:30') }
  // Tomorrow evening two shows go out at once, and one more pair of hands is needed than there is.
  const weekend = (days: number) => [0, 6].includes(new Date(at(days, 12)).getDay()), shows = [need('ag-n-show-1', [1, 2, 3, 4, 5, 6], '10:00', '18:00', 1), need('ag-n-show-2', [1, 2, 3, 4, 5], '18:00', '21:00', 1), need('ag-n-show-3', [6, 7], '16:00', '23:00', 1)]
  const posts = [
    post('ag-desk', t('Booking desk', 'Bàn đặt lịch'), 'action', 1, ['mina', 'rosa', 'grace', 'lucas', 'petra', 'tariq', 'sami', 'iris'], [need('ag-n-desk-1', ALL, '06:00', '14:00', 1), need('ag-n-desk-2', ALL, '16:00', '00:00', 1), need('ag-n-desk-3', ALL, '22:00', '06:00', 1)]),
    post('ag-shows', t('Shows', 'Buổi diễn'), 'info', 2, names('shows'), shows, { [on(1)]: [...shows, need('ag-n-show-4', ALL, '18:00', '23:00', weekend(1) ? 1 : 2)] }),
    post('ag-outreach', t('Outreach', 'Tìm người mới'), 'warn', 3, names('outreach'), [need('ag-n-out', [1, 2, 3, 4, 5], '10:00', '17:00', 2)]),
    post('ag-content', t('Content', 'Nội dung'), 'ok', 4, names('content'), [need('ag-n-content', [1, 2, 3, 4, 5], '10:00', '17:00', 2)]),
    post('ag-house', t('Office and care', 'Văn phòng và chăm sóc'), 'neutral', 5, names('house'), [need('ag-n-house', [1, 2, 3, 4, 5], '10:00', '17:00', 2)]),
  ]
  const now_ = partNow({ all: (of: string) => (held as Record<string, unknown[]>)[of] ?? [], one: (of: string, id: string) => ((held as Record<string, { id: string }[]>)[of] ?? []).find((one) => one.id === id) } as never, now), mine = { who: 'iris', start: now_.from, end: now_.until, post: 'ag-desk' }
  duty.push({ id: 'ag-duty-iris-now', ...mine, by: 'rosa', at: at(-7), told: { ...mine, at: at(-7) } })
  // Who was there, by the clock: distinct arrival, finish and break offsets per shift so no two people clock the exact same minutes.
  const clocked = new Set((held.shift ?? []).map((one) => `${one.who} ${dayKey(one.start)}`))
  const hash = (text: string, seed: number) => [...text].reduce((sum, each) => (sum * 31 + each.charCodeAt(0)) % 997, seed)
  const BREAKS = [25, 30, 35, 40, 45] as const
  const shift = duty.filter((one) => (one.id === 'ag-duty-iris-now' || one.start + 4 * MINUTE < now) && one.start > at(first - 7, 0) && !clocked.has(`${one.who} ${dayKey(one.start)}`)).map((one): Shift => {
    const startOff = (hash(one.id, 7) % 19) - 10, endOff = (hash(one.id, 53) % 27) - 8, rest = BREAKS[hash(one.id, 19) % BREAKS.length]!
    const end = one.end + endOff * MINUTE
    return { id: `ag-clock-${one.id}`, who: one.who!, start: Math.min(now - MINUTE, one.start + startOff * MINUTE), ...(end < now ? { end, rest } : {}) }
  })
  return { post: posts, duty, shift, leave: staff.leave }
}
