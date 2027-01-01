// origin: siso build. The receipts of the made-up shop, where its suppliers are paid, and two things that were taken back: what the money pages show with something in them.
import type { Bill, Held, Kept, Lang, PaperAt, Payee } from '../../base/model.ts'
import { FEES } from '../../bank/heaps.ts'
import { coins, shown } from './goods.ts'
import { address, bytes, drawn, plain } from './keep.ts'
import { say } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000
export function provedOf(held: Held, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'house' | 'bill' | 'file' | 'payee'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), month = `${dayOf(now).slice(0, 7)}-01`, file: Kept[] = [], bills = held.bill ?? [], today = dayOf(now), at = (days: number, hour: number) => Math.min(now, midnight(now, days) + hour * HOUR)
  const slip = (one: Bill): string => { const lines = [one.who, `${t('Day', 'Ngày')} ${one.paid}`, '', ...one.lines.slice(0, 3).map((line) => `${line.words.slice(0, 26)}  ${shown(line.price * line.count, currency)}`), '', `${t('Total', 'Tổng cộng')}  ${shown(one.lines.reduce((n, line) => n + line.price * line.count, 0), currency)}`]; return drawn(300, 400, lines.map((line, n) => `<text x="24" y="${56 + n * 34}" font-size="${n ? 15 : 20}" font-weight="${n ? 400 : 700}" fill="#333">${plain(line)}</text>`).join('')) }
  // This month's costs have their receipt, but for the last three: somebody still has those in a pocket.
  const spent = bills.filter((one) => one.way === 'out' && one.paid && one.paid >= month && !Object.values(FEES).includes(one.heap as never)).sort((a, z) => (a.paid! < z.paid! ? 1 : -1)), papers = new Map<string, PaperAt[]>()
  for (const [n, one] of spent.entries()) {
    if (n < 3 && spent.length > 3) continue
    const id = `pf-${one.id}`, text = slip(one), put = Math.min(now, new Date(`${one.paid}T17:20`).getTime())
    file.push({ id, name: `${one.who || one.heap}, ${one.paid}.svg`, folder: null, type: 'image/svg+xml', size: bytes(text), by: 'owen', at: put, url: address('image/svg+xml', text), of: `bill/${one.id}` })
    papers.set(one.id, [{ id, how: 'photo', by: 'owen', at: put }])
  }
  const waits = bills.filter((one) => one.way === 'out' && one.state === 'sent' && one.row), runRows = new Set(waits.filter((one) => !one.yes && one.run).map((one) => one.row)), first = waits.findLast((one) => !one.yes && !runRows.has(one.row)) ?? waits.findLast((one) => !one.yes) ?? waits.at(-1), rows = [...new Set(bills.flatMap((one) => (one.way === 'out' && one.row ? [one.row] : [])))]
  const payee: Payee[] = rows.map((id, n) => {
    const holder = bills.find((one) => one.row === id)!.who, was = { id: `${id}-1`, holder, number: `GB29TEST6016133192${6800 + n}`, bank: t('Harbour Bank', 'Ngân hàng Bến Cảng'), by: 'owen', at: at(-200 + n, 11) }
    // One of them wrote last week that they have another bank now: the last one that waits for a yes, so that a payment is held up whatever the hour.
    return { id, of: 'row', by: 'owen', at: was.at, accounts: id === first?.row ? [was, { ...was, id: `${id}-2`, number: 'GB94TEST10201530093459', bank: t('Northern Union', 'Ngân hàng Phương Bắc'), at: at(-2, 14.6), why: t('It stood on their last invoice', 'Ghi trên hoá đơn mới nhất của họ') }] : [was] }
  })
  // Stamps, written down twice; and a bill that was called paid a day too early.
  const back = dayOf(midnight(now, -2)), slot = (id: string, part: Partial<Bill>): Bill => ({ id, way: 'out', number: '', who: '', heap: t('Postage', 'Bưu phí'), cash: true, lines: [{ id: 'l1', words: t('Stamps', 'Tem thư'), count: 1, price: coins(12.5, currency) }], tax: '0', currency, sent: back, due: back, state: 'paid', paid: back, by: 'suki', at: at(-2, 15.1), ...part })
  const pair = back >= month ? [slot('pf-twice', {}), slot('pf-back', { way: 'in', turns: 'pf-twice', reason: 'twice', note: t('Written twice', 'Ghi hai lần'), by: 'owen', at: at(-2, 17.3) })] : []
  const early = waits.find((one) => one.id !== first?.id && one.sent <= dayOf(midnight(now, -4)))
  return {
    file, payee,
    bill: [...bills.map((one) => (papers.has(one.id) ? { ...one, papers: papers.get(one.id)! } : one.id === early?.id && today >= month ? { ...one, undone: [{ id: 'pf-early', paid: dayOf(midnight(now, -3)), reason: 'other', why: t('The bank sent it back', 'Ngân hàng trả lại'), by: 'owen', at: at(-1, 10.4) }] } : one)), ...pair],
    house: (held.house ?? []).map((one) => ({ payto: { holder: one.name, number: '12-34-56 00912837', bank: t('Harbour Bank', 'Ngân hàng Bến Cảng') }, ...one })),
  }
}
