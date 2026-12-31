// origin: a partner's reader, taken over as code and set on the box. The report an advert manager gives out, by day, as adverts with their days. Facebook and
// Instagram, Google and TikTok, in English or Vietnamese, in any money. A file that is not one of these, or not by day, is refused with what to do.
import { minorDigits } from '@siso-blocks/bos'
import { daysOf, figure, pointOf, usualOrder } from '../../bank/figures.ts'
import { reportKey } from './identity.ts'
import { applyChanges, planReport } from './history.ts'
import type { Box } from '../../base/box.ts'
import type { Advert, AdvertDay, Net } from '../../base/model.ts'

type From = 'facebook' | 'google' | 'named' | 'tiktok'
type Col = 'name' | 'spent' | 'money' | 'day' | 'from' | 'until' | 'shown' | 'pressed' | 'earned' | 'got'
const adTitle = ['ad name', 'tên quảng cáo'], campaignTitle = ['campaign name', 'tên chiến dịch']
const common = { day: ['day', 'ngày'], shown: ['impressions', 'lượt hiển thị'], pressed: ['clicks', 'lượt nhấp'] }
const currencyNames = ['currency', 'đơn vị tiền tệ'], costNames = ['cost', 'chi phí']
const HEADS: Record<From, Partial<Record<Col, string[]>>> = {
  google: { ...common, name: [...adTitle, 'ad', 'campaign', 'chiến dịch', 'ad group', 'nhóm quảng cáo'],
    shown: ['impr.', ...common.shown], earned: ['conv. value', 'conversion value', 'total conv. value', 'giá trị chuyển đổi'],
    got: ['conversions', 'lượt chuyển đổi'], money: ['currency code', 'mã đơn vị tiền tệ', ...currencyNames], spent: costNames },
  tiktok: { ...common, name: [...adTitle, ...campaignTitle, 'ad group name', 'adgroup name'],
    day: ['date', 'by day', 'day', 'time', 'ngày'], pressed: ['clicks (destination)', ...common.pressed],
    earned: ['total complete payment value', 'total purchase value', 'conversion value'], money: currencyNames,
    got: ['conversions', 'results', 'complete payment', 'lượt chuyển đổi', 'kết quả'], spent: ['cost', 'total cost', 'chi phí', 'tổng chi phí'] },
  named: { ...common, name: ['ad name', 'campaign name', 'campaign', 'name', 'tên quảng cáo', 'tên chiến dịch'],
    day: ['day', 'date', 'ngày'], earned: ['sales', 'revenue', 'conversion value', 'doanh thu'], got: ['results', 'conversions', 'kết quả'] },
  facebook: { ...common, name: [...adTitle, ...campaignTitle, 'ad set name', 'tên nhóm quảng cáo'],
    from: ['reporting starts', 'bắt đầu báo cáo'], until: ['reporting ends', 'kết thúc báo cáo'],
    earned: ['purchases conversion value', 'website purchases conversion value', 'giá trị chuyển đổi từ lượt mua'],
    got: ['results', 'kết quả', 'purchases', 'lượt mua'], pressed: ['link clicks', 'lượt click vào liên kết', 'clicks (all)', 'lượt click (tất cả)'] },
}
const plain = (cell = '') => cell.normalize('NFC').trim().split(/\s+/).join(' ').toLowerCase()
export interface Report { net: Net; currency: string; adverts: Pick<Advert, 'name' | 'days' | 'report' | 'ads'>[]; from: string; until: string; rows: number; /** The day stands first or the month: nothing in the file says which. */ unsure?: true }
export type Refused = { wrong: 'none' | 'by-day' | 'name' | 'empty' | 'overlap' | 'blocked' | 'open' | 'access' | 'sheets' | 'approval' } | { wrong: 'day' | 'amount' | 'mixed' | 'rounded' | 'currency' | 'identity'; row: number; said: string }
const signatures: [From, string[]][] = [
  ['google', ['currency code', 'mã đơn vị tiền tệ', 'customer id', 'impr.', 'item id', 'id mặt hàng']],
  ['tiktok', ['advertiser id', 'by day', 'clicks (destination)', ...HEADS.tiktok.name!]],
  ['google', ['ad id', 'id quảng cáo', 'campaign id', ...HEADS.google.name!]],
]
function known(heads: string[]): { from: From; spent: number; money?: string } | undefined {
  const columns = new Set(heads), has = (label: string) => columns.has(label)
  if (['network', 'platform', 'nền tảng'].some(has)) {
    const spent = heads.findIndex(label => [...costNames, 'spend', 'spent'].includes(label))
    if (spent !== -1) return { from: 'named', spent }
  }
  const amount = heads.findIndex(label => /^(amount spent|số tiền đã chi tiêu)/.test(label))
  if (amount !== -1) {
    const code = heads[amount]!.match(/(?<=\()[a-z]{3}(?=\))/)?.[0]
    return { spent: amount, from: 'facebook', ...(code && { money: code.toUpperCase() }) }
  }
  const spent = heads.findIndex(label => HEADS.tiktok.spent!.includes(label))
  if (spent === -1) return
  for (const [from, labels] of signatures) if (labels.some(has)) return { from, spent }
}
const TOTAL = /^(?:total|tổng|grand total|--)(?:\s|:|$)/iu, NOTHING = new Set(['', '-', '--', '—', 'n/a'])
const currencies = new Set(Intl.supportedValuesOf('currency'))
const identifiers = {
  item: ['item id', 'id mặt hàng'],
  campaign: ['campaign id', 'id chiến dịch'],
  ad: ['ad id', 'id quảng cáo', 'mã quảng cáo'],
  account: ['account', 'customer', 'advertiser'].map(noun => noun + ' id').concat('id tài khoản', 'id khách hàng', 'id tài khoản quảng cáo'),
  group: ['ad set', 'ad group', 'adgroup'].map(noun => noun + ' id').concat('id nhóm quảng cáo'),
}
type Id = keyof typeof identifiers
export function readReport(input: readonly (string | number)[][], { currency, today }: { currency: string; today: string }): Report | Refused {
  const rows = input.map(row => row.map(String))
  const headings = (row: string[]) => row.map(one => plain(one).replaceAll('_', ' '))
  const top = rows.slice(0, 15).findIndex(row => known(headings(row)))
  if (top < 0) return { wrong: 'none' }
  const heads = headings(rows[top]!), is = known(heads)!, names = HEADS[is.from]
  const index = (choices: string[]) => choices.map(word => heads.indexOf(word)).find(n => n >= 0) ?? -1
  const at = (col: Col) => index(names[col] ?? [])
  const idAt = (key: Id) => index(identifiers[key])
  const ids = heads.flatMap((head, i) => Object.values(identifiers).some(all => all.includes(head)) ? [i] : [])
  const title = index(['campaign name', 'campaign', 'tên chiến dịch', 'chiến dịch'])
  const name = at('name'), day = at('day'), from = at('from'), until = at('until'), product = idAt('item') >= 0
  if (name < 0 && !product && idAt('ad') < 0 && idAt('campaign') < 0) return { wrong: 'name' }
  if (day < 0 && (from < 0 || until < 0)) return { wrong: 'by-day' }
  const cell = (row: string[], n: number) => (row[n] ?? '').trim()
  const candidates = rows.map((row, n) => ({ row, n: n + 1 })).slice(top + 1).filter(({ row }) => {
    if (!row.some(one => one.trim()) || TOTAL.test(cell(row, 0)) || TOTAL.test(cell(row, name))) return false
    return true
  })
  // Check numeric precision on the original cells before comparing their rendered values.
  for (const { n, row } of candidates) {
    const rounded = ids.find(column => {
      const raw = input[n - 1]![column]
      if (typeof raw === 'number' && !Number.isSafeInteger(raw)) return true
      return /^[0-9]+(?:[,.][0-9]+)?[Ee][-+]?[0-9]+$/.test(cell(row, column))
    })
    if (rounded !== undefined) return { wrong: 'rounded', said: heads[rounded]!, row: n }
  }
  const seen = new Set<string>()
  const body = candidates.filter(({ row }) => {
    const key = JSON.stringify(row.map(one => one.trim()))
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  if (!body.length) return { wrong: 'empty' }
  if (day < 0 && body.some(({ row }) => cell(row, from) !== cell(row, until))) return { wrong: 'by-day' }
  let net: Net, platform: string | undefined
  if (is.from === 'named') {
    const at = index(['network', 'platform', 'nền tảng'])
    const networks = new Set(body.map(({ row }) => plain(cell(row, at)).replace(/^meta$/, 'facebook').replace(/^google ads$/, 'google')))
    const found = (['facebook', 'instagram', 'google', 'tiktok', 'youtube', 'x'] as const).find(key => networks.has(key))
    if (networks.size !== 1 || networks.has('')) return { wrong: 'none' }
    net = found ?? 'other'
    if (!found) {
      platform = cell(body[0]!.row, at).normalize('NFC').replace(/\s+/g, ' ')
      if (platform.length > 80 || NOTHING.has(platform)) return { wrong: 'none' }
    }
  } else net = is.from
  const moneyAt = index(['currency code', 'mã đơn vị tiền tệ', 'currency', 'đơn vị tiền tệ'])
  let paid = is.money
  for (const { row, n } of body) {
    const code = cell(row, moneyAt).toUpperCase()
    if (code && paid && code !== paid) return { wrong: 'mixed', row: n, said: [paid, code].join(', ') }
    paid ||= code
  }
  paid ||= currency
  if (!currencies.has(paid)) return { wrong: 'currency', row: body[0]!.n, said: paid }
  const digits = minorDigits(paid), earned = at('earned'), counts = [at('shown'), at('pressed'), at('got')] as const
  const dayAt = day < 0 ? from : day, { days, sure } = daysOf(body.map(({ row }) => cell(row, dayAt)), usualOrder(paid), today)
  // Which mark parts the cents is read off all amounts together: "1.250" alone could be either.
  const amounts = body.flatMap(({ row }) => [cell(row, is.spent), cell(row, earned)]).filter((one) => !NOTHING.has(one)), point = pointOf(amounts, digits) ?? (digits === 0 ? ',' : '.'), whole = pointOf(body.flatMap(({ row }) => counts.map((n) => cell(row, n))).filter((one) => !NOTHING.has(one)), 0) ?? point
  const money = (text: string) => (NOTHING.has(text) ? 0 : figure(text, point, digits)?.cents), count = (n: number, row: string[]) => { const text = cell(row, n); return NOTHING.has(text) ? 0 : Math.max(0, Math.round(figure(text, whole, 2)?.cents ?? 0) / 100) }
  const by = new Map<string, { advert: Report['adverts'][number]; days: Map<string, AdvertDay> }>()
  let first = '9999', last = ''
  for (const [n, { row, n: line }] of body.entries()) {
    const on = days[n]
    if (!on) return { wrong: 'day', row: line, said: cell(row, dayAt) }
    const spent = money(cell(row, is.spent)), came = earned < 0 ? undefined : money(cell(row, earned))
    if (spent === undefined || spent < 0) return { wrong: 'amount', row: line, said: cell(row, is.spent) }
    if (earned >= 0 && came === undefined) return { wrong: 'amount', row: line, said: cell(row, earned) }
    const id = (key: Id) => { const word = cell(row, idAt(key)); return NOTHING.has(word) ? undefined : word }
    const ad = id('ad'), group = id('group'), campaign = id('campaign'), account = id('account'), item = id('item')
    const called = cell(row, name) || ad || campaign || group
    if (!called || (product && (!item || (!group && !campaign))) || (!product && idAt('ad') >= 0 && !ad)) return { wrong: 'identity', row: line, said: '' }
    const details = { platform, account, campaign, group, ad, item, title: cell(row, title) || undefined }
    const report = platform || ids.length || (details.title && title !== name) ? details : undefined
    const label = item ? called + ' · ' + item : called
    const key = reportKey({ name: label, report })
    const found = by.get(key) ?? { advert: { name: label, days: [], ...(report ? { report } : {}), ...(ad ? { ads: [ad] } : {}) }, days: new Map<string, AdvertDay>() }
    by.set(key, found)
    const was = found.days.get(on) ?? { day: on, spent: 0, shown: 0, pressed: 0, got: 0 }
    const next = { day: on, spent: was.spent + spent, shown: was.shown + count(counts[0], row), pressed: was.pressed + count(counts[1], row), got: was.got + count(counts[2], row), ...(came === undefined ? {} : { earned: (was.earned ?? 0) + came }) }
    if (!Number.isSafeInteger(next.spent) || !Number.isSafeInteger(next.earned ?? 0)) return { wrong: 'amount', row: line, said: cell(row, is.spent) }
    found.days.set(on, next)
    if (on < first) first = on
    if (on > last) last = on
  }
  const adverts = [...by.values()].map(({ advert, days }) => ({ ...advert, days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)) }))
  return { net, currency: paid, adverts, from: first, until: last, rows: body.length, ...(sure ? {} : { unsure: true as const }) }
}
export interface Took { made: number; added: number; changed: number; duplicate?: true }
/** For local, already decoded reports. The file route keeps its own persistent history as well. */
export function takeReport(box: Box, report: Report): Took {
  const plan = planReport(box, box.me, report)
  if ('wrong' in plan) throw new Error(plan.wrong)
  applyChanges(box, plan.changes)
  return plan.took
}
