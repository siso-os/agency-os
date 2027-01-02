// origin: siso build. The live desk behind /pack/einvoice: it issues, looks up, adjusts and replaces tax invoices for sold orders.
// Follows Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP from 2025-06-01 (with backward-compatible parsing for legacy Circular 78 rows).
// Every invoice is one sealed row in the business's own books, so a restart loses nothing, and the order itself is locked before anything is sent.
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import { newId, type Change, type Order, type Person, type Row, type Table } from '../base/model.ts'
import { rateOf, sumOf } from '../base/order-sum.ts'
import {
  CIRCULAR_32_FROM, cancelEinvoiceViaTvan, createAdjustmentDraft, createEinvoiceDraft, createReplacementDraft,
  einvoiceFormatInForce, issueEinvoiceViaTvan, normalizeInvoiceNumber, normalizeInvoiceSeries, parseEinvoiceRecord,
  signEinvoice, syncEinvoiceStatusViaTvan, type CreateDraftOptions,
} from './einvoice.ts'
import {
  VnEinvoiceError, type EinvoiceBuyer, type EinvoiceFormCode, type EinvoiceLineInput, type EinvoicePayload,
  type EinvoiceRecord, type EinvoiceSeller, type EinvoiceSignature, type EinvoiceState, type EinvoiceWrittenAgreement,
  type TaxRegistryTransport, type TvanTransport, type VnEinvoiceErrorCode, type VnVatRate,
} from './model.ts'
import { MST_REASONS, createTaxRegistryCoordinator, validateVietnamMst } from './tax-registry.ts'

/** What the host brings. Nothing here has a stand-in: without it the desk is shut. */
export interface EinvoiceService {
  readonly seller: EinvoiceSeller
  readonly series: string
  /** Optional default invoice form code (e.g. '1' VAT, '2' Sales, '7' E-commerce). */
  readonly formCode?: EinvoiceFormCode
  /** The first number of this series that is ours to give out (1). */ readonly firstNumber?: number
  /** Seals each row of the register, so one changed by hand is found out. */ readonly sealKey: string
  readonly transport: TvanTransport
  sign(payload: EinvoicePayload): Promise<EinvoiceSignature>
  readonly registry?: TaxRegistryTransport
  /** The rate of a line nobody gave one. Left out, such a line is refused. */ readonly blankVat?: VnVatRate
  /** What a line is counted in ("cái"). */ readonly unit?: string
  /** Optional POS cash-register code when issuing an M-series invoice. */ readonly cashRegisterCode?: string
}
export interface EinvoiceDeskRoom {
  /** The sale with its channel and seller on it, as every written sale has them. */
  stamped: (order: Order) => Order
  /** Whether a sold sale of this business may be given an invoice number at all. */
  mayCarry: () => boolean
  service: EinvoiceService; box: Box
  write: (who: string, asked: Change[]) => Promise<unknown>
  recordsFor: (box: Box, who: string, shut: boolean) => Pick<World, 'all' | 'one'>
  say: (en: string, vi: string) => string
  No: new (status: number, words: string) => Error
  now?: () => number
}

export const EINVOICE_TABLE = 'einvoices'
const LIVE = new Set(['draft', 'signed', 'submitted_tvan', 'tax_authority_accepted'])
const pack = (record: EinvoiceRecord) => JSON.stringify(record, (_, value) => (typeof value === 'bigint' ? { $vnd: String(value) } : value))
const unpack = (text: string) => parseEinvoiceRecord(
  JSON.parse(text, (_, value) => (value && typeof value === 'object' && typeof value.$vnd === 'string' ? BigInt(value.$vnd) : value)),
)
/** What stands on the order once an invoice has its number. */
export const einvoiceReference = ({ payload }: Pick<EinvoiceRecord, 'payload'>) => `${payload.invoiceFormCode}${payload.invoiceSeries}/${payload.invoiceNumber}`
/** Its part of an amount for so many of all of them, half a dong up. */
const part = (amount: number, some: number, count: number) => (BigInt(amount) * BigInt(some) * 2n + BigInt(count)) / (BigInt(count) * 2n)

/** Why no invoice came of it, for a Vietnamese reader. The engine itself explains in English only. */
const STOPS_VI: Partial<Record<VnEinvoiceErrorCode, string>> = {
  INVALID_CLOCK: 'Thời điểm lập hoá đơn không hợp lệ.',
  INVALID_INPUT: 'Hãy kiểm tra lại thông tin trên hoá đơn.',
  INVALID_MONEY: 'Hãy kiểm tra lại số tiền, chiết khấu và tiền thuế.',
  INVALID_QUANTITY: 'Số lượng phải là số nguyên lớn hơn 0.',
  INVALID_INVOICE_SERIES: 'Ký hiệu hoá đơn không hợp lệ.',
  INVALID_INVOICE_NUMBER: 'Số hoá đơn phải từ 1 đến 99.999.999.',
  INVALID_VAT_RATE: 'Thuế suất GTGT không hợp lệ.',
  INVALID_BUYER_ID: 'Số định danh cá nhân, hộ chiếu hoặc mã đơn vị quan hệ ngân sách không hợp lệ.',
  EMPTY_LINES: 'Hoá đơn cần ít nhất một dòng hàng.',
  INVOICE_NOT_FOUND: 'Không tìm thấy hoá đơn điện tử.',
  DOUBLE_ISSUANCE: 'Hoá đơn đã được lập cho giao dịch này. Hãy kiểm tra sổ hoá đơn.',
  INVALID_TRANSITION: 'Chưa thể thực hiện thao tác này ở trạng thái hiện tại của hoá đơn.',
  UNSIGNED_INVOICE: 'Cần ký hoá đơn trước khi gửi.',
  ALREADY_CANCELLED: 'Hoá đơn này đã được huỷ.',
  CANCEL_PROHIBITED: 'Từ ngày 01/06/2025 theo Nghị định 70/2025 không được tự ý huỷ hoá đơn đã phát hành; hãy lập hoá đơn điều chỉnh hoặc thay thế.',
  WRITTEN_AGREEMENT_REQUIRED: 'Cần có biên bản thoả thuận bằng văn bản trước khi điều chỉnh hoặc thay thế hoá đơn theo Nghị định 70/2025.',
}
/** One line of the sale that cannot stand on an invoice, named in both languages. */
class LineError extends VnEinvoiceError {
  readonly vi: string
  constructor(code: VnEinvoiceErrorCode, en: string, vi: string) { super(code, en); this.vi = vi }
}
export const einvoiceStopVi = (error: VnEinvoiceError) => (error instanceof LineError ? error.vi : STOPS_VI[error.code]) ?? 'Chưa xử lý được hoá đơn. Hãy kiểm tra lại thông tin.'

/** The lines of an invoice, from the order's own sum. `span` says which of each line it is about: from so many to so many. */
export function einvoiceLines(order: Order, service: Pick<EinvoiceService, 'blankVat' | 'unit'>, span: (line: Order['lines'][number]) => [number, number]): EinvoiceLineInput[] {
  const sums = sumOf(order).lines
  return order.lines.flatMap((line, n): EinvoiceLineInput[] => {
    const [from, to] = span(line), sum = sums[n]!
    if (from === to) return []
    if (![line.count, from, to].every(Number.isSafeInteger)) throw new LineError('INVALID_INPUT', `"${line.words}": only whole counts can stand on a tax invoice.`, `Số lượng của “${line.words}” trên hoá đơn phải là số nguyên.`)
    const rate = rateOf(line.tax), vatRate = line.tax?.trim() ? (Number(rate) as VnVatRate) : service.blankVat
    if (vatRate === undefined) throw new LineError('INVALID_VAT_RATE', `"${line.words}" has no VAT rate.`, `“${line.words}” chưa có thuế suất GTGT.`)
    if (vatRate === 'KCT' && sum.tax) throw new LineError('INVALID_VAT_RATE', `"${line.words}" is untaxed and carries tax.`, `“${line.words}” thuộc diện không chịu thuế nhưng vẫn có tiền thuế.`)
    const quantity = BigInt(to - from), of = (amount: number) => part(amount, to, line.count) - part(amount, from, line.count)
    const net = of(sum.net), least = (net + quantity - 1n) / quantity, price = BigInt(line.price)
    const unitPriceVnd = !order.taxIn && price > least ? price : least
    return [{ ...(line.stock ? { sku: line.stock } : {}), itemName: line.words, unit: service.unit ?? 'cái', quantity, unitPriceVnd, discountVnd: unitPriceVnd * quantity - net, vatRate, vatAmountVnd: of(sum.tax) }]
  })
}

function parseBodyAgreement(raw: unknown, fallbackReason: string, fallbackAtMs: number): EinvoiceWrittenAgreement | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const obj = raw as Record<string, unknown>
  return {
    documentNo: typeof obj.documentNo === 'string' ? obj.documentNo : '',
    signedAtMs: typeof obj.signedAtMs === 'number' ? obj.signedAtMs : fallbackAtMs,
    reason: typeof obj.reason === 'string' && obj.reason.trim() ? obj.reason : fallbackReason,
    ...(typeof obj.buyerConfirmed === 'boolean' ? { buyerConfirmed: obj.buyerConfirmed } : {}),
    ...(typeof obj.noticeMethod === 'string'
      ? { noticeMethod: obj.noticeMethod as EinvoiceWrittenAgreement['noticeMethod'] }
      : {}),
  }
}

export function openEinvoiceDesk({ service, box, write, recordsFor, stamped, mayCarry, say, No, now = Date.now }: EinvoiceDeskRoom) {
  if (!service.sealKey || service.sealKey.length < 16) throw new Error('The e-invoice register needs a seal key of 16 characters or more.')
  const series = normalizeInvoiceSeries(service.series), first = service.firstNumber ?? 1
  const registry = service.registry && createTaxRegistryCoordinator(service.registry, { ttlMs: 86_400_000 })
  const seal = (text: string) => createHmac('sha256', service.sealKey).update(text).digest('hex')
  const altered = (number: string) => new No(409, say(`The e-invoice register was changed by hand at ${number}. Nothing is issued until it is put right.`, `Sổ hoá đơn điện tử đã bị sửa tay tại ${number}. Tạm dừng phát hành cho đến khi được khôi phục.`))

  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T,>(run: () => Promise<T>): Promise<T> => { const next = queue.then(run); queue = next.catch(() => {}); return next }

  function load(): EinvoiceState {
    const records: Record<string, EinvoiceRecord> = {}, activeOrderIndex: Record<string, string> = {}, idempotencyIndex: Record<string, string> = {}
    for (const row of box.all('row')) {
      if (row.table !== EINVOICE_TABLE) continue
      const text = String(row.values.record ?? ''), had = Buffer.from(String(row.values.seal ?? '')), good = Buffer.from(seal(text))
      if (had.length !== good.length || !timingSafeEqual(had, good)) throw altered(String(row.values.number ?? row.id))
      const record = unpack(text)
      if (record.invoiceId !== row.id) throw altered(row.id)
      records[row.id] = record
      idempotencyIndex[record.payload.idempotencyKey] = row.id
      if (LIVE.has(record.status)) activeOrderIndex[record.payload.orderId] = row.id
    }
    return { records, activeOrderIndex, idempotencyIndex }
  }
  /** One after the last one given out. A number that is in no row and on no order was taken away, and is not given out twice. */
  function nextNumber(state: EinvoiceState, targetSeries = series): number {
    const had = new Set(Object.values(state.records).flatMap(({ payload }) => (payload.invoiceSeries === targetSeries ? [Number(payload.invoiceNumber)] : [])))
    for (const { einvoice } of box.all('order')) { const [, theirs, number] = /^\d(\w{6})\/(\d{8})$/.exec(einvoice ?? '') ?? []; if (theirs === targetSeries) had.add(Number(number)) }
    let next = first
    while (had.has(next)) next += 1
    if ([...had].some((one) => one > next)) throw altered(`${targetSeries}/${normalizeInvoiceNumber(next)}`)
    return next
  }
  async function keep(who: string, records: EinvoiceRecord[], order?: Order) {
    const asked: Change[] = [], mark = () => ({ id: newId(), by: who, at: now() })
    if (!box.one('table', EINVOICE_TABLE)) {
      const text = (id: string, en: string, vi: string, shut?: true) => ({ id, name: say(en, vi), type: 'text' as const, ...(shut ? { seenBy: [] } : {}) })
      const table: Table = { id: EINVOICE_TABLE, name: say('E-invoices', 'Hoá đơn điện tử'), one: say('E-invoice', 'Hoá đơn điện tử'), icon: 'receipt', order: Date.now(), by: who, at: now(),
        fields: [text('number', 'Number', 'Số'), text('state', 'Status', 'Trạng thái'), text('order', 'Order', 'Đơn', true), text('record', 'Sealed record', 'Bản ghi niêm phong', true), text('seal', 'Seal', 'Niêm phong', true)],
        views: [{ id: 'all', name: say('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: ['record', 'seal'] }] }
      asked.push({ ...mark(), of: 'table', item: table.id, was: null, now: table })
    }
    for (const record of records) {
      const was = box.one('row', record.invoiceId) ?? null, text = pack(record)
      const values = { number: einvoiceReference(record), state: record.status, order: record.payload.orderId, record: text, seal: seal(text) }
      const next: Row = was ? { ...was, values: { ...was.values, ...values } } : { id: record.invoiceId, table: EINVOICE_TABLE, order: now(), by: who, at: now(), made: now(), values }
      asked.push({ ...mark(), of: 'row', item: next.id, was, now: next })
    }
    if (order) {
      // Every order written is given its channel and its seller, and a number may only be set by itself: a sale brought in without them gets them first, in the same save.
      const whole: Order = stamped(order)
      if (whole.channel !== order.channel || whole.seller !== order.seller) asked.push({ ...mark(), of: 'order', item: order.id, was: order, now: whole })
      asked.push({ ...mark(), of: 'order', item: order.id, was: whole, now: { ...whole, einvoice: einvoiceReference(records[0]!) } })
    }
    if (await write(who, asked)) throw new No(409, say('This has to wait for an owner.', 'Việc này cần chủ duyệt.'))
  }
  const shown = (record: EinvoiceRecord) => ({
    id: record.invoiceId, reference: einvoiceReference(record), order: record.payload.orderId, status: record.status,
    schemaVersion: record.payload.schemaVersion,
    xmlVersion: record.payload.xmlVersion ?? (record.payload.schemaVersion === 'CIRCULAR_32_2025' ? '2.1.0' : '2.0.1'),
    isCashRegisterPos: Boolean(record.payload.isCashRegisterPos),
    total: Number(record.payload.grandTotalVnd), tax: Number(record.payload.totalVatVnd),
    submission: record.tvanSubmissionId, code: record.taxAuthorityCode, rejected: record.rejectionReason, cancelled: record.cancellationReason,
    replaces: record.payload.replacesInvoiceId ?? null, adjusts: record.payload.adjustsInvoiceId ?? null,
    adjustment: record.payload.adjustment ?? null, writtenAgreement: record.payload.writtenAgreement ?? null, history: record.history,
  })
  const ofOrder = (state: EinvoiceState, id: string) => Object.values(state.records).filter((one) => one.payload.orderId === id).sort((a, z) => a.createdAtMs - z.createdAtMs || (a.invoiceId < z.invoiceId ? -1 : 1))
  const latest = (state: EinvoiceState, id: string) => state.records[state.activeOrderIndex[id] ?? ''] ?? ofOrder(state, id).at(-1)

  /** Signed and written down first, sent second: what is lost on the way is sent again under the same number and key. */
  async function signed(who: string, state: EinvoiceState, record: EinvoiceRecord, more: EinvoiceRecord[], order?: Order) {
    const done = signEinvoice(state, record.invoiceId, await service.sign(record.payload))
    await keep(who, [done.record, ...more], order)
    return sent(who, done.state, done.record)
  }
  async function sent(who: string, state: EinvoiceState, record: EinvoiceRecord) {
    const done = await issueEinvoiceViaTvan(state, record.invoiceId, service.transport)
    await keep(who, [done.record])
    return shown(done.record)
  }

  async function act(action: string, me: Person, body: Record<string, unknown>, shut: boolean): Promise<{ status?: number; value: unknown }> {
    const order = recordsFor(box, me.id, shut).one('order', String(body.order ?? ''))
    if (!order) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
    let state = load()
    const had = latest(state, order.id)
    if (order.einvoice && !had) throw new No(409, say('This sale carries an invoice number that is not in the register.', 'Đơn này có số hoá đơn không nằm trong sổ.'))
    if (action === 'status') {
      if (had?.status === 'submitted_tvan') { const done = await syncEinvoiceStatusViaTvan(state, had.invoiceId, service.transport); if (done.record !== had) await keep(me.id, [done.record]); state = done.state }
      return { value: { order: order.id, einvoice: order.einvoice ?? null, invoices: ofOrder(state, order.id).map(shown) } }
    }
    if (order.state !== 'over') throw new No(409, say('Only a finished sale gets a tax invoice.', 'Chỉ đơn đã hoàn tất mới được xuất hoá đơn.'))
    if (!mayCarry()) throw new No(409, say('Ask your system administrator to enable editing completed sales in the shop’s sales policy before issuing an invoice.', 'Hãy nhờ quản trị viên bật quyền sửa đơn đã bán trong chính sách bán hàng của cửa hàng trước khi xuất hoá đơn.'))
    if (order.currency !== 'VND') throw new No(422, say('A tax invoice is in dong.', 'Hoá đơn phải bằng đồng.'))
    const said = body.buyer && typeof body.buyer === 'object' ? body.buyer as Partial<EinvoiceBuyer> : {}
    const buyer: EinvoiceBuyer = {
      legalName: String(said.legalName ?? '') || order.who || 'Khách lẻ',
      mst: said.mst ? String(said.mst) : null,
      ...(said.personalId ? { personalId: String(said.personalId) } : {}),
      ...(said.passportNumber ? { passportNumber: String(said.passportNumber) } : {}),
      ...(said.nationality ? { nationality: String(said.nationality) } : {}),
      ...(said.budgetUnitCode ? { budgetUnitCode: String(said.budgetUnitCode) } : {}),
      ...(said.address || order.place ? { address: String(said.address ?? order.place) } : {}),
    }
    const reqSeries = typeof body.series === 'string' && body.series.trim() ? normalizeInvoiceSeries(body.series) : series
    const reqFormCode = typeof body.formCode === 'string' && body.formCode.trim() ? (body.formCode.trim() as EinvoiceFormCode) : service.formCode
    const draft = (lines: EinvoiceLineInput[], more: Partial<CreateDraftOptions['payloadInput']> = {}): CreateDraftOptions => {
      const invoiceNumber = nextNumber(state, reqSeries), at = now()
      return {
        invoiceId: `einv-${reqSeries}-${normalizeInvoiceNumber(invoiceNumber)}`,
        createdAtMs: at,
        payloadInput: {
          orderId: order.id,
          ...(reqFormCode ? { invoiceFormCode: reqFormCode } : {}),
          invoiceSeries: reqSeries,
          invoiceNumber,
          issuedAtMs: at,
          seller: service.seller,
          buyer,
          lines,
          ...(service.cashRegisterCode ? { cashRegisterCode: service.cashRegisterCode } : {}),
          ...more,
        },
      }
    }
    const back = (line: string, upTo = Infinity) => (order.back ?? []).slice(0, upTo).flatMap((one) => one.lines).reduce((n, one) => (one.line === line ? n + one.count : n), 0)
    const standing = () => einvoiceLines(order, service, (line) => [back(line.id), line.count])
    // Whatever was asked, an invoice that was numbered and never arrived goes first, as it was.
    if (had?.status === 'signed') return { value: await sent(me.id, state, had) }
    if (action === 'issue' && had && had.status !== 'rejected') return { value: shown(had) }
    if (!einvoiceFormatInForce(now())) throw new No(409, say('Not issued: the date precedes Vietnam mandatory e-invoice effective date (2022-07-01).', 'Chưa phát hành: ngày lập hoá đơn trước mốc hiệu lực hoá đơn điện tử bắt buộc (01/07/2022).'))
    if (action === 'issue') {
      const made = createEinvoiceDraft(state, draft(standing()))
      return { status: 201, value: await signed(me.id, made.state, made.record, [], order.einvoice ? undefined : order) }
    }
    if (!had) throw new No(409, say('This sale has no tax invoice yet.', 'Đơn này chưa có hoá đơn điện tử.'))
    // Nothing about an issued invoice moves on somebody's word: the return or the new buyer details are filed on the order first.
    const n = (order.back ?? []).findIndex((one) => one.id === body.correction), filed = order.back?.[n], fix = order.buyerFixes?.find((one) => one.id === body.correction)
    if (!filed && !fix) throw new No(409, say('File the correction on the order first: a return, or new buyer details.', 'Hãy lập điều chỉnh trên đơn trước: trả hàng hoặc sửa thông tin người mua.'))
    const correction = (filed ?? fix)!, reason = correction.why?.trim() || say('Goods returned', 'Trả hàng')
    if (ofOrder(state, order.id).some((one) => one.payload.adjustment?.correction === correction.id)) throw new No(409, say('That correction has its invoice already.', 'Điều chỉnh này đã có hoá đơn.'))
    const writtenAgreement = parseBodyAgreement(body.writtenAgreement, reason, now())
    if (action === 'adjust') {
      const lines = filed ? einvoiceLines(order, service, (line) => [back(line.id, n), back(line.id, n + 1)]) : standing()
      const made = createAdjustmentDraft(
        state,
        had.invoiceId,
        draft(lines, {
          adjustment: { direction: filed ? 'decrease' : 'information', correction: correction.id, reason },
          ...(writtenAgreement ? { writtenAgreement } : {}),
        }),
      )
      return { status: 201, value: await signed(me.id, made.state, made.adjustment, [made.original]) }
    }
    if (had.payload.adjustsInvoiceId) throw new No(409, say('An adjusted invoice is adjusted again, not replaced.', 'Hoá đơn đã điều chỉnh thì tiếp tục điều chỉnh, không thay thế.'))
    const next = draft(standing(), {
      adjustment: { direction: 'replacement', correction: correction.id, reason },
      ...(writtenAgreement ? { writtenAgreement } : {}),
    })
    // Decree 70/2025 (>= 2025-06-01) bans silent cancellation of issued invoices: replace directly from tax_authority_accepted -> replaced.
    const legacyCancelAllowed = now() < CIRCULAR_32_FROM && had.payload.issuedAtMs < CIRCULAR_32_FROM
    if (legacyCancelAllowed && had.status !== 'cancelled') {
      const gone = await cancelEinvoiceViaTvan(state, had.invoiceId, reason, service.transport)
      await keep(me.id, [gone.record])
      state = gone.state
    }
    const made = createReplacementDraft(state, had.invoiceId, next)
    return { status: 201, value: await signed(me.id, made.state, made.replacement, [made.original]) }
  }

  async function handle(method: string, path: string, me: Person, body: Record<string, unknown>, shut: boolean): Promise<{ status?: number; value: unknown } | null> {
    const action = path.slice('/pack/einvoice/'.length)
    if (method !== 'POST' || !['issue', 'lookup', 'status', 'adjust', 'replace'].includes(action)) return null
    if (!isOwner(me) || me.agent) throw new No(403, say('Only an owner issues tax invoices.', 'Chỉ chủ mới được phát hành hoá đơn.'))
    try {
      if (action !== 'lookup') return await serial(() => act(action, me, body, shut))
      const check = validateVietnamMst(String(body.mst ?? ''))
      if (!check.valid) throw new No(422, say(...MST_REASONS[check.code]))
      return { value: { mst: check.normalized, ...(registry ? await registry.lookup(check.normalized, now()) : { record: null, source: 'format' }) } }
    } catch (error) {
      if (!(error instanceof VnEinvoiceError)) throw error
      if (error.code === 'INVALID_MST_FORMAT' || error.code === 'INVALID_MST_BRANCH' || error.code === 'INVALID_MST_CHECK_DIGIT') throw new No(422, say(...MST_REASONS[error.code]))
      if (error.code === 'TVAN_TRANSPORT_ERROR') throw new No(502, say('The invoice service did not answer. The number is kept: try again.', 'Dịch vụ hoá đơn chưa trả lời. Số hoá đơn được giữ: hãy thử lại.'))
      const status = error.code === 'INVALID_TRANSITION' || error.code === 'DOUBLE_ISSUANCE' || error.code === 'CANCEL_PROHIBITED' ? 409 : 422
      throw new No(status, say(error.message, einvoiceStopVi(error)))
    }
  }
  return { handle }
}
