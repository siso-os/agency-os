// origin: siso build. Rules to start from, made of the tables, rooms and lists that are here. One that needs what is not here is not shown.
import type { Box } from '../base/box.ts'
import { newId, type Act, type Lang, type Rule, type Table, type When } from '../base/model.ts'
import { dateOf } from '../remind/left.ts'
import { USUAL, waysTo } from '../remind/remind.ts'
import { doneOf } from '../fields/values.ts'
import { stockOf } from '../stock/stock.ts'

export interface ReadyRule { id: string; name: string; rule: Pick<Rule, 'when' | 'then'> }
type Undone<T> = T extends unknown ? Omit<T, 'id'> : never
const act = (one: Undone<Act>): Act => ({ id: newId(), ...one }) as Act
const byOrder = <T extends { order: number }>(all: T[]) => [...all].sort((a, z) => a.order - z.order)
const firstToken = (table: Table, fallback: string) => `{${table.fields[0]?.name ?? fallback}}`

export function readyRules(box: Box, lang: Lang, today: string): ReadyRule[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), out: ReadyRule[] = [], add = (id: string, name: string, when: When, ...then: (Undone<Act> | false | undefined)[]) => { const some = then.filter((one) => !!one); if (some.length) out.push({ id, name, rule: { when, then: some.map(act) } }) }
  const tables = byOrder(box.all('table')), person = (table: Table) => table.fields.find((one) => one.type === 'person'), due = (table: Table) => table.fields.find((one) => one.type === 'date' && one.due), named = t('{Name}', '{Tên}')
  const work = tables.find((one) => person(one) && due(one)), done = tables.find((one) => doneOf(one) && one !== work) ?? tables.find((one) => doneOf(one)), room = byOrder(box.all('room').filter((one) => one.kind === 'room'))[0], agent = box.all('person').find((one) => one.agent), lists = box.all('list').filter((one) => !one.bin), form = tables.find((one) => one.views.some((view) => view.kind === 'form')) ?? tables[0]
  const booked = tables.find((one) => dateOf(one) && waysTo(box, one).length)
  const clients = tables.find((one) => one !== work && one.fields.some((f) => f.type === 'phone' || f.type === 'email') && waysTo(box, one).length)
  const stocked = tables.find((one) => !!stockOf(one))

  // Four multi-step automations for shops and agencies: quote follow-up, bad review triage, new client onboarding, and repeated low stock.
  add(
    'quote-followup',
    t('No answer to a quote in 3 days', 'Báo giá không có hồi âm sau 3 ngày'),
    { is: 'quote' },
    {
      do: 'wait',
      for: {
        is: 'until',
        event: { is: 'answer' },
        count: 3,
        unit: 'days',
        met: [act({ do: 'tell', who: ['*owners'], words: t('{Who} answered quote {Number} ({Amount}).', '{Ai} đã trả lời báo giá {Số} ({Số tiền}).') })],
        else: [
          act({ do: 'write', words: t('Hello {Who}, just checking in on quote {Number}. Any questions we can help with?', 'Chào {Ai}, bên mình hỏi thăm về báo giá {Số}. Bạn có cần trao đổi thêm gì không ạ?') }),
          act({ do: 'tell', who: ['*owners'], words: t('No answer to quote {Number} from {Who} after 3 days. Follow-up sent.', 'Chưa thấy {Ai} trả lời báo giá {Số} sau 3 ngày. Đã gửi lời hỏi thăm.') }),
        ],
      },
    },
  )
  add(
    'bad-asked',
    t('A bad answer to “how was it?”', 'Khách chấm điểm thấp cho “trải nghiệm thế nào?”'),
    { is: 'asked' },
    {
      do: 'if',
      checks: [{ on: 'fact', key: 'score', is: 'under', value: 3 }],
      yes: [
        act({ do: 'tell', who: ['*owners'], words: t('{Who} gave {Score}/5 on {Number}: “{Words}”. Follow up today.', '{Ai} chấm {Điểm}/5 cho {Số}: “{Lời}”. Cần liên hệ lại hôm nay.') }),
        ...(work ? [act({ do: 'add', table: work.id, words: t('Follow up with {Who} ({Score}/5 on {Number})', 'Liên hệ lại {Ai} ({Điểm}/5 cho {Số})') })] : []),
        ...(agent ? [act({ do: 'job', agent: agent.id, words: t('Read what {Who} said about {Number} ({Score}/5): “{Words}”. Draft a calm reply for me to check.', 'Đọc phản hồi của {Ai} về {Số} ({Điểm}/5): “{Lời}”. Soạn câu trả lời điềm tĩnh để tôi xem trước.') })] : []),
      ],
      no: [
        act(room
          ? { do: 'say', room: room.id, words: t('{Who} gave {Score}/5 on {Number}: “{Words}”.', '{Ai} chấm {Điểm}/5 cho {Số}: “{Lời}”.') }
          : { do: 'tell', who: ['*owners'], words: t('{Who} gave {Score}/5 on {Number}: “{Words}”.', '{Ai} chấm {Điểm}/5 cho {Số}: “{Lời}”.') }),
      ],
    },
  )
  if (clients) {
    const clientName = firstToken(clients, t('Name', 'Tên'))
    add(
      'new-client-weeks',
      t('A new client’s first two weeks', 'Hai tuần đầu của khách hàng mới'),
      { is: 'added', table: clients.id },
      { do: 'write', words: t('Welcome {Who}! Glad to have you with us. Write to us here any time you need something.', 'Chào mừng {Ai}! Rất vui được đồng hành cùng bạn. Cứ nhắn ở đây bất cứ lúc nào cần nhé.') },
      { do: 'wait', for: { is: 'for', count: 3, unit: 'days' } },
      { do: 'write', words: t('Hi {Who}, how is everything going in your first few days?', 'Chào {Ai}, vài ngày đầu trải nghiệm thế nào rồi ạ?') },
      { do: 'wait', for: { is: 'for', count: 11, unit: 'days' } },
      { do: 'tell', who: ['*owners'], words: t(`Two weeks with ${clientName}: check how their first fortnight went.`, `Đủ hai tuần với ${clientName}: hỏi thăm kết quả hai tuần đầu.`) },
    )
  }
  if (stocked) {
    const itemName = firstToken(stocked, t('Name', 'Tên'))
    const timesToken = t('{Times}', '{Số lần}')
    add(
      'low-third-time',
      t('A product under its minimum for the third time', 'Sản phẩm dưới mức tối thiểu lần thứ ba'),
      { is: 'low', table: stocked.id },
      {
        do: 'if',
        checks: [{ on: 'fact', key: 'times', is: 'over', value: 2 }],
        yes: [
          act({ do: 'tell', who: ['*owners'], words: t(`${itemName} is under its minimum for time ${timesToken}. Raise the minimum or check the supplier.`, `${itemName} đã xuống dưới mức tối thiểu lần thứ ${timesToken}. Nên nâng mức tối thiểu hoặc xem lại nhà cung cấp.`) }),
          ...(agent ? [act({ do: 'job', agent: agent.id, words: t(`${itemName} dropped under its minimum ${timesToken} times. Suggest a higher minimum from recent sales.`, `${itemName} đã dưới mức tối thiểu ${timesToken} lần. Đề xuất mức tối thiểu cao hơn theo doanh số gần đây.`) })] : []),
        ],
        no: [
          act({ do: 'tell', who: ['*owners'], words: t(`${itemName} dropped under its minimum (time ${timesToken}).`, `${itemName} vừa xuống dưới mức tối thiểu (lần ${timesToken}).`) }),
        ],
      },
    )
  }

  if (booked) add('remind', t(`${booked.name}: a reminder the day before`, `${booked.name}: nhắc khách trước một ngày`), { is: 'day', table: booked.id, field: dateOf(booked)!.id, days: -1 }, { do: 'write', words: USUAL[lang] })
  if (work) {
    const who = `@${person(work)!.id}`, date = due(work)!
    add('late', t(`Late in ${work.name}: tell whoever is on it`, `${work.name} trễ hạn: báo người phụ trách`), { is: 'day', table: work.id, field: date.id, days: 1 }, { do: 'tell', who: [who], words: t(`${named} was due {${date.name}}. What does it need?`, `${named} đã đến hạn {${date.name}}. Cần gì để xong?`) })
    add('soon', t('A word two days before', 'Nhắc trước hai ngày'), { is: 'day', table: work.id, field: date.id, days: -2 }, { do: 'tell', who: [who], words: t(`In two days: ${named}`, `Còn hai ngày: ${named}`) })
    add('on-you', t('Something is put on somebody', 'Khi giao việc cho ai đó'), { is: 'becomes', table: work.id, field: person(work)!.id }, { do: 'tell', who: [who], words: t(`${named} is yours now`, `${named} giờ là của bạn`) })
  }
  if (done && room) add('done', t(`Finished in ${done.name}: say so to everybody`, `${done.name} xong: báo cho mọi người`), { is: 'becomes', table: done.id, field: doneOf(done)!.field.id, value: doneOf(done)!.done.id }, { do: 'say', room: room.id, words: t(`${named} is done. Thank you.`, `${named} đã xong. Cảm ơn mọi người.`) })
  if (form) add('new', t(`Something new in ${form.name}`, `Có dòng mới trong ${form.name}`), { is: 'added', table: form.id }, { do: 'tell', who: ['*owners'], words: t(`New: ${named}`, `Mới: ${named}`) }, agent && { do: 'job', agent: agent.id, words: t(`Read ${named} and say what is missing in it.`, `Đọc ${named} và cho biết còn thiếu gì.`) })
  if (room) add('monday', t('Monday morning, one question', 'Sáng thứ Hai, một câu hỏi'), { is: 'round', repeat: { every: 'week', days: [1] }, start: today, time: '09:00' }, { do: 'say', room: room.id, words: t('Good morning. What are the three things you finish this week?', 'Chào buổi sáng. Ba việc bạn sẽ xong tuần này là gì?') })
  if (agent) add('friday', t('Friday, the week on one page', 'Thứ Sáu, một trang về cả tuần'), { is: 'round', repeat: { every: 'week', days: [5] }, start: today, time: '15:00' }, { do: 'job', agent: agent.id, words: t('Write one page about this week: what was finished, what is late, what customers said.', 'Viết một trang về tuần này: đã xong gì, gì đang trễ, khách nói gì.') })
  add('late-bill', t('An invoice is late', 'Hoá đơn quá hạn'), { is: 'late' }, { do: 'tell', who: ['*owners'], words: t('{Who} has not paid {Number}, {Amount}, due {Due}', '{Ai} chưa trả {Số}, {Số tiền}, hạn {Hạn}') }, agent && { do: 'job', agent: agent.id, words: t('Write a friendly reminder to {Who} about {Number}, {Amount}. Show it to me before it goes out.', 'Viết lời nhắc lịch sự cho {Ai} về {Số}, {Số tiền}. Cho tôi xem trước khi gửi.') })
  const starter = lists.find((one) => one.repeat.every === 'never')
  add('joins', t('Somebody joins', 'Có người mới'), { is: 'joins' }, starter && { do: 'list', list: starter.id }, room && { do: 'say', room: room.id, words: t('Say hello to {Who}: {Role}.', 'Chào mừng {Ai}: {Vai trò}.') })
  add('off', t('Somebody asks for days off', 'Ai đó xin nghỉ'), { is: 'off' }, { do: 'tell', who: ['*owners'], words: t('{Who} asks for {From} to {Until}', '{Ai} xin nghỉ từ {Từ} đến {Đến}') })
  add('closed', t('A customer writes at night', 'Khách nhắn ngoài giờ'), { is: 'writes', words: '', only: 'closed' }, { do: 'write', words: t('Hello {Who}, we are closed now and will answer first thing in the morning.', 'Chào {Ai}, hiện mình đã hết giờ làm. Sáng mai mình trả lời ngay nhé.') })
  add('first', t('Somebody writes for the first time', 'Khách mới nhắn lần đầu'), { is: 'writes', words: '', only: 'first' }, { do: 'give', who: [] }, { do: 'write', words: t('Hello {Who}, good to hear from you. Somebody is with you in a moment.', 'Chào {Ai}, cảm ơn bạn đã nhắn. Mình trả lời ngay nhé.') })
  add('urgent', t('Somebody says “urgent”', 'Ai đó nói “gấp”'), { is: 'said', words: t('urgent, down, broken', 'gấp, hỏng, sập') }, { do: 'tell', who: ['*owners'], words: '{Who}: {Words}' })
  add('month', t('The first of the month', 'Ngày đầu tháng'), { is: 'round', repeat: { every: 'month', date: 1 }, start: today, time: '08:00' }, { do: 'page', template: 'update', words: t('How the month went', 'Tháng vừa qua thế nào') })
  return out
}
