// Pure Uint8Array ESC/POS thermal receipt printer driver supporting 58mm (32 cols) and 80mm (48 cols)
// paper widths, Vietnamese UTF-8 / TCVN3 / CP1258 / ASCII-folded modes, native GS ( k QR codes,
// full/partial paper cut, guarded RJ-11 cash drawer kicks, and idempotent print-job keys.

import {
  DEFAULT_CODEPAGE_TABLES,
  PAPER_COLUMNS,
  PosHardwareError,
  assertCurrency,
  assertIdentifier,
  assertNonNegativeBigInt,
  displayColumnLength,
  encodeUtf8,
  foldVietnameseToAscii,
  formatMinorMoney,
  type CutMode,
  type DrawerPin,
  type PaperWidth,
  type QrErrorCorrectionLevel,
  type ReceiptCurrency,
  type ReceiptEncoding,
} from './model.ts'

export const ESC = 0x1b
export const GS = 0x1d
export const LF = 0x0a

export type TextAlign = 'left' | 'center' | 'right'

const ALIGN_BYTE: Readonly<Record<TextAlign, number>> = {
  left: 0,
  center: 1,
  right: 2,
}

const QR_EC_BYTE: Readonly<Record<QrErrorCorrectionLevel, number>> = {
  L: 48,
  M: 49,
  Q: 50,
  H: 51,
}

/** Official TCVN 5712:1993 (TCVN3 / ABC) single-byte codepage mapping for Vietnamese thermal printers. */
const TCVN3_TABLE: Readonly<Record<string, number>> = {
  Ă: 0xa1, Â: 0xa2, Ê: 0xa3, Ô: 0xa4, Ơ: 0xa5, Ư: 0xa6, Đ: 0xa7,
  ă: 0xa8, â: 0xa9, ê: 0xaa, ô: 0xab, ơ: 0xac, ư: 0xad, đ: 0xae,
  à: 0xb5, ả: 0xb6, ã: 0xb7, á: 0xb8, ạ: 0xb9,
  ằ: 0xbb, ẳ: 0xbc, ẵ: 0xbd, ắ: 0xbe, ặ: 0xc6,
  ầ: 0xc7, ẩ: 0xc8, ẫ: 0xc9, ấ: 0xca, ậ: 0xcb,
  è: 0xcc, ẻ: 0xce, ẽ: 0xcf, é: 0xd0, ẹ: 0xd1,
  ề: 0xd2, ể: 0xd3, ễ: 0xd4, ế: 0xd5, ệ: 0xd6,
  ì: 0xd7, ỉ: 0xd8, ĩ: 0xdc, í: 0xdd, ị: 0xde,
  ò: 0xdf, ỏ: 0xe1, õ: 0xe2, ó: 0xe3, ọ: 0xe4,
  ồ: 0xe5, ổ: 0xe6, ỗ: 0xe7, ố: 0xe8, ộ: 0xe9,
  ờ: 0xea, ở: 0xeb, ỡ: 0xec, ớ: 0xed, ợ: 0xee,
  ù: 0xef, ủ: 0xf1, ũ: 0xf2, ú: 0xf3, ụ: 0xf4,
  ừ: 0xf5, ử: 0xf6, ữ: 0xf7, ứ: 0xf8, ự: 0xf9,
  ỳ: 0xfa, ỷ: 0xfb, ỹ: 0xfc, ý: 0xfd, ỵ: 0xfe,
}

/** Uppercase toned Vietnamese fallback to TCVN3 base uppercase letter (preserves casing on TCVN3 ROMs). */
const TCVN3_UPPER_BASE_FALLBACK: Readonly<Record<string, number>> = {
  À: 0x41, Ả: 0x41, Ã: 0x41, Á: 0x41, Ạ: 0x41,
  Ằ: 0xa1, Ẳ: 0xa1, Ẵ: 0xa1, Ắ: 0xa1, Ặ: 0xa1,
  Ầ: 0xa2, Ẩ: 0xa2, Ẫ: 0xa2, Ấ: 0xa2, Ậ: 0xa2,
  È: 0x45, Ẻ: 0x45, Ẽ: 0x45, É: 0x45, Ẹ: 0x45,
  Ề: 0xa3, Ể: 0xa3, Ễ: 0xa3, Ế: 0xa3, Ệ: 0xa3,
  Ì: 0x49, Ỉ: 0x49, Ĩ: 0x49, Í: 0x49, Ị: 0x49,
  Ò: 0x4f, Ỏ: 0x4f, Õ: 0x4f, Ó: 0x4f, Ọ: 0x4f,
  Ồ: 0xa4, Ổ: 0xa4, Ỗ: 0xa4, Ố: 0xa4, Ộ: 0xa4,
  Ờ: 0xa5, Ở: 0xa5, Ỡ: 0xa5, Ớ: 0xa5, Ợ: 0xa5,
  Ù: 0x55, Ủ: 0x55, Ũ: 0x55, Ú: 0x55, Ụ: 0x55,
  Ừ: 0xa6, Ử: 0xa6, Ữ: 0xa6, Ứ: 0xa6, Ự: 0xa6,
  Ỳ: 0x59, Ỷ: 0x59, Ỹ: 0x59, Ý: 0x59, Ỵ: 0x59,
}

/** Windows-1258 (CP1258) single-byte base characters and combining tone marks. */
const CP1258_BASE_BYTE: Readonly<Record<string, number>> = {
  Ă: 0xc3, Â: 0xc2, Đ: 0xd0, Ê: 0xca, Ô: 0xd4, Ơ: 0xd5, Ư: 0xdd,
  ă: 0xe3, â: 0xe2, đ: 0xf0, ê: 0xea, ô: 0xf4, ơ: 0xf5, ư: 0xfd,
  '₫': 0xfe,
}

const CP1258_TONE_BYTE: Readonly<Record<string, number>> = {
  '\u0300': 0xcc, // combining grave
  '\u0309': 0xd2, // combining hook above
  '\u0303': 0xde, // combining tilde
  '\u0301': 0xec, // combining acute
  '\u0323': 0xf2, // combining dot below
}

/** Decompose a single NFC Vietnamese character into [baseChar, combiningTone?] for CP1258. */
function decomposeForCp1258(ch: string): readonly [string, string | null] {
  if (ch === 'đ' || ch === 'Đ' || ch === '₫') return [ch, null]
  const nfd = ch.normalize('NFD')
  if (nfd.length === 1) return [ch, null]

  let base = nfd[0] ?? ch
  let vowelMark = ''
  let toneMark: string | null = null

  for (let i = 1; i < nfd.length; i += 1) {
    const mark = nfd[i]!
    if (mark === '\u0306' || mark === '\u0302' || mark === '\u031b') {
      // breve (ă), circumflex (â/ê/ô), horn (ơ/ư)
      vowelMark += mark
    } else if (CP1258_TONE_BYTE[mark] !== undefined) {
      toneMark = mark
    }
  }
  const composedBase = (base + vowelMark).normalize('NFC')
  return [composedBase, toneMark]
}

/** Encode text into ESC/POS bytes according to the configured Vietnamese encoding mode. */
export function encodeReceiptText(text: string, encoding: ReceiptEncoding): Uint8Array {
  if (encoding === 'utf8') {
    return encodeUtf8(text.normalize('NFC'))
  }
  if (encoding === 'ascii-folded') {
    return encodeUtf8(foldVietnameseToAscii(text))
  }
  const normalized = text.normalize('NFC')
  const bytes: number[] = []

  if (encoding === 'tcvn3') {
    for (const ch of normalized) {
      const code = ch.codePointAt(0) ?? 0
      if (code === 0x0a || (code >= 0x20 && code <= 0x7e)) {
        bytes.push(code)
        continue
      }
      const mapped = TCVN3_TABLE[ch] ?? TCVN3_UPPER_BASE_FALLBACK[ch]
      if (mapped !== undefined) {
        bytes.push(mapped)
        continue
      }
      const ascii = foldVietnameseToAscii(ch)
      for (let i = 0; i < ascii.length; i += 1) bytes.push(ascii.charCodeAt(i))
    }
    return new Uint8Array(bytes)
  }

  if (encoding === 'cp1258') {
    for (const ch of normalized) {
      const code = ch.codePointAt(0) ?? 0
      if (code === 0x0a || (code >= 0x20 && code <= 0x7e)) {
        bytes.push(code)
        continue
      }
      const [base, tone] = decomposeForCp1258(ch)
      const baseCode = base.codePointAt(0) ?? 0
      if (baseCode >= 0x20 && baseCode <= 0x7e) {
        bytes.push(baseCode)
      } else if (CP1258_BASE_BYTE[base] !== undefined) {
        bytes.push(CP1258_BASE_BYTE[base]!)
      } else {
        const ascii = foldVietnameseToAscii(base)
        for (let i = 0; i < ascii.length; i += 1) bytes.push(ascii.charCodeAt(i))
      }
      if (tone !== null && CP1258_TONE_BYTE[tone] !== undefined) {
        bytes.push(CP1258_TONE_BYTE[tone]!)
      }
    }
    return new Uint8Array(bytes)
  }

  throw new PosHardwareError('INVALID_ENCODING', `Unsupported receipt encoding: ${String(encoding)}`)
}

/** Word-wrap text strictly to `columns` display characters per line (preserving explicit newlines). */
export function wrapReceiptText(text: string, columns: number): string[] {
  if (!Number.isInteger(columns) || columns < 8) {
    throw new PosHardwareError('INVALID_INPUT', 'columns must be an integer >= 8')
  }
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n')
  const lines: string[] = []

  for (const para of paragraphs) {
    const trimmed = para.trim()
    if (!trimmed) {
      lines.push('')
      continue
    }
    const words = trimmed.split(/\s+/)
    let current = ''

    for (const word of words) {
      const wordLen = displayColumnLength(word)
      if (!current) {
        if (wordLen <= columns) {
          current = word
        } else {
          // Hard-wrap oversized single token (e.g., long SKU or URL)
          const chars = [...word.normalize('NFC')]
          for (let i = 0; i < chars.length; i += columns) {
            const slice = chars.slice(i, i + columns).join('')
            if (i + columns < chars.length) {
              lines.push(slice)
            } else {
              current = slice
            }
          }
        }
        continue
      }

      if (displayColumnLength(current) + 1 + wordLen <= columns) {
        current = `${current} ${word}`
      } else {
        lines.push(current)
        if (wordLen <= columns) {
          current = word
        } else {
          const chars = [...word.normalize('NFC')]
          current = ''
          for (let i = 0; i < chars.length; i += columns) {
            const slice = chars.slice(i, i + columns).join('')
            if (i + columns < chars.length) {
              lines.push(slice)
            } else {
              current = slice
            }
          }
        }
      }
    }
    if (current) lines.push(current)
  }

  return lines
}

/** Format a left-label + right-aligned-value row guaranteed never to exceed `columns` width. */
export function formatTwoColumnRow(left: string, right: string, columns: number): string[] {
  const cleanLeft = left.trim()
  const cleanRight = right.trim()
  const rightLen = displayColumnLength(cleanRight)
  if (rightLen >= columns) {
    return [...wrapReceiptText(cleanLeft, columns), ...wrapReceiptText(cleanRight, columns)]
  }
  const leftLen = displayColumnLength(cleanLeft)
  if (leftLen + 1 + rightLen <= columns) {
    const spaces = columns - leftLen - rightLen
    return [`${cleanLeft}${' '.repeat(spaces)}${cleanRight}`]
  }
  const wrappedLeft = wrapReceiptText(cleanLeft, columns)
  const last = wrappedLeft[wrappedLeft.length - 1] ?? ''
  const lastLen = displayColumnLength(last)
  if (lastLen + 1 + rightLen <= columns) {
    const spaces = columns - lastLen - rightLen
    wrappedLeft[wrappedLeft.length - 1] = `${last}${' '.repeat(spaces)}${cleanRight}`
    return wrappedLeft
  }
  wrappedLeft.push(`${' '.repeat(columns - rightLen)}${cleanRight}`)
  return wrappedLeft
}

/** Low-level ESC/POS byte builder for thermal printers. */
export class EscPosBuilder {
  private readonly chunks: Uint8Array[] = []
  private readonly encoding: ReceiptEncoding
  readonly columns: 32 | 48

  constructor(paperWidth: PaperWidth = '80mm', encoding: ReceiptEncoding = 'utf8') {
    const cols = PAPER_COLUMNS[paperWidth]
    if (!cols) {
      throw new PosHardwareError('INVALID_PAPER_WIDTH', `Unsupported paper width: ${String(paperWidth)}`)
    }
    this.columns = cols
    this.encoding = encoding
  }

  raw(bytes: readonly number[] | Uint8Array): this {
    this.chunks.push(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    return this
  }

  /** ESC @ — Initialize printer state. */
  init(): this {
    return this.raw([ESC, 0x40])
  }

  /** ESC t n — Select character codepage table. */
  codepage(table: number): this {
    if (!Number.isInteger(table) || table < 0 || table > 255) {
      throw new PosHardwareError('INVALID_INPUT', 'codepage table must be an integer 0..255')
    }
    return this.raw([ESC, 0x74, table])
  }

  /** ESC a n — Select justification (0=left, 1=center, 2=right). */
  align(alignment: TextAlign): this {
    return this.raw([ESC, 0x61, ALIGN_BYTE[alignment]])
  }

  /** ESC E n — Toggle emphasized/bold mode. */
  bold(enabled: boolean): this {
    return this.raw([ESC, 0x45, enabled ? 1 : 0])
  }

  /** GS ! n — Select character size multiplier (width 1..8, height 1..8). */
  textSize(widthMultiplier: 1 | 2 = 1, heightMultiplier: 1 | 2 = 1): this {
    const n = ((widthMultiplier - 1) << 4) | (heightMultiplier - 1)
    return this.raw([GS, 0x21, n])
  }

  /** Write encoded text followed by LF. */
  line(text = ''): this {
    if (text.length > 0) {
      this.chunks.push(encodeReceiptText(text, this.encoding))
    }
    return this.raw([LF])
  }

  /** Write wrapped lines respecting column width. */
  wrappedLines(text: string): string[] {
    const lines = wrapReceiptText(text, this.columns)
    for (const row of lines) this.line(row)
    return lines
  }

  /** Write horizontal divider filling exact paper column width. */
  divider(char: '-' | '.' | '=' = '-'): string {
    const rule = char.repeat(this.columns)
    this.line(rule)
    return rule
  }

  /** ESC d n — Print and feed n lines. */
  feed(lines: number): this {
    if (!Number.isInteger(lines) || lines < 0 || lines > 255) {
      throw new PosHardwareError('INVALID_INPUT', 'feed lines must be an integer 0..255')
    }
    return this.raw([ESC, 0x64, lines])
  }

  /**
   * Native ESC/POS QR code command sequence (`GS ( k`, Model 2):
   * 1. Select model 2 (`fn=65`)
   * 2. Set module size (`fn=67`)
   * 3. Set error correction level (`fn=69`)
   * 4. Store symbol data (`fn=80`)
   * 5. Print symbol (`fn=81`)
   */
  qrCode(
    payload: string,
    options: { readonly moduleSize?: number; readonly errorCorrection?: QrErrorCorrectionLevel } = {},
  ): this {
    const data = encodeUtf8(payload)
    if (data.length === 0 || data.length > 7089) {
      throw new PosHardwareError(
        'INVALID_QR_PAYLOAD',
        `QR payload must be 1..7089 UTF-8 bytes (got ${data.length})`,
      )
    }
    const moduleSize = options.moduleSize ?? (this.columns === 32 ? 5 : 6)
    if (!Number.isInteger(moduleSize) || moduleSize < 1 || moduleSize > 16) {
      throw new PosHardwareError('INVALID_INPUT', 'QR moduleSize must be an integer 1..16')
    }
    const ecByte = QR_EC_BYTE[options.errorCorrection ?? 'M']

    const storeLen = data.length + 3
    const pL = storeLen & 0xff
    const pH = (storeLen >> 8) & 0xff

    // 1. Model 2
    this.raw([GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00])
    // 2. Module size
    this.raw([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, moduleSize])
    // 3. Error correction
    this.raw([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, ecByte])
    // 4. Store payload
    this.raw([GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30])
    this.raw(data)
    // 5. Print QR symbol
    this.raw([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30])
    return this
  }

  /** GS V — Full or partial thermal paper cut. */
  cut(mode: CutMode = 'partial', feedLines = 3): this {
    if (mode === 'none') return this
    if (!Number.isInteger(feedLines) || feedLines < 0 || feedLines > 255) {
      throw new PosHardwareError('INVALID_INPUT', 'cut feedLines must be an integer 0..255')
    }
    // GS V 65 n (full cut with feed) / GS V 66 n (partial cut with feed)
    return this.raw([GS, 0x56, mode === 'full' ? 0x41 : 0x42, feedLines])
  }

  /** Append raw RJ-11 pulse bytes (caller must enforce cash/manual guard first). */
  rawDrawerPulse(pin: DrawerPin = 'pin2', onTime = 25, offTime = 250): this {
    if (!Number.isInteger(onTime) || onTime < 1 || onTime > 255) {
      throw new PosHardwareError('INVALID_INPUT', 'drawer onTime must be 1..255')
    }
    if (!Number.isInteger(offTime) || offTime < 1 || offTime > 255) {
      throw new PosHardwareError('INVALID_INPUT', 'drawer offTime must be 1..255')
    }
    const pinByte = pin === 'pin5' ? 0x01 : 0x00
    return this.raw([ESC, 0x70, pinByte, onTime, offTime])
  }

  build(): Uint8Array {
    let total = 0
    for (const chunk of this.chunks) total += chunk.length
    const out = new Uint8Array(total)
    let offset = 0
    for (const chunk of this.chunks) {
      out.set(chunk, offset)
      offset += chunk.length
    }
    return out
  }
}

export interface DrawerKickRequest {
  readonly cashReceivedMinor: bigint
  readonly manualAuthorized?: boolean
  readonly authorizedBy?: string
  readonly reason?: string
  readonly pin?: DrawerPin
  readonly onTime?: number
  readonly offTime?: number
}

/**
 * Guarded RJ-11 cash drawer kick (`ESC p m t1 t2`).
 * Fails closed unless `cashReceivedMinor > 0n` OR explicit `manualAuthorized: true` with `authorizedBy` + `reason`.
 */
export function encodeCashDrawerKick(request: DrawerKickRequest): Uint8Array {
  assertNonNegativeBigInt(request.cashReceivedMinor, 'cashReceivedMinor')
  const isCash = request.cashReceivedMinor > 0n
  const isManual = request.manualAuthorized === true

  if (!isCash && !isManual) {
    throw new PosHardwareError(
      'DRAWER_KICK_UNAUTHORIZED',
      'Cash drawer kick refused: non-cash order requires explicit manualAuthorized override',
    )
  }
  if (!isCash && isManual) {
    assertIdentifier(request.authorizedBy ?? '', 'authorizedBy')
    assertIdentifier(request.reason ?? '', 'reason')
  }

  const builder = new EscPosBuilder('80mm', 'ascii-folded')
  builder.rawDrawerPulse(request.pin ?? 'pin2', request.onTime ?? 25, request.offTime ?? 250)
  return builder.build()
}

export interface ReceiptLineItem {
  readonly name: string
  readonly quantity: number
  readonly unitPriceMinor: bigint
  readonly lineTotalMinor: bigint
  readonly note?: string
}

export interface ReceiptPaymentLine {
  readonly method: 'cash' | 'vietqr' | 'card' | 'transfer' | 'other'
  readonly label?: string
  readonly amountMinor: bigint
  readonly reference?: string
}

export interface ReceiptQrSection {
  readonly payload: string
  readonly title?: string
  readonly captionLines?: readonly string[]
  readonly moduleSize?: number
  readonly errorCorrection?: QrErrorCorrectionLevel
}

export interface ThermalReceiptInput {
  readonly receiptNumber: string
  readonly shopName: string
  readonly shopAddress?: string
  readonly shopPhone?: string
  readonly shopTaxId?: string
  readonly issuedAtLabel: string
  readonly cashierName: string
  readonly tillId?: string
  readonly customerName?: string
  readonly currency: ReceiptCurrency
  readonly items: readonly ReceiptLineItem[]
  readonly subtotalMinor: bigint
  readonly discountMinor?: bigint
  readonly taxMinor?: bigint
  readonly taxLabel?: string
  readonly totalMinor: bigint
  readonly payments: readonly ReceiptPaymentLine[]
  readonly changeDueMinor?: bigint
  readonly vietQr?: ReceiptQrSection
  readonly footerLines?: readonly string[]
  readonly locale?: 'vi' | 'en'
}

export type DrawerGuardReason =
  | 'NOT_REQUESTED'
  | 'KICKED_CASH_RECEIVED'
  | 'KICKED_MANUAL_AUTHORIZED'
  | 'NON_CASH_ORDER_REFUSED'
  | 'DUPLICATE_PRINT_JOB_KEY_SUPPRESSED'

export interface EncodeReceiptOptions {
  readonly paperWidth?: PaperWidth
  readonly encoding?: ReceiptEncoding
  readonly codepageTable?: number
  readonly cutMode?: CutMode
  readonly feedLinesBeforeCut?: number
  readonly openCashDrawer?: boolean
  readonly manualDrawerOverride?: {
    readonly authorized: boolean
    readonly authorizedBy: string
    readonly reason: string
  }
  readonly drawerPin?: DrawerPin
  readonly drawerOnTime?: number
  readonly drawerOffTime?: number
  readonly includeCurrencyCode?: boolean
  readonly reprintBanner?: boolean
}

export interface EncodedReceiptResult {
  readonly bytes: Uint8Array
  readonly previewLines: readonly string[]
  readonly columns: 32 | 48
  readonly paperWidth: PaperWidth
  readonly encoding: ReceiptEncoding
  readonly cashReceivedMinor: bigint
  readonly drawerKicked: boolean
  readonly drawerGuardReason: DrawerGuardReason
  readonly qrEmbedded: boolean
  readonly byteLength: number
}

const LABELS = {
  vi: {
    receipt: 'Hoá đơn',
    date: 'Ngày',
    cashier: 'Thu ngân',
    till: 'Quầy',
    customer: 'Khách hàng',
    subtotal: 'Tạm tính',
    discount: 'Giảm giá',
    tax: 'Thuế VAT',
    total: 'TỔNG CỘNG',
    paid: 'Đã thanh toán',
    change: 'Tiền thừa',
    reprint: '*** IN LẠI (KHÔNG MỞ KÉT) ***',
    qrTitle: 'Quét mã VietQR để thanh toán',
    methods: {
      cash: 'Tiền mặt',
      vietqr: 'VietQR',
      card: 'Thẻ',
      transfer: 'Chuyển khoản',
      other: 'Khác',
    },
  },
  en: {
    receipt: 'Receipt',
    date: 'Date',
    cashier: 'Cashier',
    till: 'Till',
    customer: 'Customer',
    subtotal: 'Subtotal',
    discount: 'Discount',
    tax: 'VAT',
    total: 'TOTAL',
    paid: 'Paid',
    change: 'Change',
    reprint: '*** REPRINT (NO DRAWER KICK) ***',
    qrTitle: 'Scan VietQR to pay',
    methods: {
      cash: 'Cash',
      vietqr: 'VietQR',
      card: 'Card',
      transfer: 'Transfer',
      other: 'Other',
    },
  },
} as const

/** Validate receipt monetary conservation invariants before encoding a single byte. */
function validateReceiptInput(receipt: ThermalReceiptInput): {
  readonly cashReceivedMinor: bigint
  readonly totalPaidMinor: bigint
  readonly discountMinor: bigint
  readonly taxMinor: bigint
  readonly changeDueMinor: bigint
} {
  assertIdentifier(receipt.receiptNumber, 'receiptNumber')
  assertIdentifier(receipt.shopName, 'shopName')
  assertIdentifier(receipt.issuedAtLabel, 'issuedAtLabel')
  assertIdentifier(receipt.cashierName, 'cashierName')
  assertCurrency(receipt.currency)
  assertNonNegativeBigInt(receipt.subtotalMinor, 'subtotalMinor')
  const discountMinor = assertNonNegativeBigInt(receipt.discountMinor ?? 0n, 'discountMinor')
  const taxMinor = assertNonNegativeBigInt(receipt.taxMinor ?? 0n, 'taxMinor')
  assertNonNegativeBigInt(receipt.totalMinor, 'totalMinor')
  const changeDueMinor = assertNonNegativeBigInt(receipt.changeDueMinor ?? 0n, 'changeDueMinor')

  if (receipt.items.length === 0) {
    throw new PosHardwareError('INVALID_INPUT', 'receipt.items must contain at least one line item')
  }

  let itemsSum = 0n
  for (let i = 0; i < receipt.items.length; i += 1) {
    const item = receipt.items[i]!
    assertIdentifier(item.name, `items[${i}].name`, 256)
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new PosHardwareError('INVALID_INPUT', `items[${i}].quantity must be a positive integer`)
    }
    assertNonNegativeBigInt(item.unitPriceMinor, `items[${i}].unitPriceMinor`)
    assertNonNegativeBigInt(item.lineTotalMinor, `items[${i}].lineTotalMinor`)
    itemsSum += item.lineTotalMinor
  }

  if (itemsSum !== receipt.subtotalMinor) {
    throw new PosHardwareError(
      'RECEIPT_TOTAL_MISMATCH',
      `Item sum (${itemsSum}) does not match subtotalMinor (${receipt.subtotalMinor})`,
    )
  }

  const expectedTotal = receipt.subtotalMinor - discountMinor + taxMinor
  if (expectedTotal !== receipt.totalMinor) {
    throw new PosHardwareError(
      'RECEIPT_TOTAL_MISMATCH',
      `subtotal (${receipt.subtotalMinor}) - discount (${discountMinor}) + tax (${taxMinor}) !== total (${receipt.totalMinor})`,
    )
  }

  let cashReceivedMinor = 0n
  let totalPaidMinor = 0n
  for (let i = 0; i < receipt.payments.length; i += 1) {
    const payment = receipt.payments[i]!
    assertNonNegativeBigInt(payment.amountMinor, `payments[${i}].amountMinor`)
    totalPaidMinor += payment.amountMinor
    if (payment.method === 'cash') {
      cashReceivedMinor += payment.amountMinor
    }
  }

  return { cashReceivedMinor, totalPaidMinor, discountMinor, taxMinor, changeDueMinor }
}

/**
 * Encode a complete Vietnamese/English thermal receipt to ESC/POS `Uint8Array` bytes.
 * Enforces column wrapping (32 cols @ 58mm, 48 cols @ 80mm), conservation math,
 * Vietnamese diacritic/ASCII-folded encoding, optional `GS ( k` VietQR, `GS V` cut,
 * and guarded `ESC p` RJ-11 cash drawer kick.
 */
export function encodeThermalReceipt(
  receipt: ThermalReceiptInput,
  options: EncodeReceiptOptions = {},
): EncodedReceiptResult {
  const paperWidth = options.paperWidth ?? '80mm'
  const encoding = options.encoding ?? 'utf8'
  const cutMode = options.cutMode ?? 'partial'
  const feedLines = options.feedLinesBeforeCut ?? 3
  const locale = receipt.locale ?? 'vi'
  const L = LABELS[locale]

  const { cashReceivedMinor, totalPaidMinor, discountMinor, taxMinor, changeDueMinor } =
    validateReceiptInput(receipt)

  const builder = new EscPosBuilder(paperWidth, encoding)
  const cols = builder.columns
  const preview: string[] = []
  const money = (v: bigint) =>
    formatMinorMoney(v, receipt.currency, { includeCurrencyCode: options.includeCurrencyCode ?? false })

  const emitText = (text: string) => {
    const formatted = encoding === 'ascii-folded' ? foldVietnameseToAscii(text) : text
    builder.line(formatted)
    preview.push(formatted)
  }

  const emitWrapped = (text: string) => {
    const source = encoding === 'ascii-folded' ? foldVietnameseToAscii(text) : text
    for (const line of wrapReceiptText(source, cols)) {
      builder.line(line)
      preview.push(line)
    }
  }

  const emitTwoCol = (left: string, right: string) => {
    const l = encoding === 'ascii-folded' ? foldVietnameseToAscii(left) : left
    const r = encoding === 'ascii-folded' ? foldVietnameseToAscii(right) : right
    for (const line of formatTwoColumnRow(l, r, cols)) {
      builder.line(line)
      preview.push(line)
    }
  }

  const emitDivider = (char: '-' | '.' | '=' = '-') => {
    preview.push(builder.divider(char))
  }

  // Printer initialization + character codepage selection
  builder.init()
  builder.codepage(options.codepageTable ?? DEFAULT_CODEPAGE_TABLES[encoding])

  // Shop header (centered, bold double-height title)
  builder.align('center')
  if (options.reprintBanner) {
    builder.bold(true)
    emitWrapped(L.reprint)
    builder.bold(false)
  }
  builder.bold(true).textSize(1, 2)
  emitWrapped(receipt.shopName)
  builder.textSize(1, 1).bold(false)
  if (receipt.shopAddress) emitWrapped(receipt.shopAddress)
  if (receipt.shopPhone) emitWrapped(`DT: ${receipt.shopPhone}`)
  if (receipt.shopTaxId) emitWrapped(`MST: ${receipt.shopTaxId}`)

  builder.align('left')
  emitDivider('=')

  // Receipt metadata
  emitTwoCol(`${L.receipt}:`, receipt.receiptNumber)
  emitTwoCol(`${L.date}:`, receipt.issuedAtLabel)
  emitTwoCol(`${L.cashier}:`, receipt.cashierName)
  if (receipt.tillId) emitTwoCol(`${L.till}:`, receipt.tillId)
  if (receipt.customerName) emitTwoCol(`${L.customer}:`, receipt.customerName)
  emitDivider('-')

  // Line items
  for (const item of receipt.items) {
    emitWrapped(item.name)
    const qtyDetail = `  ${item.quantity} x ${money(item.unitPriceMinor)}`
    emitTwoCol(qtyDetail, money(item.lineTotalMinor))
    if (item.note) emitWrapped(`  * ${item.note}`)
  }

  emitDivider('.')

  // Monetary summary
  emitTwoCol(L.subtotal, money(receipt.subtotalMinor))
  if (discountMinor > 0n) {
    emitTwoCol(L.discount, money(-discountMinor))
  }
  if (taxMinor > 0n) {
    emitTwoCol(receipt.taxLabel ?? L.tax, money(taxMinor))
  }

  emitDivider('=')
  builder.bold(true).textSize(1, 2)
  emitTwoCol(L.total, money(receipt.totalMinor))
  builder.textSize(1, 1).bold(false)
  emitDivider('-')

  // Payment tender lines
  for (const payment of receipt.payments) {
    const label = payment.label ?? L.methods[payment.method]
    emitTwoCol(label, money(payment.amountMinor))
    if (payment.reference) emitWrapped(`  Ref: ${payment.reference}`)
  }
  if (receipt.payments.length > 0) {
    emitTwoCol(L.paid, money(totalPaidMinor))
  }
  if (changeDueMinor > 0n) {
    builder.bold(true)
    emitTwoCol(L.change, money(changeDueMinor))
    builder.bold(false)
  }

  // Optional embedded VietQR code (`GS ( k`)
  let qrEmbedded = false
  if (receipt.vietQr) {
    emitDivider('.')
    builder.align('center')
    builder.bold(true)
    emitWrapped(receipt.vietQr.title ?? L.qrTitle)
    builder.bold(false)
    builder.qrCode(receipt.vietQr.payload, {
      moduleSize: receipt.vietQr.moduleSize,
      errorCorrection: receipt.vietQr.errorCorrection,
    })
    emitText('')
    if (receipt.vietQr.captionLines) {
      for (const cap of receipt.vietQr.captionLines) emitWrapped(cap)
    }
    qrEmbedded = true
  }

  // Footer
  if (receipt.footerLines && receipt.footerLines.length > 0) {
    emitDivider('.')
    builder.align('center')
    for (const line of receipt.footerLines) emitWrapped(line)
  }

  builder.align('left')
  if (feedLines > 0) builder.feed(feedLines)
  builder.cut(cutMode, 0)

  // RJ-11 cash drawer kick safety gate
  let drawerKicked = false
  let drawerGuardReason: DrawerGuardReason = 'NOT_REQUESTED'

  if (options.openCashDrawer) {
    if (cashReceivedMinor > 0n) {
      builder.rawDrawerPulse(
        options.drawerPin ?? 'pin2',
        options.drawerOnTime ?? 25,
        options.drawerOffTime ?? 250,
      )
      drawerKicked = true
      drawerGuardReason = 'KICKED_CASH_RECEIVED'
    } else if (options.manualDrawerOverride?.authorized === true) {
      assertIdentifier(options.manualDrawerOverride.authorizedBy, 'manualDrawerOverride.authorizedBy')
      assertIdentifier(options.manualDrawerOverride.reason, 'manualDrawerOverride.reason')
      builder.rawDrawerPulse(
        options.drawerPin ?? 'pin2',
        options.drawerOnTime ?? 25,
        options.drawerOffTime ?? 250,
      )
      drawerKicked = true
      drawerGuardReason = 'KICKED_MANUAL_AUTHORIZED'
    } else {
      // Fail safe: never emit ESC p bytes for QR/card-only orders without explicit manual authorization
      drawerKicked = false
      drawerGuardReason = 'NON_CASH_ORDER_REFUSED'
    }
  }

  const bytes = builder.build()
  return {
    bytes,
    previewLines: preview,
    columns: cols,
    paperWidth,
    encoding,
    cashReceivedMinor,
    drawerKicked,
    drawerGuardReason,
    qrEmbedded,
    byteLength: bytes.length,
  }
}

export interface PrintJobRecord {
  readonly printJobKey: string
  readonly receiptNumber: string
  readonly attemptCount: number
  readonly drawerAlreadyKicked: boolean
}

export interface PrintJobRegistry {
  readonly jobsByKey: ReadonlyMap<string, PrintJobRecord>
}

export function createPrintJobRegistry(): PrintJobRegistry {
  return { jobsByKey: new Map<string, PrintJobRecord>() }
}

export interface IdempotentPrintJobResult extends EncodedReceiptResult {
  readonly printJobKey: string
  readonly attemptNumber: number
  readonly duplicateRetry: boolean
  readonly nextRegistry: PrintJobRegistry
}

/**
 * Idempotent print-job builder keyed by `printJobKey`.
 * Prevents duplicate RJ-11 cash drawer kicks when a printer retries or a cashier clicks reprint.
 */
export function buildIdempotentReceiptPrintJob(
  registry: PrintJobRegistry,
  printJobKey: string,
  receipt: ThermalReceiptInput,
  options: EncodeReceiptOptions = {},
): IdempotentPrintJobResult {
  const key = assertIdentifier(printJobKey, 'printJobKey')
  const existing = registry.jobsByKey.get(key)
  const duplicateRetry = existing !== undefined
  const attemptNumber = (existing?.attemptCount ?? 0) + 1

  // Suppress drawer kick completely if this printJobKey has already executed before
  const suppressDrawer = duplicateRetry && (existing.drawerAlreadyKicked || options.openCashDrawer === true)
  const encoded = encodeThermalReceipt(receipt, {
    ...options,
    openCashDrawer: suppressDrawer ? false : options.openCashDrawer,
    reprintBanner: duplicateRetry ? (options.reprintBanner ?? true) : options.reprintBanner,
  })

  const drawerGuardReason: DrawerGuardReason =
    suppressDrawer && options.openCashDrawer
      ? 'DUPLICATE_PRINT_JOB_KEY_SUPPRESSED'
      : encoded.drawerGuardReason

  const nextMap = new Map(registry.jobsByKey)
  nextMap.set(key, {
    printJobKey: key,
    receiptNumber: receipt.receiptNumber,
    attemptCount: attemptNumber,
    drawerAlreadyKicked: (existing?.drawerAlreadyKicked ?? false) || encoded.drawerKicked,
  })

  return {
    ...encoded,
    drawerGuardReason,
    printJobKey: key,
    attemptNumber,
    duplicateRetry,
    nextRegistry: { jobsByKey: nextMap },
  }
}

/** Pure byte-subsequence helper for diagnostics and deterministic driver verification. */
export function containsByteSequence(haystack: Uint8Array, needle: readonly number[]): boolean {
  if (needle.length === 0) return true
  if (needle.length > haystack.length) return false
  outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer
    }
    return true
  }
  return false
}
