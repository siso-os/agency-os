// origin: siso build. Two money walls across bos/workspace/src:
//   1. money-input-wall: every money entry box uses MoneyInput (@siso-blocks/bos/ui) or MoneyBox (../base/money-box.tsx),
//      never a plain numeric <Input>/<input> without currency sign or digit grouping.
//   2. money-display-wall: money fields are drawn via Money / formatDong / minor / sum / exact, never bare numeric
//      properties in JSX or hand-rolled .toLocaleString() / Intl.NumberFormat().format().
// Plus live VND grouping verification on MoneyBox.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { groupMoneyLive } from '../workspace/src/base/money-box.tsx'
import { typedCents } from '../workspace/src/base/money-say.ts'

const WORKSPACE_SRC = fileURLToPath(new URL('../workspace/src', import.meta.url))

/** Tokens that identify a numeric input as a money box. */
const MONEY_TOKENS = new Set([
  'gia', 'tien', 'phi', 'coc', 'giam', 'chot', 'cost', 'price', 'amount', 'discount', 'fee', 'paid',
  'deposit', 'prepay', 'vnd', 'thu', 'budget', 'sach', 'nhan', 'cents', 'owed', 'owe', 'money',
  'cash', 'float', 'worth', 'salary', 'wage', 'rent', 'spend',
])
/** Tokens that mean a numeric input is a percent, count, duration, or code — not an amount of currency. */
const NOT_MONEY_TOKENS = new Set([
  'pct', 'percent', 'ck', 'rate', 'sl', 'qty', 'quantity', 'luong', 'ngay', 'day', 'days', 'thang',
  'month', 'phut', 'giay', 'diem', 'point', 'points', 'weight', 'nang', 'mst', 'barcode', 'code',
  'otp', 'serial', 'usd', 'ngoai', 'count', 'width', 'height', 'size', 'rows', 'cols', 'page',
  'step', 'min', 'max', 'seconds', 'minutes', 'hours', 'years', 'margin', 'markup', 'floor',
])

/** True non-money boxes whose label/var trips a money token: `relPath:substring` -> reason. */
const INPUT_ALLOW: Record<string, string> = {
  'trade/quote.tsx:t.depositPer': 'deposit percentage input validated by PERCENT regex, not a currency amount',
}

/** Existing plain numeric money inputs still awaiting MoneyBox / MoneyInput upgrade (ratchet: only shrinks). */
const INPUT_PENDING: Record<string, number> = {
  'after/returns-list.tsx': 1,
  'after/rules.tsx': 1,
  'agents/costs.tsx': 1,
  'buying/credits-view.tsx': 1,
  'buying/shipments-view.tsx': 1,
  'chat/chats.tsx': 1,
  'customers/tiers.tsx': 1,
  'deliver/make.tsx': 2,
  'evening/things.tsx': 2,
  'goods-stalls/others.tsx': 1,
  'goods/tools.tsx': 2,
  'money/paper.tsx': 1,
  'orders/take.tsx': 1,
  'outside/offers.tsx': 1,
  'partners/tabs.tsx': 1,
  'rota/pops.tsx': 1,
  'rota/team.tsx': 1,
  'settings/settings.tsx': 1,
  'stock/batches.tsx': 1,
  'stock/set.tsx': 1,
  'till/sell.tsx': 1,
  'till/setup.tsx': 1,
  'trade/firm.tsx': 1,
}

/** Property names that hold raw minor/major money numbers. */
const MONEY_FIELDS = new Set([
  'cents', 'price', 'cost', 'amount', 'owed', 'owes', 'total_cents', 'unit_cost', 'unit_price',
  'sell_price', 'buy_price', 'retail_price', 'cost_cents', 'price_cents', 'paid_cents',
  'gia', 'gia_ban', 'gia_von', 'gia_nhap', 'so_tien', 'thanh_tien', 'tong_tien', 'con_no', 'cong_no',
])

/** Translation dictionary / label object names excluded from bare money display matching (`t.price`, `w.amount`, etc.). */
const LABEL_ROOTS = new Set([
  't', 'w', 'b', 'c', 'g', 's', 'm', 'f', 'k', 'p', 'l', 'r', 'x', 'i', 'd', 'e', 'h', 'n', 'o', 'q', 'u', 'v', 'y', 'z',
  'words', 'said', 'say', 'copy', 'label', 'labels', 'text', 'msg', 'tr', 'th', 'tm', 'tt', 'credit', 'proof', 'pay',
])

/** Canonical money formatting/input implementation files exempt from the display/input walls. */
const CANONICAL_MONEY_FILES = new Set([
  'base/money-box.tsx',
  'base/money-say.ts',
  'money/sums.ts',
  'fields/values.ts',
])

/** Verified pre-formatted strings whose property name happens to be in MONEY_FIELDS: `relPath:substring` -> reason. */
const DISPLAY_ALLOW: Record<string, string> = {
  'story/story.tsx:{one.amount}': 'Happening.amount is already formatted as a currency string by minor() in story/film.ts',
}

function* walk(dir: string, exts: readonly string[]): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'test' || name === 'tests' || name === 'unit-notes') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) yield* walk(full, exts)
    else if (exts.some((ext) => name.endsWith(ext))) yield full
  }
}

function labelBefore(src: string, at: number): string {
  const before = src.slice(Math.max(0, at - 160), at)
  const cut = Math.max(before.lastIndexOf('/>'), before.lastIndexOf('</'))
  return cut >= 0 ? before.slice(cut + 2) : before
}

function inputTags(src: string): { tag: string; line: number }[] {
  const found: { tag: string; line: number }[] = []
  const open = /<(Input|input)\b/g
  for (let m = open.exec(src); m; m = open.exec(src)) {
    let i = m.index + m[0].length, depth = 0
    let quote: string | null = null
    for (; i < src.length; i += 1) {
      const ch = src.charAt(i)
      if (quote) { if (ch === quote && src.charAt(i - 1) !== '\\') quote = null; continue }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
      if (ch === '{') depth += 1
      else if (ch === '}') depth -= 1
      else if (ch === '>' && depth === 0 && src.charAt(i - 1) !== '=') break
    }
    found.push({ tag: labelBefore(src, m.index) + src.slice(m.index, i + 1), line: src.slice(0, m.index).split('\n').length })
  }
  return found
}

const plainNumeric = (tag: string) => /inputMode=["{]\s*["']?(numeric|decimal)|type=["{]\s*["']?number/.test(tag)

export function moneyInputTokens(tag: string): Set<string> {
  const plain = tag.replace(/da_?tra/gi, 'paid').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd')
  return new Set(plain.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean))
}

export function isPlainMoneyInput(tag: string): boolean {
  if (!plainNumeric(tag)) return false
  const toks = moneyInputTokens(tag)
  return [...toks].some((w) => MONEY_TOKENS.has(w)) && ![...toks].some((w) => NOT_MONEY_TOKENS.has(w))
}

const PATH_RE = String.raw`[A-Za-z_]\w*(?:\??\.[A-Za-z_]\w*)+`
const rootName = (expr: string) => expr.replace(/\?/g, '').split('.')[0] ?? ''
const lastName = (expr: string) => (expr.replace(/\?/g, '').split('.').pop() ?? '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
const isMoneyExpr = (expr: string) => !LABEL_ROOTS.has(rootName(expr)) && MONEY_FIELDS.has(lastName(expr))

export interface DisplayHit { rule: 'text' | 'locale'; line: number; code: string }

export function badMoneyDisplays(src: string): DisplayHit[] {
  const hits: DisplayHit[] = []
  src.split('\n').forEach((line, idx) => {
    if (/^\s*(import|export\s*\{|export type|type |interface |\/\/|\*|\/\*)/.test(line)) return
    const at = idx + 1
    for (const m of line.matchAll(new RegExp(String.raw`(?<![=\w$])\{\s*(${PATH_RE})\s*\}(?=\s*(?:<|\{|$))`, 'g'))) {
      if (isMoneyExpr(m[1] ?? '') && /[>}]\s*$|<\/?[A-Za-z]/.test(line)) hits.push({ rule: 'text', line: at, code: line.trim().slice(0, 160) })
    }
    for (const m of line.matchAll(new RegExp(String.raw`(${PATH_RE})\.toLocaleString\(`, 'g'))) {
      if (isMoneyExpr(m[1] ?? '')) hits.push({ rule: 'locale', line: at, code: line.trim().slice(0, 160) })
    }
    for (const m of line.matchAll(new RegExp(String.raw`Intl\.NumberFormat\([^)]*\)\.format\(\s*(${PATH_RE})`, 'g'))) {
      if (isMoneyExpr(m[1] ?? '')) hits.push({ rule: 'locale', line: at, code: line.trim().slice(0, 160) })
    }
  })
  return hits
}

afterEach(() => { setLocale('en') })

describe('money-input-wall: money entry uses MoneyInput or MoneyBox', () => {
  const offenders = new Map<string, { line: number; tag: string }[]>()
  const allowUsed = new Set<string>()
  for (const file of walk(WORKSPACE_SRC, ['.tsx'])) {
    const rel = relative(WORKSPACE_SRC, file).split(sep).join('/')
    if (CANONICAL_MONEY_FILES.has(rel)) continue
    const src = readFileSync(file, 'utf8')
    if (!/<(Input|input)\b/.test(src)) continue
    for (const { tag, line } of inputTags(src)) {
      if (!isPlainMoneyInput(tag)) continue
      const allowKey = Object.keys(INPUT_ALLOW).find((k) => k.startsWith(`${rel}:`) && tag.includes(k.slice(rel.length + 1)))
      if (allowKey) { allowUsed.add(allowKey); continue }
      offenders.set(rel, [...(offenders.get(rel) ?? []), { line, tag: tag.replace(/\s+/g, ' ').slice(0, 140) }])
    }
  }

  it('no workspace screen introduces a new plain numeric money input', () => {
    const grown = [...offenders]
      .filter(([f, list]) => list.length > (INPUT_PENDING[f] ?? 0))
      .map(([f, list]) => `${f}: ${list.length} plain money box(es), allowed ${INPUT_PENDING[f] ?? 0}\n${list.map((x) => `  :${x.line} ${x.tag}`).join('\n')}`)
    expect(grown, 'use <MoneyInput> from @siso-blocks/bos/ui or <MoneyBox> from ../base/money-box.tsx').toEqual([])
  })

  it('INPUT_PENDING and INPUT_ALLOW stay tight with no stale entries', () => {
    const stalePending = Object.entries(INPUT_PENDING)
      .filter(([f, n]) => (offenders.get(f)?.length ?? 0) < n)
      .map(([f, n]) => `${f}: listed ${n}, found ${offenders.get(f)?.length ?? 0}`)
    expect(stalePending).toEqual([])
    expect(Object.keys(INPUT_ALLOW).filter((k) => !allowUsed.has(k))).toEqual([])
  })

  it('catches planted plain numeric money inputs and ignores counts/percents/MoneyBox', () => {
    expect(isPlainMoneyInput('<Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />')).toBe(true)
    expect(isPlainMoneyInput('<Field label={t.amount}><Input inputMode="decimal" value={typed} /></Field>')).toBe(true)
    expect(isPlainMoneyInput('<Input inputMode="numeric" value={qty} />')).toBe(false)
    expect(isPlainMoneyInput('<Input type="number" value={defaultPct} />')).toBe(false)
    expect(isPlainMoneyInput('<MoneyBox label="Price" value={price} currency="VND" />')).toBe(false)
  })
})

describe('money-display-wall: money fields are formatted through Money / minor / sum', () => {
  const hits: string[] = []
  const allowUsed = new Set<string>()
  for (const file of walk(WORKSPACE_SRC, ['.ts', '.tsx'])) {
    const rel = relative(WORKSPACE_SRC, file).split(sep).join('/')
    if (CANONICAL_MONEY_FILES.has(rel) || rel.endsWith('.d.ts')) continue
    const src = readFileSync(file, 'utf8')
    for (const h of badMoneyDisplays(src)) {
      const allowKey = Object.keys(DISPLAY_ALLOW).find((k) => k.startsWith(`${rel}:`) && h.code.includes(k.slice(rel.length + 1)))
      if (allowKey) { allowUsed.add(allowKey); continue }
      hits.push(`${rel}:${h.line} [${h.rule}] ${h.code}`)
    }
  }

  it('no workspace screen renders a bare money field or hand-rolled locale grouping', () => {
    expect(hits, 'format with <Money value={n} />, formatDong(n), minor(...), sum(...), or exact(...)').toEqual([])
  })

  it('every DISPLAY_ALLOW entry still matches', () => {
    expect(Object.keys(DISPLAY_ALLOW).filter((k) => !allowUsed.has(k))).toEqual([])
  })

  it('catches planted bare money displays and hand-rolled toLocaleString while allowing labels & formatters', () => {
    expect(badMoneyDisplays('<span>{order.price}</span>').map((h) => h.rule)).toEqual(['text'])
    expect(badMoneyDisplays('<span>{row.so_tien}</span>').map((h) => h.rule)).toEqual(['text'])
    expect(badMoneyDisplays('const x = order.cents.toLocaleString("vi-VN")').map((h) => h.rule)).toEqual(['locale'])
    expect(badMoneyDisplays('const x = new Intl.NumberFormat("vi-VN").format(item.cost)').map((h) => h.rule)).toEqual(['locale'])
    expect(badMoneyDisplays('<span>{t.price}</span>')).toEqual([])
    expect(badMoneyDisplays('<span>{minor(order.cents, currency)}</span>')).toEqual([])
    expect(badMoneyDisplays('<span><Money value={order.cents} /></span>')).toEqual([])
  })
})

describe('MoneyBox live grouping for whole-unit currencies', () => {
  it('groups VND digits live as staff type and round-trips through typedCents', () => {
    setLocale('vi')
    expect(groupMoneyLive('300000000', 'VND')).toBe('300.000.000')
    expect(groupMoneyLive('1.250.000 ₫', 'VND')).toBe('1.250.000')
    expect(groupMoneyLive('', 'VND')).toBe('')
    expect(typedCents('300.000.000', 'VND')).toBe(300_000_000)
    expect(typedCents('1.250.000', 'VND')).toBe(1_250_000)
  })

  it('preserves raw decimal entry while typing for 2-decimal currencies', () => {
    setLocale('en')
    expect(groupMoneyLive('1250.5', 'USD')).toBe('1250.5')
    expect(typedCents('1,250.50', 'USD')).toBe(125_050)
  })
})
