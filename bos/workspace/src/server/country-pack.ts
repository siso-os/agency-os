// origin: siso build. Country-neutral server door for an optional mounted CountryPack.
// Nothing here names any country, bank or statutory rule; when no pack is mounted, or it is of another country than the house, every door stays closed (404).
import type { Box } from '../base/box.ts'
import {
  defsOf, docReference, packSummary, prepareTransferQr,
  type AddressInput, type CountryPack, type TransferArrivalRecord,
} from '../base/country-pack.ts'
import { newId, type Change, type Parcel, type Payment, type Person } from '../base/model.ts'
import { collection } from '../deliver/collection.ts'
import type { Ask, Made, Post } from '../deliver/carriers/adapter.ts'
import { isAlive, numberOf } from '../deliver/parcel.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { billParts, billSum } from '../base/bill-sum.ts'
import { editsSales, isBought, returned, salesChannelOf, sellerOf, sumOf } from '../order-rules/api.ts'
import { billsAfter, kindOf, potFor, standingIn, tillOf, transferOn } from '../order-rules/pay.ts'
import { reasoned } from '../proof/reasons.ts'
import { isOwner, type World } from '../base/line.ts'
import { ShadowSyncError, assertValidLocalDay, dayOfBooks, writeLedger, type DayRules } from '../shadow-sync/index.ts'
import { flowsOf, levelOf, tidy } from '../stock/stock.ts'
import { pathOf } from '../stock/shelf.ts'
import { openEinvoiceDesk } from '../vn-einvoice/index.ts'
import { insteadIn } from '../money/moved.ts'

export { packSummary }

const QR_KEY_PREFIX = 'transfer-qr:'

function parseAddressParts(place: string, explicitProvince?: string, explicitWard?: string): { line: string; province: string; ward: string } {
  const parts = place.split(',').map((s) => s.trim()).filter(Boolean)
  const province = explicitProvince?.trim() || (parts.length >= 2 ? parts.at(-1)! : '')
  const ward = explicitWard?.trim() || (parts.length >= 3 ? parts.slice(-2, -1).join(':') : parts.length === 2 ? parts[0]! : '')
  const line = parts.length >= 3 ? parts.slice(0, -2).join(', ') : parts[0] ?? place.trim()
  return { line: line || place.trim(), province, ward }
}

function isTargetMatch(payment: Payment, order?: string, bill?: string): boolean {
  if (order && payment.order === order) return true
  if (bill && payment.bill === bill) return true
  return false
}

export interface CountryPackRoom {
  countryPack?: CountryPack
  box: Box
  write: (who: string, asked: Change[]) => Promise<{ deed: string; message: string } | null>
  recordsFor: (box: Box, who: string, shut: boolean) => Pick<World, 'all' | 'one'>
  say: (en: string, vi: string) => string
  No: new (status: number, words: string) => Error
  env?: (name: string) => string | undefined
  fetch?: typeof fetch
  now?: () => number
}

export function openCountryPack({ countryPack: given, box, write, recordsFor, say, No, env, fetch: way, now = Date.now }: CountryPackRoom) {
  /** The pack of a country is on in a house that keeps its books in that country's money, and in no other: it follows the settings, without a restart. */
  const mounted = () => (given && box.one('house', 'house')?.currency === given.currency ? given : undefined)
  const summary = () => packSummary(mounted(), env)
  box.regional = summary
  const carrierPost: Post = async (url, init) => {
    const fn = way ?? globalThis.fetch
    return fn(url, {
      method: init.method,
      headers: init.headers,
      ...(init.body === undefined ? {} : { body: init.body }),
      signal: init.signal,
    })
  }
  // On without a service stays shut: a stand-in would hand out invoices nobody filed.
  const service = given?.einvoice?.enabled ? given.einvoice.service : undefined
  const einvoices = service && openEinvoiceDesk({ service, box, write, recordsFor, stamped: (order) => ({ ...order, channel: salesChannelOf(order), seller: sellerOf(order) }), mayCarry: () => editsSales(box.one('house', 'house')), say, No, now })
  const dayRules: DayRules = {
    dayKey, isBought, sumOf, returned, standing: standingIn,
    instead: (pay) => !!insteadIn(box)(pay),
    billSum: (bill) => ({ all: billSum(bill).all, off: billParts(bill)?.off ?? 0 }),
    levelAt(table, row, day) {
      const today = dayKey(now()), level = levelOf(box, table, row), { gone } = flowsOf(box, table, row, today)
      if (level === undefined || dayKey(row.at) > day) return undefined
      // A number typed in once has no day of its own: what moved since then is taken back off it.
      if (!row.lots && typeof row.values[table.stock!.field] === 'number') return tidy(gone.reduce((n, one) => (one.seen > day ? n - one.n : n), level))
      return pathOf(box, table, row, today, Math.round((dayAt(today) - dayAt(day)) / 86_400_000), { level, gone })?.path.find((one) => one.day === day)?.n
    },
  }
  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T,>(run: () => Promise<T>): Promise<T> => {
    const next = queue.then(run)
    queue = next.catch(() => {})
    return next
  }

  function arrivalRecords(): { records: TransferArrivalRecord[]; reversedIds: Set<string> } {
    const all = box.all('payment')
    const reversedBy = new Map<string, Payment>()
    for (const one of all) if (one.turns) reversedBy.set(one.turns, one)
    const records: TransferArrivalRecord[] = []
    for (const one of all) {
      if (one.dir !== 'in' || !one.key?.startsWith(QR_KEY_PREFIX)) continue
      const rev = reversedBy.get(one.id)
      records.push({
        reference: one.why ?? 'transfer',
        amountMinor: BigInt(one.amount),
        currency: one.currency,
        bankTxnId: one.key.slice(QR_KEY_PREFIX.length),
        confirmedBy: one.by,
        arrivedAt: one.at,
        state: rev ? 'reversed' : 'arrived',
        ...(rev?.why ? { reversedReason: rev.why } : {}),
      })
    }
    return { records, reversedIds: new Set(reversedBy.keys()) }
  }

  async function handle(
    method: string,
    path: string,
    me: Person,
    body: Record<string, unknown>,
    shut: boolean,
  ): Promise<{ status?: number; value: unknown } | null> {
    if (!path.startsWith('/pack/')) return null
    const countryPack = mounted()
    if (!countryPack) throw new No(404, say('No regional pack is active.', 'Không có gói khu vực nào đang bật.'))

    if (method === 'GET' && path === '/pack/status') {
      return { value: summary() }
    }

    if (method === 'POST' && path === '/pack/carriers/book') {
      const carrierId = typeof body.carrier === 'string' ? body.carrier.trim() : ''
      const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : ''
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      const place = typeof body.place === 'string' ? body.place.trim() : ''
      const note = typeof body.note === 'string' ? body.note.trim() : ''
      const grams = typeof body.grams === 'number' && Number.isFinite(body.grams) && body.grams > 0 ? Math.round(body.grams) : 500
      const wantedCod = typeof body.cod === 'number' && Number.isSafeInteger(body.cod) ? body.cod : undefined
      const factory = countryPack.carriers?.[carrierId]
      const def = defsOf(countryPack).find((d) => d.id === carrierId)
      if (!factory || !def) throw new No(404, say('Unknown regional carrier.', 'Không tìm thấy đơn vị vận chuyển này.'))
      if (!orderId || !name || !place) throw new No(400, say('Order, recipient name and address are required.', 'Cần có đơn hàng, tên người nhận và địa chỉ.'))

      const token = env?.(def.envToken)?.trim()
      if (!token) {
        throw new No(
          422,
          say(
            `${def.name} API key is not configured on this server. Set ${def.envToken} to book parcels directly.`,
            `Chưa cấu hình khoá API cho ${def.name} trên máy chủ. Hãy đặt ${def.envToken} để tạo vận đơn trực tiếp.`,
          ),
        )
      }

      return serial(async () => {
        const here = recordsFor(box, me.id, shut)
        const order = here.one('order', orderId)
        if (!order) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
        if (order.state === 'cancelled' || order.state === 'draft') {
          throw new No(409, say('This order cannot be shipped right now.', 'Đơn này hiện không thể tạo vận đơn.'))
        }
        const existingParcels = box.all('parcel').filter((p) => p.order === orderId).sort((a, z) => a.at - z.at)
        if (existingParcels.some(isAlive)) {
          throw new No(409, say('This order already has an active parcel.', 'Đơn này đã có vận đơn đang chạy.'))
        }

        const owes = tillOf(box).order(order).owes
        const due = collection(order, owes, wantedCod)
        if (due.stop) throw new No(400, say('Invalid cash-on-delivery amount.', 'Số tiền thu hộ không hợp lệ.'))

        const house = box.one('house', 'house')!
        const parcelNo = numberOf(order, existingParcels)
        const toParts = parseAddressParts(
          place,
          typeof body.province === 'string' ? body.province : undefined,
          typeof body.ward === 'string' ? body.ward : undefined,
        )
        const fromAddress = (typeof body.fromPlace === 'string' && body.fromPlace.trim()) || house.head?.split('\n')[0]?.trim() || house.name
        const fromParts = parseAddressParts(
          fromAddress,
          (typeof body.fromProvince === 'string' ? body.fromProvince : undefined) ?? env?.('SHIP_FROM_PROVINCE'),
          (typeof body.fromWard === 'string' ? body.fromWard : undefined) ?? env?.('SHIP_FROM_WARD'),
        )

        const ask: Ask = {
          number: parcelNo,
          currency: order.currency,
          grams,
          cod: due.cod,
          worth: Math.max(due.cod, sumOf(order).all),
          theyPay: due.buyerFee > 0,
          ...(note ? { note } : {}),
          from: {
            name: house.name,
            phone: env?.('SHIP_FROM_PHONE')?.trim() ?? '',
            place: fromParts.line,
            ...(fromParts.province ? { city: fromParts.province } : {}),
            ...(fromParts.ward ? { code: fromParts.ward } : {}),
          },
          to: {
            name,
            ...(phone ? { phone } : {}),
            place: toParts.line,
            ...(toParts.province ? { city: toParts.province } : {}),
            ...(toParts.ward ? { code: toParts.ward } : {}),
          },
          lines: order.lines.map((l) => ({ words: l.words, count: l.count })),
        }

        const clientSource = def.envClientSource ? env?.(def.envClientSource)?.trim() : undefined
        const rawBaseUrl = typeof body.baseUrl === 'string' && body.baseUrl.trim() ? body.baseUrl.trim() : undefined
        let adapter: ReturnType<typeof factory>
        try {
          adapter = factory({
            token,
            ...(clientSource ? { clientSource } : {}),
            ...(rawBaseUrl ? { baseUrl: rawBaseUrl } : {}),
            post: carrierPost,
          })
        } catch (err) {
          throw new No(400, err instanceof Error ? err.message : say('Invalid carrier configuration.', 'Cấu hình đơn vị vận chuyển không hợp lệ.'))
        }

        let made: Made | undefined
        try {
          made = await adapter.find(parcelNo)
        } catch {
          // Carriers without partner-order lookup (e.g. Viettel Post) refuse find(); proceed to make().
          made = undefined
        }
        if (!made) {
          try {
            made = await adapter.make(ask)
          } catch (err) {
            const msg = err instanceof Error ? err.message : say('Carrier booking failed.', 'Tạo vận đơn thất bại.')
            throw new No(502, msg)
          }
        }

        const at = now()
        const parcel: Parcel = {
          id: newId(),
          order: order.id,
          number: parcelNo,
          carrier: def.id,
          code: made.code,
          state: 'made',
          steps: [{ id: newId(), to: 'made', on: dayKey(at), from: 'carrier', by: me.id, at }],
          to: { name, ...(phone ? { phone } : {}), place },
          cod: due.cod,
          buyerFee: due.buyerFee,
          currency: order.currency,
          ...(made.fee !== undefined ? { fee: made.fee } : {}),
          grams,
          ...(note ? { note } : {}),
          by: me.id,
          at,
        }
        const waits = await write(me.id, [
          { id: newId(), of: 'parcel', item: parcel.id, was: null, now: parcel, by: me.id, at },
        ])
        if (waits) return { status: 202, value: { asked: { deed: waits.deed, words: waits.message } } }
        return { value: { parcel, made } }
      })
    }

    if (method === 'POST' && path === '/pack/transfer-qr/build') {
      if (!countryPack.transferQr) throw new No(404, say('Transfer QR is not enabled.', 'Chưa bật mã QR chuyển khoản.'))
      const kind = body.kind === 'receipt' || body.kind === 'invoice' ? body.kind : undefined
      const order = typeof body.order === 'string' && body.order ? body.order : undefined
      const bill = typeof body.bill === 'string' && body.bill ? body.bill : undefined
      if (!kind || (!order && !bill)) throw new No(400, say('Expected receipt or invoice target.', 'Thiếu biên lai hoặc hoá đơn.'))
      const here = recordsFor(box, me.id, shut)
      const pot = potFor(here, { ...(order ? { order } : {}), ...(bill ? { bill } : {}) })
      const paper = kind === 'invoice' ? here.one('bill', bill) : undefined
      if (!pot || (kind === 'invoice' && bill && !paper)) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
      const house = box.one('house', 'house')!
      const asked = transferOn(pot, paper)
      return { value: prepareTransferQr(countryPack.transferQr, house, kind, asked.number ?? order ?? bill ?? 'DOC', asked.owes, pot.currency) }
    }

    if (method === 'POST' && path === '/pack/transfer-qr/arrive') {
      if (!countryPack.transferQr) throw new No(404, say('Transfer QR is not enabled.', 'Chưa bật mã QR chuyển khoản.'))
      const kind = body.kind === 'receipt' || body.kind === 'invoice' ? body.kind : undefined
      const order = typeof body.order === 'string' && body.order ? body.order : undefined
      const bill = typeof body.bill === 'string' && body.bill ? body.bill : undefined
      const bankTxnId = typeof body.bankTxnId === 'string' ? body.bankTxnId.trim() : ''
      const paidAmountMinor = typeof body.paidAmountMinor === 'number' && Number.isSafeInteger(body.paidAmountMinor) ? body.paidAmountMinor : undefined
      if (!kind || (!order && !bill)) throw new No(400, say('Expected receipt or invoice target.', 'Thiếu biên lai hoặc hoá đơn.'))
      if (!bankTxnId || bankTxnId.length > 120) throw new No(400, say('Enter the bank transaction reference.', 'Hãy nhập mã giao dịch ngân hàng.'))

      return serial(async () => {
        const here = recordsFor(box, me.id, shut)
        const pot = potFor(here, { ...(order ? { order } : {}), ...(bill ? { bill } : {}) })
        const paper = kind === 'invoice' ? here.one('bill', bill) : undefined
        if (!pot || (kind === 'invoice' && bill && !paper)) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
        const asked = transferOn(pot, paper)
        const key = `${QR_KEY_PREFIX}${bankTxnId}`
        const { records, reversedIds } = arrivalRecords()
        const existingByKey = box.all('payment').find((p) => p.dir === 'in' && p.key === key)
        if (existingByKey) {
          if (reversedIds.has(existingByKey.id)) {
            throw new No(409, say('That bank reference was undone; enter a new bank reference.', 'Mã giao dịch này đã được hoàn tác; hãy nhập mã giao dịch mới.'))
          }
          // One transfer is for one invoice: its number does not pay another one of the same order.
          const matchesTarget = paper ? existingByKey.bill === paper.id : isTargetMatch(existingByKey, pot.order?.id ?? order, bill ?? pot.bills[0]?.id)
          const matchesAmount = paidAmountMinor === undefined || existingByKey.amount === paidAmountMinor
          if (matchesTarget && matchesAmount) {
            return { value: { payment: existingByKey, duplicate: true } }
          }
          throw new No(409, say('That bank reference is already booked for another transfer.', 'Mã giao dịch ngân hàng này đã được ghi nhận cho khoản khác.'))
        }

        if (asked.owes <= 0) {
          throw new No(409, say('Nothing left to pay.', 'Khoản này đã thanh toán đủ.'))
        }

        const amount = paidAmountMinor ?? asked.owes
        const expectedReference = docReference(kind, asked.number ?? order ?? bill ?? 'DOC')
        const at = now()
        try {
          countryPack.transferQr!.confirmArrival(
            records,
            {
              expectedReference,
              expectedAmountMinor: BigInt(asked.owes),
              currency: pot.currency,
              paidAmountMinor: BigInt(amount),
              bankTxnId,
              confirmedBy: me.id,
              arrivedAt: at,
            },
            at,
          )
        } catch (err) {
          throw new No(400, err instanceof Error ? err.message : say('Transfer could not be confirmed.', 'Không thể xác nhận chuyển khoản.'))
        }

        const payment: Payment = {
          id: newId(),
          key,
          dir: 'in',
          way: 'transfer',
          for: kindOf(pot, amount),
          amount,
          currency: pot.currency,
          ...(pot.order ? { order: pot.order.id } : {}),
          ...(bill ?? pot.bills.at(-1)?.id ? { bill: bill ?? pot.bills.at(-1)!.id } : {}),
          why: expectedReference,
          by: me.id,
          at,
        }

        const day = dayKey(at)
        const after = potFor(
          {
            all: ((of) => (of === 'payment' ? [...box.all('payment'), payment] : box.all(of))) as Box['all'],
            one: ((of, id) => (of === 'payment' && id === payment.id ? payment : box.one(of, id))) as Box['one'],
          },
          { ...(pot.order ? { order: pot.order.id } : {}), ...(payment.bill ? { bill: payment.bill } : {}) },
        )!
        const changes: Change[] = [
          { id: newId(), of: 'payment', item: payment.id, was: null, now: payment, by: me.id, at },
          ...billsAfter(pot, after).map(({ bill: target, state }): Change => ({
            id: newId(),
            of: 'bill',
            item: target.id,
            was: target,
            now: { ...target, state, paid: state === 'paid' ? day : undefined },
            by: me.id,
            at,
          })),
        ]

        const waits = await write(me.id, changes)
        if (waits) return { status: 202, value: { asked: { deed: waits.deed, words: waits.message } } }
        return { value: { payment, duplicate: false } }
      })
    }

    if (method === 'POST' && path === '/pack/transfer-qr/undo') {
      if (!countryPack.transferQr) throw new No(404, say('Transfer QR is not enabled.', 'Chưa bật mã QR chuyển khoản.'))
      const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : ''
      const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
      if (!paymentId) throw new No(400, say('Payment ID is required.', 'Thiếu mã thanh toán.'))
      if (!reason) throw new No(400, say('A reason is required to undo.', 'Cần nhập lý do hoàn tác.'))

      return serial(async () => {
        const here = recordsFor(box, me.id, shut)
        const original = here.one('payment', paymentId)
        if (!original || original.dir !== 'in' || !original.key?.startsWith(QR_KEY_PREFIX)) {
          throw new No(404, say('Transfer payment not found.', 'Không tìm thấy khoản chuyển khoản.'))
        }
        const existingRev = box.all('payment').find((p) => p.turns === original.id)
        if (existingRev) {
          return { value: { reversal: existingRev, duplicate: true } }
        }
        try {
          countryPack.transferQr!.reverseArrival(
            {
              reference: original.why ?? 'transfer',
              amountMinor: BigInt(original.amount),
              currency: original.currency,
              bankTxnId: original.key.slice(QR_KEY_PREFIX.length),
              confirmedBy: original.by,
              arrivedAt: original.at,
              state: 'arrived',
            },
            reason,
          )
        } catch (err) {
          throw new No(400, err instanceof Error ? err.message : say('Cannot undo transfer.', 'Không thể hoàn tác khoản chuyển khoản.'))
        }

        const pot = potFor(box, original)
        if (!pot) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
        const at = now()
        const reversal: Payment = {
          id: newId(),
          dir: 'back',
          way: original.way,
          for: original.for,
          amount: original.amount,
          currency: original.currency,
          ...(original.order ? { order: original.order } : {}),
          ...(original.bill ? { bill: original.bill } : {}),
          turns: original.id,
          ...(reasoned(box.one('house', 'house'), reason) ?? { why: reason }),
          by: me.id,
          at,
        }
        const after = potFor(
          {
            all: ((of) => (of === 'payment' ? [...box.all('payment'), reversal] : box.all(of))) as Box['all'],
            one: ((of, id) => (of === 'payment' && id === reversal.id ? reversal : box.one(of, id))) as Box['one'],
          },
          original,
        )!
        const changes: Change[] = [
          { id: newId(), of: 'payment', item: reversal.id, was: null, now: reversal, by: me.id, at },
          ...billsAfter(pot, after).map(({ bill: target, state }): Change => ({
            id: newId(),
            of: 'bill',
            item: target.id,
            was: target,
            now: { ...target, state, paid: state === 'paid' ? dayKey(at) : undefined },
            by: me.id,
            at,
          })),
        ]
        const waits = await write(me.id, changes)
        if (waits) return { status: 202, value: { asked: { deed: waits.deed, words: waits.message } } }
        return { value: { reversal, duplicate: false } }
      })
    }

    if (method === 'POST' && path === '/pack/tax/lookup') {
      if (!countryPack.taxLookup) throw new No(404, say('Tax lookup is off.', 'Tra cứu mã số thuế đang tắt.'))
      if (!isOwner(me)) throw new No(403, say('Only an owner can look up the business.', 'Chỉ chủ sở hữu có thể tra cứu doanh nghiệp.'))
      const taxId = typeof body.taxId === 'string' ? body.taxId.trim() : ''
      if (!taxId || taxId.length > 32) throw new No(400, say('Check the tax number.', 'Kiểm tra mã số thuế.'))
      return { value: await countryPack.taxLookup.lookup(taxId, { kind: 'company' }) }
    }

    if (method === 'POST' && path === '/pack/address/tidy') {
      if (!countryPack.addresses) throw new No(404, say('Address tidying is not enabled.', 'Chưa bật chuẩn hoá địa chỉ.'))
      const input: AddressInput = {
        ...(typeof body.line === 'string' ? { line: body.line } : {}),
        ...(typeof body.ward === 'string' ? { ward: body.ward } : {}),
        ...(typeof body.district === 'string' ? { district: body.district } : {}),
        ...(typeof body.province === 'string' ? { province: body.province } : {}),
      }
      return { value: countryPack.addresses.clean(input) }
    }

    if (path === '/pack/payroll' || path.startsWith('/pack/payroll/')) {
      if (!countryPack.payroll?.enabled) {
        throw new No(
          403,
          say(
            'Regional payroll is off and requires an accountant sign-off before enabling.',
            'Tính lương theo khu vực đang tắt và cần kế toán xác nhận trước khi bật.',
          ),
        )
      }
    }

    if (method === 'GET' && path.startsWith('/pack/figures/')) {
      if (!isOwner(me) || shut) throw new No(403, say('Only an owner sees the figures of a day.', 'Chỉ chủ cửa hàng xem được số liệu của ngày.'))
      try {
        const day = assertValidLocalDay(path.slice('/pack/figures/'.length))
        // Half a day would match half a day, and say nothing about the whole one.
        if (day >= dayKey(now())) throw new No(409, say('That day is not over yet.', 'Ngày đó chưa kết thúc.'))
        return { value: JSON.parse(writeLedger(dayOfBooks(box, dayRules, day))) as unknown }
      } catch (error) {
        if (error instanceof ShadowSyncError) throw new No(422, error.message)
        throw error
      }
    }

    if (path === '/pack/einvoice' || path.startsWith('/pack/einvoice/')) {
      if (!countryPack.einvoice?.enabled) {
        throw new No(
          403,
          say(
            'Regional e-invoice is off and requires an accountant sign-off before enabling.',
            'Hoá đơn điện tử đang tắt và cần kế toán xác nhận trước khi bật.',
          ),
        )
      }
      if (!einvoices) throw new No(503, say('E-invoice is on, but no invoice service is connected.', 'Hoá đơn điện tử đã bật nhưng chưa kết nối dịch vụ hoá đơn.'))
      const answered = await einvoices.handle(method, path, me, body, shut)
      if (answered) return answered
    }

    throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
  }

  return { summary, handle, standingTransferPayments: (entries: Payment[]) => standingIn(entries).filter((p) => p.dir === 'in' && p.key?.startsWith(QR_KEY_PREFIX)) }
}
