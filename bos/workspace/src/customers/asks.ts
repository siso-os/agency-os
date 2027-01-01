// origin: siso build. What waits for an answer in Customers: yearly agreements and set-offs.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import { worthOf } from '../chat/worth.ts'
import { minor } from '../money/sums.ts'
import type { Ask } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { span } from '../time/hours.ts'
import { reopen, send as sendAccord } from '../trade/accord.ts'
import { answer as answerOffset, mayAnswer, movedOn, offsetSays } from '../trade/offset.ts'
import { groupsIn } from '../trade/terms.ts'
import { howWords } from '../outside/how.ts'
import { unheardAll } from './how.ts'
import { hers, mayBook, triSidesOf } from './tri-offset.ts'
import { sayThree } from './tri-offset-ask.ts'
import { threeWords } from './tri-offset-say.ts'
import { whyNot } from '../base/ask-door.ts'
import { UNOPENED_HOURS } from '../client-drive/index.ts'
import { QUIET_DAYS, QUIET_TOGETHER, quietClients, quietSays, unopenedFiles } from './quiet.ts'

/** Clients nobody was in touch with. A few are named one by one; more than that is one job, so that a morning with fifty of them does not say that fifty things wait. */
function quietAsks(box: Box, lang: Lang, t: (en: string, vi: string) => string): Ask[] {
  const all = quietClients(box), came = (since: number) => since + QUIET_DAYS * 86_400_000
  if (all.length >= QUIET_TOGETHER) { const { title, line } = quietSays(all, lang); return [{ id: 'quiet all', at: Math.max(...all.map((one) => came(one.since))), title, line, href: to('customers', 'silent') }] }
  return all.map((one): Ask => ({
    id: `quiet ${one.id}`, at: came(one.since),
    title: t(`Quiet client: ${one.name}`, `Khách im lặng: ${one.name}`),
    line: t(`No post, file, message or call for ${Math.floor((Date.now() - one.since) / 86_400_000)} days`, `Đã ${Math.floor((Date.now() - one.since) / 86_400_000)} ngày không có bài đăng, tệp, tin nhắn hay cuộc gọi`),
    href: to('customers', one.id),
  }))
}

/** What was agreed with a customer that only an owner may give, and what is set off, which somebody else has to agree to. */
export function customersAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const me = box.one('person', box.me), owner = isOwner(me)
  const v = (n: number, currency: string) => minor(n, currency)
  const group = (id?: string) => groupsIn(box).find((one) => one.id === id)?.name
  return [
    ...unopenedFiles(box).map((one): Ask => ({
      // A client's own file left lying is somebody waiting for an answer: it stands with those, above what is merely late.
      id: `unopened ${one.id}`, need: 'answer', at: one.since,
      title: t(one.n === 1 ? `A file nobody has opened: ${one.name}` : `${one.n} files nobody has opened: ${one.name}`, `${one.n} tệp chưa ai mở: ${one.name}`),
      line: t(`Waiting more than ${UNOPENED_HOURS} hours`, `Đã chờ hơn ${UNOPENED_HOURS} giờ`),
      href: to('client-drive', one.id),
    })),
    ...quietAsks(box, lang, t),
    ...(owner ? box.all('accord').filter((one) => one.state === 'asks') : []).map((one): Ask => ({
      id: `accord ${one.id}`, worth: Infinity, at: one.at, by: one.by,
      title: t(`Agreement with ${one.who}`, `Thoả thuận với ${one.who}`),
      line: `${span(dayAt(one.from), dayAt(one.until))}`,
      facts: [
        ...(one.group ? [[t('Price group', 'Nhóm giá'), group(one.group) ?? '—'] as [string, string]] : []),
        ...(one.days === undefined ? [] : [[t('Days to pay', 'Số ngày trả tiền'), String(one.days)] as [string, string]]),
        ...(one.limit === undefined ? [] : [[t('May owe up to', 'Được nợ tối đa'), v(one.limit, one.currency)] as [string, string]]),
        ...(one.prices ? [[t('Prices of their own', 'Giá riêng'), String(Object.keys(one.prices).length)] as [string, string]] : []),
      ],
      href: to('customers', one.row, 'agreement'),
      yes: { label: t('Yes, send it', 'Duyệt và gửi'), run: () => { sendAccord(box, one.id) } },
      no: { label: t('No', 'Không'), run: () => { reopen(box, one.id) } },
    })),
    ...box.all('offset').filter((one) => (one.state === 'asks' || one.state === 'undo') && mayAnswer(box, box.me, one)).map((one): Ask => {
      const last = one.steps.at(-1)!, moved = one.state === 'asks' ? movedOn(box, one, dayKey(Date.now())) : undefined
      return {
        id: `offset ${one.id} ${one.state}`, worth: worthOf(box, [{ of: 'offset', was: null, now: one }]), at: last.at, by: last.by,
        title: one.state === 'asks' ? t(`Set off ${v(one.cents, one.currency)} with ${one.who}`, `Cấn trừ ${v(one.cents, one.currency)} với ${one.who}`) : t(`Take back what was set off with ${one.who}`, `Huỷ cấn trừ với ${one.who}`),
        line: moved ? offsetSays(moved, lang) : last.why ?? one.why,
        facts: [[t('They owe us', 'Họ nợ mình'), v(one.was.theirs, one.currency)], [t('We owe them', 'Mình nợ họ'), v(one.was.ours, one.currency)]],
        href: to('customers', one.row, 'setoff'),
        ...(moved ? {} : { yes: { label: t('Yes', 'Duyệt'), run: () => { answerOffset(box, one.id, true) } } }),
        refuse: (why) => { answerOffset(box, one.id, false, why) },
      }
    }),
    // One's debt to us against ours to another: only an owner or a deputy other than whoever asked says yes, and the server writes both sides.
    ...box.all('triOffset').filter((one) => one.state === 'asks' && !!me && !hers(box, one, me) && mayBook(box, one, me)).map((one): Ask => {
      const now = triSidesOf(box, one.customerRow, one.supplierRow, one.currency), moved = one.cents > Math.min(now.customerOwes, now.supplierOwed), to_ = (cents: number) => `${v(cents, one.currency)} → ${v(cents - one.cents, one.currency)}`
      const say = async (approved: boolean, why?: string) => { const said = await sayThree(box, { action: 'decide', id: one.id, approved, ...(why ? { why } : {}) }); if (!said.ok) throw new Error(whyNot(said, threeWords(lang))) }
      return {
        id: `three ${one.id}`, need: 'money', worth: worthOf(box, [{ of: 'triOffset', was: null, now: one }]), at: one.at, by: one.by,
        title: `${t('Set off between three', 'Cấn trừ ba bên')}: ${one.customerName}, ${one.supplierName}`,
        line: moved ? threeWords(lang).moved : one.why,
        facts: [[t(`${one.customerName} owes us`, `${one.customerName} nợ mình`), moved ? v(now.customerOwes, one.currency) : to_(now.customerOwes)], [t(`We owe ${one.supplierName}`, `Mình nợ ${one.supplierName}`), moved ? v(now.supplierOwed, one.currency) : to_(now.supplierOwed)], [t('Why', 'Lý do'), one.why], ...(one.bridge ? [[t('Paper they signed', 'Giấy hai bên đã ký'), one.bridge] as [string, string]] : [])],
        href: to('customers', one.customerRow, 'three'),
        ...(moved ? {} : { yes: { label: t('Yes, set it off', 'Duyệt cấn trừ'), run: () => say(true) } }), refuse: (why) => say(false, why),
      }
    }),
    // Every bad "How was it?" answer (from an order or a closed case) becomes something to do today until followed up.
    ...unheardAll(box).map((one): Ask => {
      const rating = howWords(lang === 'vi')[(one.asked.score ?? 1) - 1] ?? ''
      return {
        id: `unhappy ${one.kind} ${one.id}`, need: 'answer', at: one.asked.got!, by: one.whose ?? one.by,
        title: t(`Follow up with ${one.who}`, `Liên hệ lại với ${one.who}`),
        line: [rating, one.what, one.asked.words].filter(Boolean).join(' · '),
        href: one.row ? to('customers', one.row, 'came') : to('inbox', one.id),
      }
    }),
  ]
}
