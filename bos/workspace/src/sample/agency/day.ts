// origin: siso build. A paid studio session and the next few days on Iris's desk.
import type { Held } from '../../base/model.ts'
import type { Agency } from './open.ts'
import { staffOf } from './staff.ts'

const by = 'iris'
export function dayOf({ now, at, on, t, currency, held, people }: Agency): Held {
  /** Whom she meets there: the first of them who is in at that time. On a day nobody is, she does it alone. */
  const staff = staffOf({ people, now }), who = (all: string[], when: number) => [by, ...all.filter((one) => staff.isIn(one, when)).slice(0, 1)]
  // Even just after midnight, both the sale and its receipt belong to today.
  const sold = Math.min(at(0, 9), Math.floor((at(0, 0) + now) / 2))
  const id = 'ag-session', price = 75_000
  const tasks = held.table![0]!, state = tasks.fields.find((one) => one.type === 'choice')!.id
  return {
    order: [{
      id, number: '7501', row: 'cu-6', who: 'Rosa Quill', by, currency, at: sold, state: 'over',
      lines: [{ id: 'ag-session-line', words: t('Studio recording', 'Thu âm tại phòng thu'), count: 1, price, tax: '0' }],
      steps: [{ id: 'ag-session-sold', to: 'over', by, at: sold }],
    }],
    payment: [{ id: 'ag-session-paid', order: id, by, currency, dir: 'in', way: 'transfer', for: 'rest', amount: price, on: on(0), at: sold }],
    day: [
      { id: 'ag-rehearsal', title: t('Studio rehearsal', 'Tập thử tại phòng thu'), start: at(0, 10), end: at(0, 11), people: who(['mateo', 'kofi', 'elsa'], at(0, 10)), by, tone: 'info' },
      { id: 'ag-edit', title: t('Review the first cut', 'Xem bản dựng đầu tiên'), start: at(0, 15), end: at(0, 15, 30), people: who(['clara', 'leila'], at(0, 15)), by, tone: 'action' },
      { id: 'ag-lineup', title: t('Choose the opening act', 'Chọn tiết mục mở màn'), start: at(1, 11), end: at(1, 12), people: who(['dara', 'amina'], at(1, 11)), by, tone: 'ok' },
    ],
    row: [{ id: 'ag-signoff', table: tasks.id, order: 7, by, at: at(-1), made: at(-1), values: { name: t('Approve the final cut', 'Duyệt bản dựng cuối cùng'), [state]: 'todo', who: [by], due: on(3) } }],
  }
}
