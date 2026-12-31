// origin: siso build. Orders of the made-up company in every state there is, and the money that came for them. Nobody in it exists.
import type { Held, Order, OrderLine, OrderState, Payment } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { dayKey } from './fields/values.ts'
import { daysOn } from './time/hours.ts'

const at = (days: number, hour: number, minute = 0) => Math.min(daysOn(dayStart(Date.now()), days) + (hour * 60 + minute) * 60_000, Date.now() - 90_000), on = (days: number) => dayKey(daysOn(dayStart(Date.now()), days) + 43_200_000)
export function ordered(currency: string): Pick<Held, 'order' | 'payment'> {
  const line = (id: string, words: string, count: number, price: number, more: Partial<OrderLine> = {}): OrderLine => ({ id, words, count, price, tax: '20', ...more })
  const one = (id: string, number: string, row: string, who: string, by: string, made: number, lines: OrderLine[], steps: [to: OrderState, by: string, at: number, why?: string][], more: Partial<Order> = {}): Order => ({ id, number, row, who, lines, currency, state: steps.at(-1)?.[0] ?? 'draft', steps: steps.map(([to, whom, when, why], n) => ({ id: `${id}-${n}`, to, by: whom, at: when, ...(why ? { why } : {}) })), by, at: made, ...more })
  const paid = (id: string, order: string, by: string, when: number, amount: number, more: Partial<Payment> = {}): Payment => ({ id, order, dir: 'in', way: 'card', for: 'rest', amount, currency, by, at: when, ...more })
  return {
    order: [
      one('o-cedar', '1041', 'cedar', 'Cedar School', 'marcus', at(0, 8, 40), [line('a', 'Printed handbook, A5', 60, 640, { off: { percent: '10' } }), line('b', 'Delivery', 1, 1800)], [], { day: on(6) }),
      one('o-bluebird', '1040', 'bluebird', 'Bluebird Travel', 'tom', at(-1, 16, 5), [line('a', 'Wall map, framed', 3, 14500), line('b', 'Hanging it', 1.5, 4800)], [], { day: on(4), note: 'They would like to see the frame first.' }),
      one('o-fjord', '1038', 'fjord', 'Fjord Supply', 'tom', at(-3, 10, 20), [line('a', 'Shelf signs', 120, 390), line('b', 'Spare holders', 20, 150), line('c', 'Reading glasses, for the counter', 2, 1200, { tax: '5' })], [['confirmed', 'tom', at(-3, 14, 10)]], { day: on(0), time: '15:30', off: { cents: 2500 }, note: 'Holders in the small box, please.' }),
      one('o-mira', '1039', 'mira', 'Mira Print', 'priya', at(-2, 9, 15), [line('a', 'Sample books', 12, 2650)], [['confirmed', 'priya', at(-1, 9, 30)]], { day: on(2) }),
      one('o-lantern', '1037', 'lantern', 'Lantern Foods', 'marcus', at(-5, 11), [line('a', 'Menu boards', 8, 5400), line('b', 'Chalk pens', 24, 220)], [['confirmed', 'marcus', at(-5, 11, 30)], ['ready', 'linh', at(-1, 17, 10)]], { day: on(-1) }),
      one('o-quarry', '1036', 'quarry', 'Quarry & Sons', 'priya', at(-6, 13, 25), [line('a', 'Safety signs, outdoor', 40, 1850)], [['confirmed', 'priya', at(-6, 15)], ['ready', 'linh', at(0, 8, 15)]], { day: on(0), time: '11:00' }),
      one('o-orchard', '1034', 'orchard', 'Orchard Clinic', 'hana', at(-9, 9, 50), [line('a', 'Appointment cards', 2000, 9), line('b', 'Card stand', 2, 1400)], [['confirmed', 'hana', at(-9, 10)], ['ready', 'linh', at(-5, 16)], ['over', 'linh', at(-4, 10, 30)]], { day: on(-4) }),
      one('o-tideway', '1033', 'tideway', 'Tideway Boats', 'tom', at(-12, 14), [line('a', 'Boat names, cut letters', 4, 8800), line('b', 'Fitting', 2, 4500)], [['confirmed', 'tom', at(-12, 15)], ['ready', 'linh', at(-7, 12)], ['over', 'tom', at(-6, 9)]], { day: on(-6), back: [{ id: 'o-tideway-back', by: 'tom', at: at(-2, 11, 20), why: 'One name was spelt wrong', lines: [{ line: 'a', count: 1 }] }] }),
      one('o-northline', '1032', 'northline', 'Northline', 'priya', at(-15, 10), [line('a', 'Badges with names', 85, 320), line('b', 'Lanyards', 85, 95)], [['confirmed', 'priya', at(-15, 10, 40)], ['ready', 'linh', at(-11, 15)], ['over', 'priya', at(-10, 9, 30)]], { day: on(-10) }),
      one('o-aldgate', '1035', 'aldgate', 'Aldgate Studio', 'priya', at(-8, 12), [line('a', 'Drawing tubes', 30, 780)], [['confirmed', 'priya', at(-8, 12, 30)], ['cancelled', 'priya', at(-6, 9, 40), 'They found some in the cellar']]),
    ],
    payment: [
      paid('pay-fjord', 'o-fjord', 'tom', at(-3, 14, 12), 20000, { for: 'deposit' }),
      paid('pay-quarry', 'o-quarry', 'priya', at(-6, 15, 5), 88800, { way: 'transfer' }),
      paid('pay-orchard', 'o-orchard', 'linh', at(-4, 10, 35), 10000, { for: 'part', way: 'cash' }),
      paid('pay-tideway', 'o-tideway', 'tom', at(-6, 9, 5), 53040),
      paid('pay-north-wrong', 'o-northline', 'priya', at(-10, 9, 32), 42300, { way: 'cash' }),
      paid('pay-north-turn', 'o-northline', 'priya', at(-10, 9, 36), 42300, { dir: 'back', way: 'cash', turns: 'pay-north-wrong', why: 'It was by card, not in cash' }),
      paid('pay-north', 'o-northline', 'priya', at(-10, 9, 37), 42330),
    ],
  }
}
