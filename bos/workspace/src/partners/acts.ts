// origin: siso build. Actions on the box for the partners module: applying, approving, links, codes, queries, payouts, levels, course progress, and terms.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type KitPiece, type Partner, type PartnerPayout, type PartnerTerms } from '../base/model.ts'
import { newCode } from '../came/route.ts'
import { samePhone } from '../base/phones.ts'
import { draftShare, send } from '../trade/accord.ts'
import { chatAt } from '../came/chat.ts'
import { newBill } from '../money/sums.ts'
import { checkSeen } from '../pay/seen.ts'
import { dayKey } from '../fields/values.ts'
import { isCourse, wrongIn } from '../ways/course.ts'
import { agreed, ledgerOf, stateAt, termsAt } from '../trade/sent.ts'
import { setBuyer } from '../trade/terms.ts'
import { makePartnerCode } from './links.ts'
import { levelOf, planPayRun } from './engine.ts'

const DAY_MS = 86_400_000
/** What is written down for them is written in the house's language. */
const say = (box: Box, en: string, vi: string) => (box.one('house', 'house')?.lang === 'vi' ? vi : en)

function pushNotice(partner: Partner, kind: 'joined' | 'level' | 'paid', text: string, now = Date.now()): Partner {
  return { ...partner, notices: [...(partner.notices ?? []), { id: newId(), kind, at: now, text }] }
}

/** Add a named link (`Route`) for a partner. Multiple links per partner are supported. */
export function addPartnerLink(box: Box, row: string, name: string, to?: string, now = Date.now()) {
  const dest = to ?? (chatAt(box, '') ? 'chat' : '/s/')
  return box.put('route', { id: newId(), code: newCode(), name: name.trim() || row, to: dest, for: 'person', partner: row, by: box.me, at: now })
}

/** Whose address it is already, if it is one of ours and of one alone. */
function rowOf(box: Box, contact: string): string | undefined {
  const mail = contact.includes('@') ? contact.toLowerCase() : undefined, hits = box.all('row').filter((one) => !one.bin && box.one('table', one.table)?.fields.some((field) => { const value = one.values[field.id]; return typeof value === 'string' && !!value.trim() && (mail ? field.type === 'email' && value.trim().toLowerCase() === mail : field.type === 'phone' && samePhone(value, contact)) }))
  return hits.length === 1 ? hits[0]!.id : undefined
}
/** Somebody asks to be a partner: their page among the customers, `asked`. Whoever has one already keeps it, and whoever is a partner stays what they are. */
export function applyPartner(box: Box, input: { name: string; contact: string; why?: string; note?: string }, now = Date.now()): string {
  const name = input.name.trim(), contact = input.contact.trim()
  const table = box.all('table').find((t) => t.fields.some((f) => f.type === 'phone' || f.type === 'email')) ?? box.all('table')[0]!
  const had = rowOf(box, contact), id = had ?? newId(), bps = termsAt(box, now)?.levels?.map((one) => one.bps).sort((a, z) => a - z)[0] ?? termsAt(box, now)?.bps ?? 500
  if (had && box.one('buyer', had)?.partner) return had
  box.together(() => {
    const values: Record<string, string> = { [table.fields[0]?.id ?? 'name']: name }
    const phoneF = table.fields.find((f) => f.type === 'phone')?.id
    const mailF = table.fields.find((f) => f.type === 'email')?.id
    if (contact.includes('@') && mailF) values[mailF] = contact
    else if (phoneF) values[phoneF] = contact
    if (!had) box.put('row', { id, table: table.id, order: box.all('row').length + 1, by: box.me, at: now, made: now, values })
    const isMail = contact.includes('@')
    setBuyer(box, id, {
      partner: {
        bps,
        state: 'asked',
        asked: { at: now, ...(input.why ? { why: input.why.trim() } : {}), ...(input.note ? { note: input.note.trim() } : {}), ...(isMail ? { email: contact } : { phone: contact }) },
      },
    })
  })
  return id
}

/** Approve an application: sets active, creates link, spoken code, agreement to sign (`accord`), and sends loud `'joined'` notice. */
export function approvePartner(box: Box, row: string, bps?: number, now = Date.now()): boolean {
  const buyer = box.one('buyer', row), cur = buyer?.partner; if (!cur) return false
  const rate = bps ?? cur.bps ?? termsAt(box, now)?.bps ?? 500
  const existingCodes = box.all('buyer').flatMap((b) => (b.partner?.code ? [b.partner.code] : []))
  const name = String(box.one('row', row)?.values[box.one('table', box.one('row', row)!.table)?.fields[0]?.id ?? 'name'] ?? row)
  const code = cur.code ?? makePartnerCode(name, existingCodes)
  const had = box.all('accord').some((a) => a.row === row && a.share !== undefined && a.state !== 'off'), joined = say(box, `Welcome. Your code is ${code}.`, `Chào mừng bạn. Mã của bạn là ${code}.`), terms = termsAt(box, now)
  box.together(() => {
    const route = box.all('route').find((r) => r.partner === row) ?? addPartnerLink(box, row, say(box, `${name}, own link`, `Đường dẫn của ${name}`), undefined, now)
    const next = pushNotice(
      { ...agreed(cur, rate, now), state: 'active', route: route.id, code, firstAt: cur.firstAt ?? now, stateBefore: [...(cur.stateBefore ?? []), { state: stateAt(cur, now) ?? 'asked', until: now }] },
      'joined',
      joined,
      now,
    )
    setBuyer(box, row, { partner: next, page: true })
  })
  // The agreement goes to them as any other does: written first, then sent, and the owner who sends it says yes to it by that.
  if (!had) send(box, draftShare(box, row, name, rate, [
    say(box, `Your code is ${code}.`, `Mã của bạn là ${code}.`),
    terms?.payDay ? say(box, `We pay you on day ${terms.payDay} of every month${terms.holdDays ? `, for what your customers paid ${terms.holdDays} days before or earlier` : ''}.`, `Chúng tôi trả vào ngày ${terms.payDay} hằng tháng${terms.holdDays ? `, cho các đơn khách đã trả đủ từ ${terms.holdDays} ngày trước` : ''}.`) : '',
    say(box, 'What comes back takes its share with it.', 'Hàng trả lại thì phần chia cũng trừ lại.'),
    say(box, 'Always say that you earn something by it.', 'Hãy luôn nói rõ rằng bạn có nhận phần chia.'),
  ].filter(Boolean).join('\n'), now).id, now)
  return true
}

export function refusePartner(box: Box, row: string, reason: string, now = Date.now()): boolean {
  const cur = box.one('buyer', row)?.partner; if (!cur || !reason.trim()) return false
  setBuyer(box, row, { partner: { ...cur, state: 'ended', until: now, refused: { by: box.me, at: now, reason: reason.trim() }, stateBefore: [...(cur.stateBefore ?? []), { state: stateAt(cur, now) ?? 'asked', until: now }] } })
  return true
}

export function setPartnerState(box: Box, row: string, nextState: NonNullable<Partner['state']>, now = Date.now()): boolean {
  const cur = box.one('buyer', row)?.partner; if (!cur) return false
  const prev = stateAt(cur, now) ?? 'active'
  if (prev === nextState) return false
  const { until: _u, ...rest } = cur
  setBuyer(box, row, { partner: { ...rest, state: nextState, ...(nextState === 'ended' ? { until: now } : {}), stateBefore: [...(cur.stateBefore ?? []), { state: prev, until: now }] } })
  return true
}

/** Move a partner to a level. Going up is immediate (+ loud `'level'` notice); going down requires 30 days' notice unless already served. */
export function setPartnerLevel(box: Box, row: string, levelId: string, now = Date.now()): 'up' | 'notice' | 'down' | 'none' {
  const cur = box.one('buyer', row)?.partner; if (!cur) return 'none'
  const terms = termsAt(box, now), target = terms?.levels?.find((l) => l.id === levelId); if (!target) return 'none'
  const current = levelOf(box, cur, now)
  if (current?.id === target.id) return 'none'
  const goingDown = !!current && target.bps < current.bps
  if (goingDown) {
    const noticeDays = terms?.levelNoticeDays ?? 30
    const pending = cur.levelDrop
    if (!pending || pending.to !== levelId || now < pending.after) {
      setBuyer(box, row, { partner: { ...cur, levelDrop: { to: levelId, at: now, after: now + noticeDays * DAY_MS } } })
      return 'notice'
    }
  }
  const { levelDrop: _d, ...rest } = cur
  const updated = agreed({ ...rest, level: target.id, levelBefore: [...(cur.levelBefore ?? []), ...(current ? [{ level: current.id, until: now }] : [])] }, target.bps, now)
  setBuyer(box, row, { partner: goingDown ? updated : pushNotice(updated, 'level', say(box, `You are ${target.name} now: ${target.bps / 100}% of what your customers buy.`, `Bạn đã lên bậc ${target.name}: ${target.bps / 100}% giá trị đơn hàng.`), now) })
  return goingDown ? 'down' : 'up'
}

/** Open a dispute ("This is not right") on a single commission line; answer due in 5 days. */
export function askQuery(box: Box, partner: string, order: string, why: string, now = Date.now()): string | undefined {
  if (!why.trim()) return
  const id = newId()
  box.put('query', { id, partner, order, why: why.trim(), state: 'open', due: dayKey(now + 5 * DAY_MS), by: box.me, at: now })
  return id
}

export function answerQuery(box: Box, id: string, words: string, resolve = true, now = Date.now()): boolean {
  const cur = box.one('query', id); if (!cur || !words.trim()) return false
  box.patch('query', id, { state: resolve ? 'resolved' : 'answered', answer: { words: words.trim(), by: box.me, at: now } })
  return true
}

/** Request a payout account change: waits for a person to confirm, never replaces live account silently. */
export function requestPayoutChange(box: Box, row: string, next: Omit<PartnerPayout, 'at' | 'pending'>, now = Date.now()): boolean {
  const cur = box.one('buyer', row)?.partner; if (!cur) return false
  const old = cur.payout
  setBuyer(box, row, { partner: { ...cur, payout: { ...(old ?? { how: next.how, at: now }), pending: { ...next, at: now, ...(old?.account ? { oldNotice: say(box, `Tell them at the account before, ending ${old.account.slice(-4)}`, `Báo cho chủ tài khoản cũ, số cuối ${old.account.slice(-4)}`) } : {}) } } } })
  return true
}

export function confirmPayoutChange(box: Box, row: string, now = Date.now()): boolean {
  const cur = box.one('buyer', row)?.partner, pend = cur?.payout?.pending; if (!cur || !pend) return false
  setBuyer(box, row, { partner: { ...cur, payout: { how: pend.how, ...(pend.holder ? { holder: pend.holder } : {}), ...(pend.bank ? { bank: pend.bank } : {}), ...(pend.account ? { account: pend.account } : {}), at: now } } })
  return true
}

export function saveTaxPaper(box: Box, row: string, taxId: string, file?: string, now = Date.now()): boolean {
  const cur = box.one('buyer', row)?.partner; if (!cur) return false
  setBuyer(box, row, { partner: { ...cur, tax: { ...(taxId.trim() ? { id: taxId.trim() } : {}), ...(file ? { file } : {}), at: now, verified: { by: box.me, at: now } } } })
  return true
}

/** In the list of the month, under a name they pick, or out of it. */
export function setOnBoard(box: Box, row: string, on: boolean, alias = ''): boolean {
  const cur = box.one('buyer', row)?.partner; if (!cur) return false
  setBuyer(box, row, { partner: { ...cur, board: { on, ...(alias.trim() ? { alias: alias.trim() } : {}) } } }); return true
}

export function setPartnerTerms(box: Box, next: PartnerTerms, now = Date.now()): void {
  const cur = box.one('house', 'house')?.partners
  const before = cur ? [...(cur.before ?? []), { ...Object.fromEntries(Object.entries(cur).filter(([k]) => k !== 'before')) as Omit<PartnerTerms, 'before'>, until: now }] : undefined
  box.patch('house', 'house', { partners: { ...next, ...(before ? { before } : {}) } })
}

/** Create one `Bill.shares` payout bill per eligible partner in the pay-day run, storing the exact seen sum. */
export function runPayDay(box: Box, month: string, now = Date.now()): Bill[] {
  const plan = planPayRun(box, month, now), currency = box.one('house', 'house')!.currency, created: Bill[] = [], lead = `PAY-${month.replace('-', '')}-`, had = Math.max(0, ...box.all('bill').map((one) => (one.number.startsWith(lead) ? Number(one.number.slice(lead.length)) || 0 : 0)))
  box.together(() => {
    for (const line of plan.lines) {
      if (!line.eligible || line.due <= 0) continue
      const bill = newBill(box.all('bill'), 'out', currency, box.me, {
        who: line.name, row: line.partner, shares: true, state: 'draft', tax: '0',
        number: `${lead}${had + created.length + 1}`,
        lines: [{ id: newId(), words: say(box, `Partner share ${month}`, `Phần chia đối tác ${month}`), count: 1, price: line.due }],
        shareRun: { month, seen: line.due, at: now, by: box.me },
      })
      created.push(box.put('bill', bill))
    }
  })
  return created
}

export type PayRunApproval = { ok: true } | { ok: false; why: 'gone' | 'stale' | 'self' | 'tax' | 'much'; now?: number }
/** Owner approves a payout bill with the exact sum seen, returning the live sum if it changed so the screen can show it. */
export function approvePayRunBillDetail(box: Box, billId: string, seenSum: number, now = Date.now()): PayRunApproval {
  const bill = box.one('bill', billId); if (!bill || !bill.shares || !bill.row) return { ok: false, why: 'gone' }
  const me = box.one('person', box.me), partner = box.one('buyer', bill.row)?.partner
  if (!me || me.agent || (partner?.person && partner.person === box.me)) return { ok: false, why: 'self' }
  const ledger = ledgerOf(box, bill.row, now, bill.id)
  if (ledger.needTax && !ledger.hasTax) return { ok: false, why: 'tax' }
  const total = bill.lines.reduce((n, l) => n + Math.round(l.count * l.price), 0)
  const maxPayable = ledger.disputed > 0 || ledger.holding > 0 ? Math.max(0, ledger.due) : ledger.owes
  if (!checkSeen(seenSum, total).ok || !checkSeen(seenSum, maxPayable).ok || (bill.shareRun && !checkSeen(bill.shareRun.seen, seenSum).ok)) return { ok: false, why: 'stale', now: maxPayable }
  if (total > maxPayable) return { ok: false, why: 'much', now: maxPayable }
  box.quietly(() => {
    box.patch('bill', billId, { state: 'sent', yes: { by: box.me, at: now }, ...(bill.shareRun ? { shareRun: { ...bill.shareRun, yes: { by: box.me, at: now, seen: seenSum } } } : {}) })
    if (partner) setBuyer(box, bill.row!, { partner: pushNotice(partner, 'paid', say(box, `Your money is on its way (${bill.number}).`, `Tiền của bạn đang được chuyển (${bill.number}).`), now) })
  })
  return { ok: true }
}
/** Owner approves a payout bill with the exact sum seen. Refuses if the sum changed since it was seen or if colleague tries to approve own payout. */
export function approvePayRunBill(box: Box, billId: string, seenSum: number, now = Date.now()): 'ok' | 'gone' | 'stale' | 'self' | 'tax' | 'much' {
  const res = approvePayRunBillDetail(box, billId, seenSum, now)
  return res.ok ? 'ok' : res.why
}

export function addKitPiece(box: Box, input: Omit<KitPiece, 'id' | 'by' | 'at'>, now = Date.now()): KitPiece {
  return box.put('kit', { ...input, id: newId(), by: box.me, at: now })
}

/** Update an outside partner's progress in a course doc using `ways/course.ts` rules. */
export function updatePartnerCourse(box: Box, row: string, docId: string, patch: { readId?: string; picks?: Record<string, number> }, now = Date.now()): boolean {
  const cur = box.one('buyer', row)?.partner, doc = box.one('doc', docId)
  if (!cur || !isCourse(doc)) return false
  const prev = cur.course ?? { read: {}, picks: {} }
  const read = patch.readId ? { ...prev.read, [patch.readId]: now } : prev.read
  const picks = patch.picks ? { ...prev.picks, ...patch.picks } : prev.picks
  const allRead = doc.course.parts.every((id) => !!read[id])
  const allRight = !wrongIn(doc.course.asks, picks).length
  const done = allRead && allRight ? (prev.done ?? now) : prev.done
  setBuyer(box, row, { partner: { ...cur, course: { read, picks, ...(done ? { done } : {}) } } })
  return true
}
