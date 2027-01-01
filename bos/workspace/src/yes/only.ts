// origin: a partner's list, taken over and set on the box. Of what waits for a yes, what waits for this owner and nobody else: the oldest first, each with
// why it needs them. What could be answered by somebody else as well is not in it.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { deedWaits, jobWaits } from '../hands/answer.ts'
import type { Ask } from '../modules.tsx'
import { answers, isOwner, payOf } from '../base/line.ts'
import { CARE, COST, CREDIT, JOINS, REVERSAL } from './gate.ts'
import { gateSays } from './say.ts'

type Lang = 'en' | 'vi'
const SAYS: Record<Lang, Record<'pay' | 'boss' | 'gave' | 'owner' | 'agent' | 'credit' | 'care' | 'back' | 'cost' | 'join', string>> = {
  en: { pay: 'Too large for anybody else to agree to', boss: '{who} answers to you', gave: 'You gave this work', owner: 'Only an owner can say it', agent: '{who} works for you', credit: 'More credit than was agreed', care: 'It may hold something private', back: 'Money or goods go back, and only you had no part in the sale', cost: 'What it costs moves by more than one person may move it', join: 'Two customers with orders or debts become one, and nobody else here can agree to it' },
  vi: { pay: 'Khoản này quá lớn, chỉ bạn duyệt được', boss: '{who} do bạn quản lý', gave: 'Bạn đã giao việc này', owner: 'Chỉ chủ mới quyết được', agent: '{who} làm việc cho bạn', credit: 'Nợ nhiều hơn mức đã duyệt', care: 'Có thể có một điều riêng', back: 'Tiền hoặc hàng trả lại, và chỉ bạn không dính đến đơn này', cost: 'Giá vốn thay đổi nhiều hơn mức một người được tự quyết', join: 'Gộp hai khách có đơn hàng hoặc công nợ, và không còn ai khác duyệt được' },
}
/** Modules whose questions only an owner is asked. */
const OWNERS = new Set(['pay', 'people', 'budgets', 'costs', 'profit', 'screens'])
/** Whose yes it takes, as far as that can be said, and in one line why. */
function whose(box: Box, ask: Ask & { of: string }, lang: Lang): { who: string[]; why: string } | undefined {
  const t = SAYS[lang], name = (who: Parameters<typeof called>[0]) => called(who, lang), deed = box.one('deed', ask.id), bill = box.one('bill', ask.id), leave = box.one('leave', ask.id), week = box.one('week', ask.id), job = box.one('job', ask.id)
  if (deed) { const gate = deed.gates?.flatMap((id) => box.one('gate', id) ?? [])[0]; return { who: deedWaits(box, deed), why: deed.gates?.includes(CREDIT) ? t.credit : deed.gates?.includes(CARE) ? t.care : deed.gates?.includes(REVERSAL) ? t.back : deed.gates?.includes(COST) ? t.cost : gate ? gateSays(box, gate, lang) : deed.gates?.includes(JOINS) ? t.join : t.agent.replace('{who}', name(box.one('person', deed.by))) } }
  if (bill) { const what = payOf(bill, box), who = answers(box, bill.by, what); return { who, why: answers(box, bill.by, 'deed').some((one) => who.includes(one)) ? t.boss.replace('{who}', name(box.one('person', bill.by))) : t.pay } }
  if (leave || week) { const by = (leave ?? week)!.who; return { who: answers(box, by, leave ? 'off' : 'week'), why: t.boss.replace('{who}', name(box.one('person', by))) } }
  if (job) return { who: jobWaits(box, job), why: job.by === box.me ? t.gave : t.agent.replace('{who}', name(box.one('person', job.agent))) }
  return OWNERS.has(ask.of) ? { who: box.all('person').filter(isOwner).map((one) => one.id), why: t.owner } : undefined
}
export type Only<T> = T & { why: string }
export function onlyYou<T extends Ask & { of: string }>(box: Box, asks: T[], lang: Lang): Only<T>[] {
  if (!isOwner(box.one('person', box.me))) return []
  return asks.filter((one) => one.yes).flatMap((one) => { const it = whose(box, one, lang); return it?.who.length === 1 && it.who[0] === box.me ? [{ ...one, why: it.why }] : [] }).sort((a, z) => a.at - z.at)
}
