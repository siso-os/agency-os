// origin: local:packages/ui/ours/print-paper/paper.ts & print-a4/words.ts (ported with country-neutral currency unit overrides).
// Paper @page presets for 58 mm / 80 mm thermal rolls and A4 sheets, plus spelled-out legal invoice totals in VI, TH and EN.

/** Standard shop paper sizes. Hosts may also supply display labels for any of these. */
export type PaperSize = '58mm' | '80mm' | 'A4'

const PAGE_RULES: Record<PaperSize, string> = {
  '58mm': '@page{size:58mm 297mm;margin:2mm}',
  '80mm': '@page{size:80mm 297mm;margin:3mm}',
  A4: '@page{size:A4;margin:14mm}',
}

/** The exact @page CSS rule for one paper preset. Pure: safe to test without a browser. */
export function pageCss(size: PaperSize): string {
  return PAGE_RULES[size]
}

const STYLE_ID = 'bos-shop-print-page'

/** Apply an @page rule (or custom rule for label rolls), mark the document for print CSS, open print(), and clean up. */
export function printWithCss(css: string, paperAttr: string): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  document.documentElement.dataset.bosPrint = paperAttr
  let st = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!st) {
    st = document.createElement('style')
    st.id = STYLE_ID
    document.head.appendChild(st)
  }
  st.textContent = css
  window.addEventListener('afterprint', clearPaper, { once: true })
  window.print()
}

export function printOn(size: PaperSize): void {
  printWithCss(pageCss(size), size)
}

export function clearPaper(): void {
  if (typeof document === 'undefined') return
  delete document.documentElement.dataset.bosPrint
  document.getElementById(STYLE_ID)?.remove()
}

// ---- Spelled-out legal totals (VI / TH / EN) -------------------------------------------------------------------------

const VI = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']

function viGroup(n: number, full: boolean): string {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10
  const out: string[] = []
  if (h > 0 || full) out.push(VI[h]!, 'trăm')
  if (t === 0) { if (u > 0 && (h > 0 || full)) out.push('linh') }
  else if (t === 1) out.push('mười')
  else out.push(VI[t]!, 'mươi')
  if (u > 0) out.push(u === 1 && t >= 2 ? 'mốt' : u === 4 && t >= 2 ? 'tư' : u === 5 && t >= 1 ? 'lăm' : VI[u]!)
  return out.join(' ')
}

/** A whole integer in Vietnamese words: 7500000 -> "bảy triệu năm trăm nghìn". */
export function viNumber(n: number): string {
  if (!Number.isSafeInteger(n)) throw new RangeError('viNumber: a safe integer')
  if (n === 0) return 'không'
  if (n < 0) return 'âm ' + viNumber(-n)
  const groups: number[] = []
  for (let x = n; x > 0; x = Math.floor(x / 1000)) groups.push(x % 1000)
  const scale = (i: number) => [['', 'nghìn', 'triệu'][i % 3], ...Array(Math.floor(i / 3)).fill('tỷ')].filter(Boolean).join(' ')
  const out: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]!
    if (g === 0) continue
    out.push(viGroup(g, i < groups.length - 1), scale(i))
  }
  return out.filter(Boolean).join(' ')
}

const TH = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const TH_POS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

function thChunk(n: number): string {
  const d = String(n).split('').reverse().map(Number)
  let s = ''
  for (let i = d.length - 1; i >= 0; i--) {
    const x = d[i]!
    if (x === 0) continue
    if (i === 1) s += (x === 1 ? '' : x === 2 ? 'ยี่' : TH[x]!) + 'สิบ'
    else if (i === 0) s += x === 1 && n > 1 ? 'เอ็ด' : TH[x]!
    else s += TH[x]! + TH_POS[i]!
  }
  return s
}

/** A whole integer in Thai words (ล้าน every six digits). */
export function thNumber(n: number): string {
  if (!Number.isSafeInteger(n)) throw new RangeError('thNumber: a safe integer')
  if (n === 0) return TH[0]!
  if (n < 0) return 'ลบ' + thNumber(-n)
  const chunks: number[] = []
  for (let x = n; x > 0; x = Math.floor(x / 1_000_000)) chunks.push(x % 1_000_000)
  return chunks.map((c, i) => (c ? thChunk(c) : '') + (i ? 'ล้าน'.repeat(i) : '')).reverse().join('').replace(/^$/, TH[0]!)
}

const EN_1 = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
]
const EN_10 = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const EN_SCALE = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion']

function enGroup(n: number): string {
  const h = Math.floor(n / 100), r = n % 100
  const out: string[] = []
  if (h) out.push(EN_1[h]!, 'hundred')
  if (r) out.push(r < 20 ? EN_1[r]! : EN_10[Math.floor(r / 10)]! + (r % 10 ? '-' + EN_1[r % 10]! : ''))
  return out.join(' ')
}

/** A whole integer in English words (short scale). */
export function enNumber(n: number): string {
  if (!Number.isSafeInteger(n)) throw new RangeError('enNumber: a safe integer')
  if (n === 0) return 'zero'
  if (n < 0) return 'minus ' + enNumber(-n)
  const out: string[] = []
  for (let i = 0, x = n; x > 0; i++, x = Math.floor(x / 1000)) {
    if (x % 1000) out.unshift(enGroup(x % 1000) + (EN_SCALE[i] ? ' ' + EN_SCALE[i] : ''))
  }
  return out.join(' ')
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export interface AmountInWordsOpts {
  lang?: 'vi' | 'en' | 'th'
  currency?: string
  /** Number of decimal digits for the currency (0 for VND/JPY, 2 for USD/THB/GBP). Defaults from currency code. */
  minorDigits?: number
  /** Custom major/minor unit words when the host uses a currency outside the built-in map. */
  units?: readonly [major: string, minor: string]
  /** Add "chẵn" (VI) / "only" (EN) when there are no minor units. */
  even?: boolean
}

const BUILTIN_UNITS: Record<'vi' | 'en' | 'th', Record<string, readonly [string, string]>> = {
  vi: { VND: ['đồng', ''], THB: ['bạt', 'xa tang'], USD: ['đô la Mỹ', 'xu'], GBP: ['bảng Anh', 'xu'], EUR: ['euro', 'xu'] },
  en: { VND: ['dong', ''], THB: ['baht', 'satang'], USD: ['dollars', 'cents'], GBP: ['pounds', 'pence'], EUR: ['euros', 'cents'] },
  th: { VND: ['ดอง', ''], THB: ['บาท', 'สตางค์'], USD: ['ดอลลาร์', 'เซนต์'], GBP: ['ปอนด์', 'เพนนี'], EUR: ['ยูโร', 'เซนต์'] },
}

/**
 * Spell out a major-unit amount in legal invoice words (VI, TH, EN).
 * Use `minorDigits: 0` for whole-unit currencies like VND/JPY; use `amountMinor / 10 ** digits` when passing minor units.
 */
export function amountInWords(amount: number, opts: AmountInWordsOpts = {}): string {
  const lang = opts.lang ?? 'vi'
  const cur = (opts.currency ?? 'VND').toUpperCase()
  const digits = opts.minorDigits ?? (cur === 'VND' || cur === 'JPY' || cur === 'KRW' ? 0 : 2)
  const factor = 10 ** digits
  const totalMinor = Math.round(Math.abs(amount) * factor)
  const minor = digits === 0 ? 0 : totalMinor % factor
  const major = digits === 0 ? totalMinor : Math.floor(totalMinor / factor)
  const neg = amount < 0
  const unit = opts.units ?? BUILTIN_UNITS[lang][cur] ?? [cur, '']

  if (lang === 'th') {
    return (neg ? 'ลบ' : '') + thNumber(major) + unit[0] + (minor ? thNumber(minor) + unit[1] : 'ถ้วน')
  }
  if (lang === 'en') {
    return cap((neg ? 'minus ' : '') + enNumber(major) + ' ' + unit[0] + (minor ? ` and ${enNumber(minor)} ${unit[1]}` : opts.even ? ' only' : ''))
  }
  return cap((neg ? 'âm ' : '') + viNumber(major) + ' ' + unit[0] + (minor ? ` ${viNumber(minor)} ${unit[1]}` : opts.even ? ' chẵn' : ''))
}
