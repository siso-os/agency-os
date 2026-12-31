// What a message gives as tasks: the wish, not the talk around it.
import { describe, expect, it } from 'vitest'
import { messageTasks } from '../workspace/src/mine/batch.ts'

const now = { day: '2026-12-30', minute: 540 }
const cut = (text: string) => { const { asked, rest } = messageTasks(text, now, []); return [asked.map((one) => one.title), rest.map((one) => one.title)] }
describe('a message gives the task it asks for', () => {
  it.each<[string, string[], string[]]>([
    ['Here it is. Quick one: invoice INV-0054 says 40 signs, we took 38. Can you change it before I pay? Our bookkeeper closes the month today.',
      ['Invoice INV-0054 says 40 signs, we took 38. Can you change it before I pay'], ['Here it is', 'Our bookkeeper closes the month']],
    ['Hi! Could you please send the signed contract again?', ['Send the signed contract again'], ['Hi']],
    ['Thanks for yesterday. The door still sticks. We need a new hinge.', ['We need a new hinge'], ['Thanks for yesterday', 'The door still sticks']],
    ['Order cups Friday, send photos tomorrow at ten', ['Order cups', 'Send photos'], []],
    ['For the opening:\n- Blue cups\n- Napkins\n- Cake', ['Blue cups', 'Napkins', 'Cake'], ['For the opening']],
    ['Internet at Harbour Street: the man comes on the day before. I will stand next to him.', ['Internet at Harbour Street: the man comes on the day before'], ['I will stand next to him']],
    ['In the basement there is no signal. Please check the router', ['Check the router'], ['In the basement there is no signal']],
    ['Em gửi hình vườn để anh chị hình dung. Nhờ mình gửi báo giá trước thứ sáu nhé', ['Nhờ mình gửi báo giá trước'], ['Em gửi hình vườn để anh chị hình dung']],
    ['Chào shop, giao hàng ngày mai được không ạ?', ['Giao hàng'], []],
    ['👍', ['👍'], []],
  ])('%s', (text, asked, rest) => expect(cut(text)).toEqual([asked, rest]))
  it('keeps the day of the wish and a place for each, so one taken away can come back', () => {
    const { asked, rest } = messageTasks('Hello. Please call Northline tomorrow at ten. It rains here.', now, [])
    expect(asked[0]).toMatchObject({ title: 'Call Northline', day: '2026-12-31', time: 600, nth: 1 })
    expect(rest.map((one) => one.nth)).toEqual([0, 2])
  })
})
