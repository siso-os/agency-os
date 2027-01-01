// origin: siso build. Country-neutral extension port for regional packs.
// A business's workspace plugs in a country pack via `source.countryPack` (local), `source.pack` (browser) and `serve({ countryPack })` (server)
// without naming any country or bank inside Agency OS.
import { vnBankBin, vnBankName } from '@siso-blocks/bos'
import type { BankRegion } from '../bank/region.ts'
import type { Adapter, Post } from '../deliver/carriers/adapter.ts'

export interface CountryPackSource {
  id: string
  issued: string
  effective: string
  until?: string
}

export interface TransferQrRequest {
  bankBin: string
  account: string
  amountMinor: bigint
  currency: string
  reference: string
  kind: 'receipt' | 'invoice'
}

export interface TransferQrResult {
  payload: string
  bankBin: string
  account: string
  amountMinor: bigint
  currency: string
  reference: string
  kind: 'receipt' | 'invoice'
  /** A QR string never proves payment arrived. */
  proofOfPayment: false
}

export interface TransferArrivalInput {
  expectedReference: string
  expectedAmountMinor: bigint
  currency: string
  paidAmountMinor: bigint
  bankTxnId: string
  confirmedBy: string
  arrivedAt?: number
}

export interface TransferArrivalRecord {
  reference: string
  amountMinor: bigint
  currency: string
  bankTxnId: string
  confirmedBy: string
  arrivedAt: number
  state: 'arrived' | 'reversed'
  reversedReason?: string
}

export interface AddressInput {
  line?: string
  ward?: string
  district?: string
  province?: string
}

export interface CleanedAddress {
  province?: { code: string; name: string }
  previousProvince?: string
  ward?: { code: string; name: string }
  line?: string
  needsReview: boolean
  reasons: string[]
  source: CountryPackSource
}

export interface CarrierFactoryInput {
  token: string
  clientSource?: string
  baseUrl?: string
  post: Post
}

export interface TaxLookupResult {
  status: 'ok' | 'not_found' | 'blocked' | 'unavailable'
  taxId: string
  legalName?: string
  address?: string
  reason?: string
  fetchedAt?: string
  lastKnown?: { legalName?: string; address?: string; fetchedAt: string }
}

export interface FxRateRow {
  currency: string
  buy: string | null
  transfer: string | null
  sell: string | null
  date: string
  source: string
}

export interface FxRatesResult {
  status: 'ok' | 'stale' | 'unavailable'
  date?: string
  source: string
  rates: FxRateRow[]
  reason?: string
}

export interface CarrierDef {
  readonly id: string
  readonly name: string
  readonly envToken: string
  readonly envClientSource?: string
  readonly track?: string
  readonly days?: number
}

export interface CarrierStatus {
  id: string
  name: string
  configured: boolean
  track?: string
  days: number
}

export interface BookCarrierInput {
  carrier: string
  orderId: string
  name: string
  phone?: string
  place: string
  cod?: number
  grams?: number
  note?: string
  province?: string
  ward?: string
  fromPlace?: string
  fromProvince?: string
  fromWard?: string
}

export interface BookCarrierResult {
  parcel: import('./model.ts').Parcel
  made: { code: string; fee?: number; by?: string; id?: string; label?: string }
}

export interface PackSummary {
  id: string
  name: string
  currency: string
  transferQr: boolean
  addresses: boolean
  carriers: string[]
  carrierStatus?: readonly CarrierStatus[]
  fxRates: boolean
  fxSource?: string
  taxLookup: boolean
  payroll: boolean
  payrollSources?: readonly CountryPackSource[]
  einvoice: boolean
  accountantReviewRequired?: readonly ('payroll' | 'einvoice')[]
}

export type TransferQrPrepared =
  | {
      ready: true
      payload: string
      bankBin: string
      bankName: string
      account: string
      holder: string
      amountMinor: number
      currency: string
      reference: string
      kind: 'receipt' | 'invoice'
      proofOfPayment: false
    }
  | { ready: false; reason: string }

export interface PackClient {
  readonly summary: PackSummary
  transferQr?: {
    build(input: { kind: 'receipt' | 'invoice'; order?: string; bill?: string }): Promise<TransferQrPrepared>
    arrive(input: {
      kind: 'receipt' | 'invoice'
      order?: string
      bill?: string
      bankTxnId: string
      paidAmountMinor?: number
    }): Promise<{ payment: import('./model.ts').Payment; duplicate: boolean }>
    undo(input: {
      paymentId: string
      reason: string
    }): Promise<{ reversal: import('./model.ts').Payment; duplicate: boolean } | { asked: { deed: string; words: string } }>
  }
  taxLookup?(taxId: string): Promise<TaxLookupResult>
  tidyAddress?(input: AddressInput): Promise<CleanedAddress>
  carriers?: {
    book(input: BookCarrierInput): Promise<BookCarrierResult>
  }
}

export interface CountryPack {
  readonly id: string
  readonly name: string
  readonly currency: string
  readonly bankRegion?: BankRegion
  readonly transferQr?: {
    build(input: TransferQrRequest): TransferQrResult
    confirmArrival(
      existing: readonly TransferArrivalRecord[],
      input: TransferArrivalInput,
      now?: number,
    ): { record: TransferArrivalRecord; duplicate: boolean }
    reverseArrival(
      record: TransferArrivalRecord,
      reason: string,
    ): TransferArrivalRecord
  }
  readonly addresses?: {
    readonly source: CountryPackSource
    clean(input: AddressInput): CleanedAddress
  }
  readonly carriers?: Readonly<Record<string, (input: CarrierFactoryInput) => Adapter>>
  readonly carrierDefs?: readonly CarrierDef[]
  readonly taxLookup?: {
    lookup(
      taxId: string,
      opts?: {
        kind?: 'company' | 'person'
        lastKnown?: { legalName?: string; address?: string; fetchedAt: string }
      },
    ): Promise<TaxLookupResult>
  }
  readonly fxRates?: {
    readonly source: string
    fetch(lastKnown?: readonly FxRateRow[], signal?: AbortSignal): Promise<FxRatesResult>
  }
  readonly payroll?: {
    readonly sources: readonly CountryPackSource[]
    readonly enabled?: boolean
    readonly requiresAccountantApproval?: true
    readonly approvalNotice?: { readonly en: string; readonly vi: string }
    calculate(input: never): unknown
  }
  readonly einvoice?: {
    readonly sources: readonly CountryPackSource[]
    readonly standIn: boolean
    readonly enabled?: boolean
    readonly requiresAccountantApproval?: true
    readonly approvalNotice?: { readonly en: string; readonly vi: string }
    /** Who issues, signs and files them. On without this, the desk is shut. */
    readonly service?: import('../vn-einvoice/index.ts').EinvoiceService
  }
}

export function defsOf(countryPack?: CountryPack): readonly CarrierDef[] {
  const carriers = countryPack?.carriers
  if (!carriers) return []
  if (countryPack.carrierDefs?.length) return countryPack.carrierDefs.filter(def => Object.hasOwn(carriers, def.id))
  return Object.keys(carriers).map((id) => ({
    id,
    name: id.toUpperCase(),
    envToken: `SHIP_${id.toUpperCase()}_TOKEN`,
    days: 7,
  }))
}

export function packSummary(countryPack?: CountryPack, env?: (name: string) => string | undefined): PackSummary | undefined {
  if (!countryPack) return undefined
  const accountantReviewRequired: ('payroll' | 'einvoice')[] = []
  if (countryPack.payroll) accountantReviewRequired.push('payroll')
  if (countryPack.einvoice) accountantReviewRequired.push('einvoice')
  const defs = defsOf(countryPack)
  const carrierStatus: CarrierStatus[] = defs.map((def) => ({
    id: def.id,
    name: def.name,
    configured: Boolean(env?.(def.envToken)?.trim()),
    ...(def.track ? { track: def.track } : {}),
    days: def.days ?? 7,
  }))
  return {
    id: countryPack.id,
    name: countryPack.name,
    currency: countryPack.currency,
    transferQr: Boolean(countryPack.transferQr),
    addresses: Boolean(countryPack.addresses),
    carriers: defs.map((d) => d.id),
    ...(carrierStatus.length ? { carrierStatus } : {}),
    fxRates: Boolean(countryPack.fxRates),
    ...(countryPack.fxRates?.source ? { fxSource: countryPack.fxRates.source } : {}),
    taxLookup: Boolean(countryPack.taxLookup),
    payroll: Boolean(countryPack.payroll?.enabled),
    ...(countryPack.payroll ? { payrollSources: countryPack.payroll.sources } : {}),
    einvoice: Boolean(countryPack.einvoice?.enabled),
    ...(accountantReviewRequired.length ? { accountantReviewRequired } : {}),
  }
}

export function docReference(kind: 'receipt' | 'invoice', rawDoc: string): string {
  const prefix = kind === 'receipt' ? 'POS' : 'INV'
  const cleaned = rawDoc.replace(/[^A-Za-z0-9._/-]/g, '').slice(0, 21) || 'DOC'
  // INV-1042 says already what it is.
  return kind === 'invoice' && cleaned.toUpperCase().startsWith(prefix) ? cleaned : `${prefix} ${cleaned}`.slice(0, 25)
}

/** Building a transfer code never records an arrival. Only the server can do that. */
export function prepareTransferQr(
  qr: NonNullable<CountryPack['transferQr']>, house: Pick<import('./model.ts').House, 'name' | 'payto'>,
  kind: 'receipt' | 'invoice', docCode: string, owes: number, currency: string,
): TransferQrPrepared {
  const payto = house.payto
  if (!payto || payto === 'cash' || !payto.number?.trim() || !payto.bank?.trim()) return { ready: false, reason: 'no_bank_account' }
  const bin = vnBankBin(payto.bank)
  if (!bin) return { ready: false, reason: 'unknown_bank' }
  if (owes <= 0) return { ready: false, reason: 'already_paid' }
  try {
    const built = qr.build({
      bankBin: bin, account: payto.number.trim(), amountMinor: BigInt(owes),
      currency, reference: docReference(kind, docCode), kind,
    })
    return {
      ready: true, payload: built.payload, bankBin: built.bankBin, bankName: vnBankName(bin) ?? payto.bank.trim(),
      account: built.account, holder: payto.holder?.trim() || house.name, amountMinor: Number(built.amountMinor),
      currency: built.currency, reference: built.reference, kind: built.kind, proofOfPayment: false,
    }
  } catch (err) {
    return { ready: false, reason: err instanceof Error ? err.message : 'qr_unavailable' }
  }
}
