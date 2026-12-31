// Pure deterministic EMVCo / NAPAS 247 VietQR CRC-16/CCITT-FALSE payload builder & verifier,
// `/display/:tillId` dual-screen customer display state machine, and XSS-safe HTML/SVG card renderer.

import {
  PosHardwareError,
  assertCurrency,
  assertIdentifier,
  assertIsoTimestamp,
  assertNonNegativeBigInt,
  assertPositiveBigInt,
  encodeUtf8,
  foldVietnameseToAscii,
  formatMinorMoney,
  type ReceiptCurrency,
  type TillDisplayStatus,
} from './model.ts'

export const NAPAS_GUID = 'A000000727'
export const VIETQR_SERVICE_ACCOUNT = 'QRIBFTTA'
export const VIETQR_SERVICE_CARD = 'QRIBFTTC'
export const VND_ISO4217_NUMERIC = '704'

export type VietQrServiceCode = typeof VIETQR_SERVICE_ACCOUNT | typeof VIETQR_SERVICE_CARD

/**
 * Standard CRC-16/CCITT-FALSE (ISO/IEC 13239 / EMVCo MPM QR Specification):
 * poly = 0x1021, init = 0xFFFF, refIn = false, refOut = false, xorOut = 0x0000.
 * Known test vector: computeCrc16CcittFalse("123456789") === "29B1".
 */
export function computeCrc16CcittFalse(input: string): string {
  const bytes = encodeUtf8(input)
  let crc = 0xffff
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= (bytes[i]! & 0xff) << 8
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff
      } else {
        crc = (crc << 1) & 0xffff
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function encodeTlv(tag: string, value: string): string {
  if (!/^\d{2}$/.test(tag)) {
    throw new PosHardwareError('INVALID_VIETQR_CONFIG', `EMVCo tag must be 2 ASCII digits (got ${tag})`)
  }
  const len = encodeUtf8(value).length
  if (len <= 0 || len > 99) {
    throw new PosHardwareError(
      'INVALID_VIETQR_CONFIG',
      `EMVCo tag ${tag} value length must be 1..99 bytes (got ${len})`,
    )
  }
  return `${tag}${String(len).padStart(2, '0')}${value}`
}

function sanitizeEmvAscii(raw: string, maxLen: number): string {
  return foldVietnameseToAscii(raw)
    .replace(/[^A-Za-z0-9 ._\-/:#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

export interface VietQrPayloadInput {
  readonly bankBin: string
  readonly accountNumber: string
  readonly amountVndMinor?: bigint
  readonly orderReference?: string
  readonly billNumber?: string
  readonly merchantName?: string
  readonly merchantCity?: string
  readonly serviceCode?: VietQrServiceCode
}

export interface BuiltVietQrPayload {
  readonly payload: string
  readonly crc16: string
  readonly initiationMethod: '11' | '12'
  readonly bankBin: string
  readonly accountNumber: string
  readonly serviceCode: VietQrServiceCode
  readonly amountVndMinor: bigint | null
  readonly orderReference: string | null
}

/**
 * Build an EMVCo / NAPAS 247 VietQR Merchant-Presented Mode payload string with exact CRC-16/CCITT-FALSE.
 */
export function buildVietQrPayload(input: VietQrPayloadInput): BuiltVietQrPayload {
  const bankBin = input.bankBin.trim()
  if (!/^\d{6}$/.test(bankBin)) {
    throw new PosHardwareError(
      'INVALID_VIETQR_CONFIG',
      `bankBin must be strictly 6 ASCII digits (got ${JSON.stringify(input.bankBin)})`,
    )
  }

  const accountNumber = input.accountNumber.trim()
  if (!/^[A-Za-z0-9]{1,19}$/.test(accountNumber)) {
    throw new PosHardwareError(
      'INVALID_VIETQR_CONFIG',
      `accountNumber must be 1..19 ASCII alphanumeric characters (got ${JSON.stringify(input.accountNumber)})`,
    )
  }

  const serviceCode: VietQrServiceCode = input.serviceCode ?? VIETQR_SERVICE_ACCOUNT
  if (serviceCode !== VIETQR_SERVICE_ACCOUNT && serviceCode !== VIETQR_SERVICE_CARD) {
    throw new PosHardwareError('INVALID_VIETQR_CONFIG', `Unsupported VietQR serviceCode: ${String(serviceCode)}`)
  }

  let amountStr: string | null = null
  let amountVndMinor: bigint | null = null
  if (input.amountVndMinor !== undefined) {
    assertPositiveBigInt(input.amountVndMinor, 'amountVndMinor')
    amountStr = input.amountVndMinor.toString(10)
    if (amountStr.length > 13) {
      throw new PosHardwareError('INVALID_VIETQR_CONFIG', 'EMVCo transaction amount exceeds 13 digits')
    }
    amountVndMinor = input.amountVndMinor
  }

  const initiationMethod: '11' | '12' = amountStr !== null ? '12' : '11'

  const beneficiary = encodeTlv('00', bankBin) + encodeTlv('01', accountNumber)
  const merchantAccountInfo =
    encodeTlv('00', NAPAS_GUID) +
    encodeTlv('01', beneficiary) +
    encodeTlv('02', serviceCode)

  const parts: string[] = [
    encodeTlv('00', '01'),
    encodeTlv('01', initiationMethod),
    encodeTlv('38', merchantAccountInfo),
    encodeTlv('53', VND_ISO4217_NUMERIC),
  ]

  if (amountStr !== null) {
    parts.push(encodeTlv('54', amountStr))
  }

  parts.push(encodeTlv('58', 'VN'))

  if (input.merchantName) {
    const cleanName = sanitizeEmvAscii(input.merchantName, 25)
    if (cleanName) parts.push(encodeTlv('59', cleanName))
  }
  if (input.merchantCity) {
    const cleanCity = sanitizeEmvAscii(input.merchantCity, 15)
    if (cleanCity) parts.push(encodeTlv('60', cleanCity))
  }

  const cleanOrderRef = input.orderReference ? sanitizeEmvAscii(input.orderReference, 50) : null
  const cleanBill = input.billNumber ? sanitizeEmvAscii(input.billNumber, 25) : null
  const additionalSubTags: string[] = []
  if (cleanBill) additionalSubTags.push(encodeTlv('01', cleanBill))
  if (cleanOrderRef) additionalSubTags.push(encodeTlv('08', cleanOrderRef))
  if (additionalSubTags.length > 0) {
    parts.push(encodeTlv('62', additionalSubTags.join('')))
  }

  const bodyWithoutCrc = `${parts.join('')}6304`
  const crc16 = computeCrc16CcittFalse(bodyWithoutCrc)
  const payload = `${bodyWithoutCrc}${crc16}`

  return {
    payload,
    crc16,
    initiationMethod,
    bankBin,
    accountNumber,
    serviceCode,
    amountVndMinor,
    orderReference: cleanOrderRef,
  }
}

export interface ParsedTlvNode {
  readonly tag: string
  readonly length: number
  readonly value: string
}

function parseTlvStream(input: string): { readonly nodes: readonly ParsedTlvNode[]; readonly error: string | null } {
  const nodes: ParsedTlvNode[] = []
  let idx = 0
  while (idx < input.length) {
    if (idx + 4 > input.length) {
      return { nodes, error: `Truncated TLV header at offset ${idx}` }
    }
    const tag = input.slice(idx, idx + 2)
    const lenStr = input.slice(idx + 2, idx + 4)
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      return { nodes, error: `Invalid TLV tag/length at offset ${idx}` }
    }
    const len = Number.parseInt(lenStr, 10)
    const valueStart = idx + 4
    const valueEnd = valueStart + len
    if (valueEnd > input.length) {
      return { nodes, error: `TLV tag ${tag} length ${len} overruns payload` }
    }
    nodes.push({ tag, length: len, value: input.slice(valueStart, valueEnd) })
    idx = valueEnd
  }
  return { nodes, error: null }
}

export interface VerifiedVietQrPayload {
  readonly valid: boolean
  readonly errors: readonly string[]
  readonly expectedCrc: string | null
  readonly actualCrc: string | null
  readonly initiationMethod: string | null
  readonly bankBin: string | null
  readonly accountNumber: string | null
  readonly serviceCode: string | null
  readonly currencyCode: string | null
  readonly countryCode: string | null
  readonly amountVndMinor: bigint | null
  readonly orderReference: string | null
}

/** Parse and cryptographically/structurally verify an EMVCo VietQR payload including CRC-16/CCITT-FALSE. */
export function verifyVietQrPayload(payload: string): VerifiedVietQrPayload {
  const errors: string[] = []
  const emptyResult = (
    errs: string[],
    partial: Partial<VerifiedVietQrPayload> = {},
  ): VerifiedVietQrPayload => ({
    valid: false,
    errors: errs,
    expectedCrc: partial.expectedCrc ?? null,
    actualCrc: partial.actualCrc ?? null,
    initiationMethod: partial.initiationMethod ?? null,
    bankBin: partial.bankBin ?? null,
    accountNumber: partial.accountNumber ?? null,
    serviceCode: partial.serviceCode ?? null,
    currencyCode: partial.currencyCode ?? null,
    countryCode: partial.countryCode ?? null,
    amountVndMinor: partial.amountVndMinor ?? null,
    orderReference: partial.orderReference ?? null,
  })

  if (typeof payload !== 'string' || payload.length < 16) {
    return emptyResult(['Payload is empty or too short'])
  }

  const parsed = parseTlvStream(payload)
  if (parsed.error) {
    return emptyResult([parsed.error])
  }

  const last = parsed.nodes[parsed.nodes.length - 1]
  if (!last || last.tag !== '63' || last.length !== 4) {
    return emptyResult(['Payload must terminate with tag 63 length 04 CRC field'])
  }

  const actualCrc = last.value.toUpperCase()
  const expectedCrc = computeCrc16CcittFalse(payload.slice(0, payload.length - 4))
  if (actualCrc !== expectedCrc) {
    errors.push(`CRC-16/CCITT-FALSE mismatch: expected ${expectedCrc}, got ${actualCrc}`)
  }

  const byTag = new Map(parsed.nodes.map((n) => [n.tag, n.value]))
  if (byTag.get('00') !== '01') errors.push('Tag 00 Payload Format Indicator must be 01')

  const initiationMethod = byTag.get('01') ?? null
  const currencyCode = byTag.get('53') ?? null
  const countryCode = byTag.get('58') ?? null

  if (currencyCode !== VND_ISO4217_NUMERIC) errors.push(`Tag 53 currency must be 704 (got ${currencyCode})`)
  if (countryCode !== 'VN') errors.push(`Tag 58 country must be VN (got ${countryCode})`)

  let bankBin: string | null = null
  let accountNumber: string | null = null
  let serviceCode: string | null = null

  const tag38 = byTag.get('38')
  if (!tag38) {
    errors.push('Missing tag 38 (NAPAS VietQR merchant account info)')
  } else {
    const sub38 = parseTlvStream(tag38)
    if (sub38.error) {
      errors.push(`Invalid tag 38 TLV: ${sub38.error}`)
    } else {
      const m38 = new Map(sub38.nodes.map((n) => [n.tag, n.value]))
      if (m38.get('00') !== NAPAS_GUID) {
        errors.push(`Tag 38.00 GUID must be ${NAPAS_GUID}`)
      }
      serviceCode = m38.get('02') ?? null
      const benef = m38.get('01')
      if (!benef) {
        errors.push('Missing tag 38.01 beneficiary organization')
      } else {
        const subBenef = parseTlvStream(benef)
        if (subBenef.error) {
          errors.push(`Invalid tag 38.01 TLV: ${subBenef.error}`)
        } else {
          const mB = new Map(subBenef.nodes.map((n) => [n.tag, n.value]))
          bankBin = mB.get('00') ?? null
          accountNumber = mB.get('01') ?? null
          if (!bankBin || !/^\d{6}$/.test(bankBin)) errors.push('Tag 38.01.00 bank BIN must be 6 digits')
          if (!accountNumber) errors.push('Missing tag 38.01.01 account number')
        }
      }
    }
  }

  let amountVndMinor: bigint | null = null
  const tag54 = byTag.get('54')
  if (tag54 !== undefined) {
    if (!/^\d+$/.test(tag54)) {
      errors.push(`Tag 54 VND amount must be an integer without decimals (got ${tag54})`)
    } else {
      amountVndMinor = BigInt(tag54)
      if (amountVndMinor <= 0n) errors.push('Tag 54 amount must be positive')
    }
  }

  let orderReference: string | null = null
  const tag62 = byTag.get('62')
  if (tag62) {
    const sub62 = parseTlvStream(tag62)
    if (sub62.error) {
      errors.push(`Invalid tag 62 TLV: ${sub62.error}`)
    } else {
      const m62 = new Map(sub62.nodes.map((n) => [n.tag, n.value]))
      orderReference = m62.get('08') ?? m62.get('01') ?? null
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    expectedCrc,
    actualCrc,
    initiationMethod,
    bankBin,
    accountNumber,
    serviceCode,
    currencyCode,
    countryCode,
    amountVndMinor,
    orderReference,
  }
}

// --- Customer-Facing Till Display State Machine (`/display/:tillId`) ---

export interface DisplayCartItem {
  readonly sku?: string
  readonly name: string
  readonly quantity: number
  readonly unitPriceMinor: bigint
  readonly lineTotalMinor: bigint
}

export interface DisplayVietQrSession {
  readonly payload: string
  readonly crc16: string
  readonly bankBin: string
  readonly bankName: string
  readonly accountNumber: string
  readonly accountName: string
  readonly amountVndMinor: bigint
  readonly orderReference: string
  readonly expiresAtIso?: string
}

export interface DisplayPaymentConfirmation {
  readonly method: 'vietqr' | 'cash' | 'card' | 'transfer'
  readonly paidMinor: bigint
  readonly changeDueMinor: bigint
  readonly paymentRef: string
  readonly confirmedAtIso: string
}

export interface TillDisplayState {
  readonly tillId: string
  readonly displayPath: string
  readonly shopName: string
  readonly currency: ReceiptCurrency
  readonly status: TillDisplayStatus
  readonly items: readonly DisplayCartItem[]
  readonly subtotalMinor: bigint
  readonly discountMinor: bigint
  readonly taxMinor: bigint
  readonly totalMinor: bigint
  readonly vietQr: DisplayVietQrSession | null
  readonly payment: DisplayPaymentConfirmation | null
  readonly thankYouMessage: string | null
  readonly updatedAtIso: string
  readonly version: number
}

export type TillDisplayAction =
  | {
      readonly type: 'UPDATE_CART'
      readonly items: readonly DisplayCartItem[]
      readonly discountMinor?: bigint
      readonly taxMinor?: bigint
      readonly atIso: string
    }
  | {
      readonly type: 'CLEAR_CART'
      readonly atIso: string
    }
  | {
      readonly type: 'REQUEST_VIETQR'
      readonly bankBin: string
      readonly bankName: string
      readonly accountNumber: string
      readonly accountName: string
      readonly orderReference: string
      readonly merchantCity?: string
      readonly expiresAtIso?: string
      readonly atIso: string
    }
  | {
      readonly type: 'CANCEL_VIETQR'
      readonly atIso: string
    }
  | {
      readonly type: 'CONFIRM_PAYMENT'
      readonly method: 'vietqr' | 'cash' | 'card' | 'transfer'
      readonly paidMinor: bigint
      readonly paymentRef: string
      readonly atIso: string
    }
  | {
      readonly type: 'SHOW_THANK_YOU'
      readonly message?: string
      readonly atIso: string
    }
  | {
      readonly type: 'RESET'
      readonly atIso: string
    }

export function createTillDisplayState(input: {
  readonly tillId: string
  readonly shopName: string
  readonly currency?: ReceiptCurrency
  readonly atIso: string
}): TillDisplayState {
  const tillId = assertIdentifier(input.tillId, 'tillId', 64)
  const shopName = assertIdentifier(input.shopName, 'shopName', 120)
  const currency = assertCurrency(input.currency ?? 'VND')
  const updatedAtIso = assertIsoTimestamp(input.atIso, 'atIso')

  return {
    tillId,
    displayPath: `/display/${encodeURIComponent(tillId)}`,
    shopName,
    currency,
    status: 'IDLE',
    items: [],
    subtotalMinor: 0n,
    discountMinor: 0n,
    taxMinor: 0n,
    totalMinor: 0n,
    vietQr: null,
    payment: null,
    thankYouMessage: null,
    updatedAtIso,
    version: 1,
  }
}

/**
 * Pure deterministic state transition for customer-facing dual-screen `/display/:tillId`.
 * Lifecycle: `IDLE -> CART_ACTIVE -> AWAITING_VIETQR -> PAID_CONFIRMED -> THANK_YOU -> IDLE`.
 */
export function transitionTillDisplay(
  state: TillDisplayState,
  action: TillDisplayAction,
): TillDisplayState {
  const atIso = assertIsoTimestamp(action.atIso, 'atIso')

  switch (action.type) {
    case 'UPDATE_CART': {
      if (state.status !== 'IDLE' && state.status !== 'CART_ACTIVE' && state.status !== 'AWAITING_VIETQR') {
        throw new PosHardwareError(
          'INVALID_DISPLAY_TRANSITION',
          `Cannot UPDATE_CART from display state ${state.status}`,
        )
      }
      if (action.items.length === 0) {
        return {
          ...state,
          status: 'IDLE',
          items: [],
          subtotalMinor: 0n,
          discountMinor: 0n,
          taxMinor: 0n,
          totalMinor: 0n,
          vietQr: null,
          payment: null,
          thankYouMessage: null,
          updatedAtIso: atIso,
          version: state.version + 1,
        }
      }
      let subtotal = 0n
      for (let i = 0; i < action.items.length; i += 1) {
        const item = action.items[i]!
        assertIdentifier(item.name, `items[${i}].name`, 256)
        if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
          throw new PosHardwareError('INVALID_INPUT', `items[${i}].quantity must be positive integer`)
        }
        assertNonNegativeBigInt(item.unitPriceMinor, `items[${i}].unitPriceMinor`)
        assertNonNegativeBigInt(item.lineTotalMinor, `items[${i}].lineTotalMinor`)
        subtotal += item.lineTotalMinor
      }
      const discount = assertNonNegativeBigInt(action.discountMinor ?? 0n, 'discountMinor')
      const tax = assertNonNegativeBigInt(action.taxMinor ?? 0n, 'taxMinor')
      const total = subtotal - discount + tax
      if (total < 0n) {
        throw new PosHardwareError('INVALID_AMOUNT', 'Cart total cannot be negative')
      }

      return {
        ...state,
        status: 'CART_ACTIVE',
        items: [...action.items],
        subtotalMinor: subtotal,
        discountMinor: discount,
        taxMinor: tax,
        totalMinor: total,
        vietQr: null,
        payment: null,
        thankYouMessage: null,
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }

    case 'CLEAR_CART': {
      if (state.status !== 'CART_ACTIVE' && state.status !== 'AWAITING_VIETQR' && state.status !== 'IDLE') {
        throw new PosHardwareError(
          'INVALID_DISPLAY_TRANSITION',
          `Cannot CLEAR_CART from display state ${state.status}`,
        )
      }
      return {
        ...state,
        status: 'IDLE',
        items: [],
        subtotalMinor: 0n,
        discountMinor: 0n,
        taxMinor: 0n,
        totalMinor: 0n,
        vietQr: null,
        payment: null,
        thankYouMessage: null,
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }

    case 'REQUEST_VIETQR': {
      if (state.status !== 'CART_ACTIVE') {
        throw new PosHardwareError(
          'INVALID_DISPLAY_TRANSITION',
          `Cannot REQUEST_VIETQR from display state ${state.status}`,
        )
      }
      if (state.currency !== 'VND') {
        throw new PosHardwareError('INVALID_VIETQR_CONFIG', 'VietQR display requires VND currency')
      }
      if (state.totalMinor <= 0n) {
        throw new PosHardwareError('INVALID_AMOUNT', 'Cannot generate VietQR for zero-value cart')
      }

      const bankName = assertIdentifier(action.bankName, 'bankName', 80)
      const accountName = assertIdentifier(action.accountName, 'accountName', 100)
      const orderReference = assertIdentifier(action.orderReference, 'orderReference', 50)
      if (action.expiresAtIso) assertIsoTimestamp(action.expiresAtIso, 'expiresAtIso')

      const built = buildVietQrPayload({
        bankBin: action.bankBin,
        accountNumber: action.accountNumber,
        amountVndMinor: state.totalMinor,
        orderReference,
        merchantName: state.shopName,
        merchantCity: action.merchantCity,
      })
      const verified = verifyVietQrPayload(built.payload)
      if (!verified.valid) {
        throw new PosHardwareError(
          'INVALID_VIETQR_CONFIG',
          `Generated VietQR failed verification: ${verified.errors.join('; ')}`,
        )
      }

      return {
        ...state,
        status: 'AWAITING_VIETQR',
        vietQr: {
          payload: built.payload,
          crc16: built.crc16,
          bankBin: built.bankBin,
          bankName,
          accountNumber: built.accountNumber,
          accountName,
          amountVndMinor: state.totalMinor,
          orderReference: built.orderReference ?? orderReference,
          expiresAtIso: action.expiresAtIso,
        },
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }

    case 'CANCEL_VIETQR': {
      if (state.status !== 'AWAITING_VIETQR') {
        throw new PosHardwareError(
          'INVALID_DISPLAY_TRANSITION',
          `Cannot CANCEL_VIETQR from display state ${state.status}`,
        )
      }
      return {
        ...state,
        status: 'CART_ACTIVE',
        vietQr: null,
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }

    case 'CONFIRM_PAYMENT': {
      if (state.status !== 'AWAITING_VIETQR' && state.status !== 'CART_ACTIVE') {
        throw new PosHardwareError(
          'INVALID_DISPLAY_TRANSITION',
          `Cannot CONFIRM_PAYMENT from display state ${state.status}`,
        )
      }
      assertPositiveBigInt(action.paidMinor, 'paidMinor')
      if (action.paidMinor < state.totalMinor) {
        throw new PosHardwareError(
          'INVALID_AMOUNT',
          `Paid amount (${action.paidMinor}) is less than cart total (${state.totalMinor})`,
        )
      }
      const paymentRef = assertIdentifier(action.paymentRef, 'paymentRef', 80)
      const changeDueMinor = action.method === 'cash' ? action.paidMinor - state.totalMinor : 0n
      if (action.method !== 'cash' && action.paidMinor !== state.totalMinor) {
        throw new PosHardwareError(
          'INVALID_AMOUNT',
          `Non-cash payment (${action.paidMinor}) must match exact cart total (${state.totalMinor})`,
        )
      }

      return {
        ...state,
        status: 'PAID_CONFIRMED',
        payment: {
          method: action.method,
          paidMinor: action.paidMinor,
          changeDueMinor,
          paymentRef,
          confirmedAtIso: atIso,
        },
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }

    case 'SHOW_THANK_YOU': {
      if (state.status !== 'PAID_CONFIRMED') {
        throw new PosHardwareError(
          'INVALID_DISPLAY_TRANSITION',
          `Cannot SHOW_THANK_YOU from display state ${state.status}`,
        )
      }
      return {
        ...state,
        status: 'THANK_YOU',
        thankYouMessage: action.message?.trim() || 'Cảm ơn quý khách!',
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }

    case 'RESET': {
      return {
        ...state,
        status: 'IDLE',
        items: [],
        subtotalMinor: 0n,
        discountMinor: 0n,
        taxMinor: 0n,
        totalMinor: 0n,
        vietQr: null,
        payment: null,
        thankYouMessage: null,
        updatedAtIso: atIso,
        version: state.version + 1,
      }
    }
  }
}

// --- XSS-Safe HTML & SVG Customer Display Renderers ---

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;')
}

/**
 * Render an XSS-safe standalone SVG card for a customer-facing VietQR display.
 * Every dynamic value is strictly XML-escaped; zero script tags or event handlers.
 */
export function renderVietQrDisplaySvg(state: TillDisplayState): string {
  const shop = escapeHtml(state.shopName)
  const till = escapeHtml(state.tillId)
  const status = escapeHtml(state.status)
  const totalFormatted = escapeHtml(
    formatMinorMoney(state.totalMinor, state.currency, { includeCurrencyCode: true }),
  )

  const qr = state.vietQr
  const bankLine = qr ? escapeHtml(`${qr.bankName} (BIN ${qr.bankBin})`) : ''
  const acctLine = qr ? escapeHtml(`${qr.accountNumber} · ${qr.accountName}`) : ''
  const refLine = qr ? escapeHtml(`Ref: ${qr.orderReference} · CRC ${qr.crc16}`) : ''
  const payloadAttr = qr ? escapeHtml(qr.payload) : ''

  // Deterministic visual QR matrix cells derived from payload bytes (purely visual preview block;
  // scanners use the exact verified EMVCo payload or thermal GS ( k print).
  const cells: string[] = []
  if (qr) {
    const bytes = encodeUtf8(qr.payload)
    const grid = 15
    const cellSize = 8
    const ox = 100
    const oy = 112
    for (let row = 0; row < grid; row += 1) {
      for (let col = 0; col < grid; col += 1) {
        const isFinder =
          (row < 4 && col < 4) ||
          (row < 4 && col >= grid - 4) ||
          (row >= grid - 4 && col < 4)
        const bitIdx = row * grid + col
        const byteVal = bytes[bitIdx % bytes.length] ?? 0
        const on = isFinder || ((byteVal >> (bitIdx % 8)) & 1) === 1
        if (on) {
          cells.push(
            `<rect x="${ox + col * cellSize}" y="${oy + row * cellSize}" width="${cellSize}" height="${cellSize}" fill="currentColor" />`,
          )
        }
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 360" role="img" aria-label="${shop} ${status}" data-till-id="${till}" data-display-state="${status}" data-emvco-payload="${payloadAttr}">`,
    `  <rect x="0" y="0" width="320" height="360" rx="16" fill="var(--sys-surface, Canvas)" stroke="var(--sys-border, GrayText)" />`,
    `  <text x="160" y="34" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${shop}</text>`,
    `  <text x="160" y="54" text-anchor="middle" font-size="12" fill="currentColor">${escapeHtml(state.displayPath)} · ${status}</text>`,
    `  <text x="160" y="88" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor">${totalFormatted}</text>`,
    qr
      ? [
          `  <g aria-label="VietQR code preview">${cells.join('')}</g>`,
          `  <text x="160" y="264" text-anchor="middle" font-size="12" font-weight="600" fill="currentColor">${bankLine}</text>`,
          `  <text x="160" y="284" text-anchor="middle" font-size="11" fill="currentColor">${acctLine}</text>`,
          `  <text x="160" y="304" text-anchor="middle" font-size="11" fill="currentColor">${refLine}</text>`,
        ].join('\n')
      : `  <text x="160" y="190" text-anchor="middle" font-size="14" fill="currentColor">${escapeHtml(state.thankYouMessage ?? status)}</text>`,
    `</svg>`,
  ].join('\n')
}

/**
 * Render an XSS-safe HTML card for `/display/:tillId` dual-screen / tablet customer displays.
 * All dynamic text is strictly escaped; no scripts, no inline event handlers, no raw HTML passthrough.
 */
export function renderTillDisplayHtml(state: TillDisplayState): string {
  const shop = escapeHtml(state.shopName)
  const till = escapeHtml(state.tillId)
  const path = escapeHtml(state.displayPath)
  const status = escapeHtml(state.status)
  const money = (v: bigint) =>
    escapeHtml(formatMinorMoney(v, state.currency, { includeCurrencyCode: true }))

  const itemsHtml = state.items
    .map(
      (item) =>
        `    <li class="pos-display-item"><span class="pos-display-item-name">${escapeHtml(item.name)} x${item.quantity}</span><span class="pos-display-item-total">${money(item.lineTotalMinor)}</span></li>`,
    )
    .join('\n')

  let bodySection = ''
  if (state.status === 'IDLE') {
    bodySection = `  <section class="pos-display-idle"><p>Sẵn sàng phục vụ · Ready</p></section>`
  } else if (state.status === 'CART_ACTIVE') {
    bodySection = [
      `  <section class="pos-display-cart">`,
      `    <ul class="pos-display-items">`,
      itemsHtml,
      `    </ul>`,
      `    <div class="pos-display-total"><span>Tổng cộng</span><strong>${money(state.totalMinor)}</strong></div>`,
      `  </section>`,
    ].join('\n')
  } else if (state.status === 'AWAITING_VIETQR' && state.vietQr) {
    const qr = state.vietQr
    bodySection = [
      `  <section class="pos-display-vietqr" data-crc16="${escapeHtml(qr.crc16)}" data-order-ref="${escapeHtml(qr.orderReference)}">`,
      `    ${renderVietQrDisplaySvg(state)}`,
      `    <dl class="pos-display-qr-meta">`,
      `      <dt>Ngân hàng</dt><dd>${escapeHtml(qr.bankName)} (${escapeHtml(qr.bankBin)})</dd>`,
      `      <dt>Số tài khoản</dt><dd>${escapeHtml(qr.accountNumber)}</dd>`,
      `      <dt>Chủ tài khoản</dt><dd>${escapeHtml(qr.accountName)}</dd>`,
      `      <dt>Số tiền</dt><dd>${money(qr.amountVndMinor)}</dd>`,
      `      <dt>Nội dung</dt><dd>${escapeHtml(qr.orderReference)}</dd>`,
      `    </dl>`,
      `  </section>`,
    ].join('\n')
  } else if (state.status === 'PAID_CONFIRMED' && state.payment) {
    bodySection = [
      `  <section class="pos-display-paid">`,
      `    <p class="pos-display-paid-badge">Đã thanh toán · Paid</p>`,
      `    <p>Số tiền: <strong>${money(state.payment.paidMinor)}</strong></p>`,
      state.payment.changeDueMinor > 0n
        ? `    <p>Tiền thừa: <strong>${money(state.payment.changeDueMinor)}</strong></p>`
        : '',
      `    <p>Mã giao dịch: <code>${escapeHtml(state.payment.paymentRef)}</code></p>`,
      `  </section>`,
    ]
      .filter(Boolean)
      .join('\n')
  } else if (state.status === 'THANK_YOU') {
    bodySection = `  <section class="pos-display-thankyou"><p>${escapeHtml(state.thankYouMessage ?? 'Cảm ơn quý khách!')}</p></section>`
  }

  return [
    `<article class="pos-till-display" data-till-id="${till}" data-display-path="${path}" data-display-state="${status}" data-version="${state.version}">`,
    `  <header class="pos-display-header"><h1>${shop}</h1><span class="pos-display-state">${status}</span></header>`,
    bodySection,
    `</article>`,
  ].join('\n')
}
