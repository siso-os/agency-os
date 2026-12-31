// origin: siso build. A report as a CSV file, an Excel workbook or a picture. Figures of different currencies stand apart, never summed.
import { minorDigits, safeCsvCell } from '@siso-blocks/bos'
import type { Lang } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { bookOf, type Cell } from '../books/xlsx.ts'
import type { Answer, CurrencyAnswer, Unit } from './facts.ts'

const T = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

export interface TableExport {
  head: string[]
  rows: Cell[][]
}

const cleanNum = (value: number | null, unit: Unit): Cell => {
  if (value === null || !Number.isFinite(value)) return ''
  if (unit.is === 'money') {
    const digits = minorDigits(unit.currency ?? 'USD')
    return Number(value.toFixed(digits))
  }
  if (unit.is === 'percent') return Math.round(value * 100) / 100
  return Math.round(value * 1000) / 1000
}

/** Turn any report Answer into clean tabular rows (preserving separate currencies — never summed across currencies). */
export function reportTable(answer: Answer, lang: Lang = 'en'): TableExport {
  const { ask, unit, dots, lines, pivot, currencies } = answer
  const multiCur = currencies.length > 1
  const valHead = unit.is === 'money' && unit.currency ? `${T(lang, 'Value', 'Giá trị')} (${unit.currency})` : unit.is === 'percent' ? `${T(lang, 'Share', 'Tỷ trọng')} (%)` : T(lang, 'Value', 'Giá trị')

  if (pivot && (ask.then || lines.length > 1) && !multiCur) {
    const head = [T(lang, 'Row', 'Hàng'), ...pivot.cols.map((c) => c.label), T(lang, 'Total', 'Tổng')]
    const rows: Cell[][] = pivot.rows.map((r) => [
      r.label,
      ...pivot.cols.map((c) => cleanNum(pivot.cells[`${r.key}~${c.key}`]?.value ?? null, unit)),
      cleanNum(pivot.rowTotals[r.key] ?? null, unit),
    ])
    rows.push([
      T(lang, 'Total', 'Tổng'),
      ...pivot.cols.map((c) => cleanNum(pivot.colTotals[c.key] ?? null, unit)),
      cleanNum(pivot.grandTotal, unit),
    ])
    return { head, rows }
  }

  if (multiCur) {
    const head = [T(lang, 'Item', 'Mục'), T(lang, 'Currency', 'Tiền tệ'), T(lang, 'Value', 'Giá trị'), T(lang, 'Formatted', 'Hiển thị')]
    const rows: Cell[][] = []
    for (const cur of currencies) {
      if (cur.dots.length) {
        for (const d of cur.dots) {
          rows.push([answer.step ? d.key : d.label, cur.currency, cleanNum(d.value, cur.unit), d.value === null ? '' : cur.unit.say(d.value)])
        }
        rows.push([`${T(lang, 'Total', 'Tổng')} (${cur.currency})`, cur.currency, cleanNum(cur.all, cur.unit), cur.all === null ? '' : cur.unit.say(cur.all)])
      } else {
        rows.push([T(lang, 'Total', 'Tổng'), cur.currency, cleanNum(cur.all, cur.unit), cur.all === null ? '' : cur.unit.say(cur.all)])
      }
    }
    return { head, rows }
  }

  if (answer.step && lines.length > 1) {
    const head = [T(lang, 'Period', 'Kỳ'), ...lines.map((l) => l.label), T(lang, 'Total', 'Tổng')]
    const rows: Cell[][] = dots.map((d, n) => [
      d.key,
      ...lines.map((l) => cleanNum(l.dots[n]?.value ?? null, unit)),
      cleanNum(d.value, unit),
    ])
    return { head, rows }
  }

  if (dots.length) {
    const head = [answer.step ? T(lang, 'Period', 'Kỳ') : T(lang, 'Group', 'Nhóm'), valHead, T(lang, 'Count', 'Số mục')]
    const rows: Cell[][] = dots.map((d) => [answer.step ? d.key : d.label, cleanNum(d.value, unit), d.facts.length])
    rows.push([T(lang, 'Total', 'Tổng'), cleanNum(answer.all, unit), answer.facts.length])
    return { head, rows }
  }

  return {
    head: [T(lang, 'Metric', 'Chỉ số'), valHead, T(lang, 'Count', 'Số mục')],
    rows: [[T(lang, 'Result', 'Kết quả'), cleanNum(answer.all, unit), answer.facts.length]],
  }
}

const csvOf = ({ head, rows }: TableExport) => [head, ...rows].map((one) => `${one.map(safeCsvCell).join(',')}\r\n`).join('')

/** The words of one report. A file for an office wants `asFile` round it. */
export const reportCsv = (answer: Answer, lang: Lang = 'en'): string => csvOf(reportTable(answer, lang))
/** Without this mark an office reads the letters of other languages as rubble. */
export const asFile = (csv: string) => `\ufeff${csv}`

/** Several reports in one file, each under its name. */
export const multiReportCsv = (items: readonly { title: string; answer: Answer }[], lang: Lang = 'en'): string => items.map(({ title, answer }) => `${safeCsvCell(title)}\r\n${csvOf(reportTable(answer, lang))}`).join('\r\n')

/** A workbook with a sheet for each report, as wide as it is. */
export const reportXlsx = (items: readonly { title: string; answer: Answer }[], lang: Lang = 'en', at = Date.now()): Uint8Array<ArrayBuffer> => bookOf(items.map(({ title, answer }) => ({ name: title, ...reportTable(answer, lang) })), at)

const escXml = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!))

/** Clean self-contained vector SVG picture of any report Answer (works on server and browser, dark or light). */
export function reportSvg(answer: Answer, lang: Lang = 'en', title = 'Report', opts: { width?: number; height?: number; dark?: boolean } = {}): string {
  const w = opts.width ?? 760, h = opts.height ?? 420
  const bg = opts.dark ? '#14171c' : '#ffffff', fg = opts.dark ? '#eef1f5' : '#15181d', muted = opts.dark ? '#9aa3b2' : '#5e6673', line = opts.dark ? '#2b313c' : '#e4e7ec', accent = opts.dark ? '#5b9eff' : '#1f6feb'
  const sayMain = answer.currencies.length > 1
    ? answer.currencies.map((c: CurrencyAnswer) => `${c.currency}: ${c.all === null ? '–' : c.unit.say(c.all)}`).join('   ')
    : answer.all === null ? '–' : answer.unit.say(answer.all)

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<rect width="${w}" height="${h}" rx="12" fill="${bg}" stroke="${line}"/>`,
    `<text x="28" y="40" font-family="system-ui,-apple-system,sans-serif" font-size="16" font-weight="600" fill="${fg}">${escXml(title)}</text>`,
    `<text x="28" y="72" font-family="system-ui,-apple-system,sans-serif" font-size="26" font-weight="700" fill="${fg}">${escXml(sayMain)}</text>`,
  ]

  if (answer.pivot && answer.ask.then && answer.currencies.length <= 1) {
    const cols = answer.pivot.cols.slice(0, 6), rows = answer.pivot.rows.slice(0, 8)
    const x0 = 28, y0 = 104, colW = Math.floor((w - 56) / (cols.length + 2)), rowH = 30
    parts.push(`<rect x="${x0}" y="${y0}" width="${w - 56}" height="${rowH}" fill="${line}" rx="4"/>`)
    cols.forEach((c, ci) => {
      parts.push(`<text x="${x0 + (ci + 1) * colW + colW - 8}" y="${y0 + 20}" text-anchor="end" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${fg}">${escXml(c.label.slice(0, 14))}</text>`)
    })
    parts.push(`<text x="${x0 + (cols.length + 1) * colW + colW - 8}" y="${y0 + 20}" text-anchor="end" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${fg}">${escXml(T(lang, 'Total', 'Tổng'))}</text>`)
    rows.forEach((r, ri) => {
      const y = y0 + (ri + 1) * rowH
      parts.push(`<line x1="${x0}" y1="${y + rowH}" x2="${w - 28}" y2="${y + rowH}" stroke="${line}"/>`)
      parts.push(`<text x="${x0 + 8}" y="${y + 20}" font-family="system-ui,sans-serif" font-size="12" fill="${fg}">${escXml(r.label.slice(0, 18))}</text>`)
      cols.forEach((c, ci) => {
        const v = answer.pivot!.cells[`${r.key}~${c.key}`]?.value ?? null
        parts.push(`<text x="${x0 + (ci + 1) * colW + colW - 8}" y="${y + 20}" text-anchor="end" font-family="system-ui,sans-serif" font-size="12" fill="${muted}">${escXml(v === null ? '–' : answer.unit.short(v))}</text>`)
      })
      const tot = answer.pivot!.rowTotals[r.key] ?? null
      parts.push(`<text x="${x0 + (cols.length + 1) * colW + colW - 8}" y="${y + 20}" text-anchor="end" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${fg}">${escXml(tot === null ? '–' : answer.unit.short(tot))}</text>`)
    })
  } else if (answer.dots.length) {
    // Of days the last ones, of a split the largest. What is under nothing hangs under the line.
    const shown = answer.step ? answer.dots.slice(-16) : answer.dots.slice(0, 16), values = shown.map((d) => d.value ?? 0)
    const top = Math.max(0, ...values), low = Math.min(0, ...values), whole = top - low || 1
    const x0 = 36, y0 = 104, cw = w - 72, ch = h - 160
    const zero = y0 + (top / whole) * ch
    parts.push(`<line x1="${x0}" y1="${zero.toFixed(1)}" x2="${x0 + cw}" y2="${zero.toFixed(1)}" stroke="${line}"/>`)
    const barW = Math.max(8, Math.floor(cw / shown.length) - 6)
    shown.forEach((d, i) => {
      const v = d.value ?? 0, bh = Math.max(2, Math.round((Math.abs(v) / whole) * ch))
      const x = x0 + i * (cw / shown.length) + 3, y = v < 0 ? zero : zero - bh
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${bh}" rx="3" fill="${accent}" opacity="0.88"/>`)
      if (shown.length <= 10 || i === 0 || i === shown.length - 1 || i % Math.ceil(shown.length / 6) === 0) {
        const lbl = d.label.slice(0, 12)
        parts.push(`<text x="${(x + barW / 2).toFixed(1)}" y="${y0 + ch + 18}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" fill="${muted}">${escXml(lbl)}</text>`)
      }
    })
  } else {
    parts.push(`<text x="28" y="120" font-family="system-ui,sans-serif" font-size="13" fill="${muted}">${escXml(`${answer.facts.length} ${T(lang, 'records', 'bản ghi')}`)}</text>`)
  }
  parts.push('</svg>')
  return parts.join('\n')
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64')
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

export function safeFileName(name: string, ext: string): string {
  const clean = fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'report'
  return `${clean}.${ext}`
}

export function downloadBytes(data: Uint8Array | string, fileName: string, mime: string) {
  const blob = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type: mime })
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Render an SVG picture to PNG in the browser and download it. */
export async function downloadReportPng(answer: Answer, lang: Lang, title: string, dark = false): Promise<void> {
  const w = 1140, h = 630
  const svg = reportSvg(answer, lang, title, { width: 760, height: 420, dark })
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, w, h)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (png) downloadBytes(new Uint8Array(await png.arrayBuffer()), safeFileName(title, 'png'), 'image/png')
    else downloadBytes(svg, safeFileName(title, 'svg'), 'image/svg+xml;charset=utf-8')
  } finally {
    URL.revokeObjectURL(url)
  }
}

