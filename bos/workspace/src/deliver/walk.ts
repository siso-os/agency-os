// origin: siso build. Walk-test fixtures for Deliveries (`parcel`, `report`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { deliver } from './kinds.ts'

export const walk: WalkFor<typeof deliver> = {
  parcel: ({ base, ann, COST, mark }) => [{ ...base, id: 'pc', order: 'o', number: mark('parcel'), carrier: 'own', state: 'made', steps: [{ id: 's', to: 'made', on: '2026-01-01', from: 'hand', by: ann, at: 1 }], to: { name: mark('parcel.name') }, cod: COST, currency: 'GBP' }],
  report: ({ base, COST, mark }) => [{ ...base, id: 'rp', of: 'carrier', from: 'own', file: mark('report'), mark: 'x', on: '2026-01-01', currency: 'GBP', lines: [{ row: 2, name: mark('report.line'), cents: COST, is: 'unknown' }] }],
  codBatch: ({ base, COST, mark }) => [{ ...base, id: 'cb', batchRef: 'BATCH-1', carrier: 'own', currency: 'GBP', settledAt: '2026-01-01', lines: [{ row: 1, carrier: 'own', trackingCode: 'TRK-001', expectedMinor: COST, remittedMinor: COST, shippingFeeMinor: 0, returnFeeMinor: 0, deltaMinor: 0, settledAt: '2026-01-01', batchRef: 'BATCH-1', state: 'matched', why: mark('codBatch.why') }], expectedTotalMinor: COST, remittedTotalMinor: COST, shippingFeeTotalMinor: 0, returnFeeTotalMinor: 0, deltaTotalMinor: 0 }],
  codDispute: ({ base, ann, COST, mark }) => [{ ...base, id: 'cd', key: 'parcel:pc', carrier: 'own', trackingCode: 'TRK-001', parcelId: 'pc', orderId: 'o', discrepancy: 'short_remit', deltaMinor: -COST, currency: 'GBP', status: 'disputed', reason: mark('codDispute.reason'), history: [{ status: 'disputed', reason: mark('codDispute.history'), by: ann, at: 1 }] }],
  vehicle: ({ base, ann, mark }) => [{ ...base, id: 'vh', plate: '29H-10001', name: mark('vehicle.name'), kind: 'van', driver: ann, startKm: 1000, state: 'active', papers: [{ id: 'p1', kind: 'insurance', expires: '2027-01-01', by: ann, at: 1 }] }],
  fleetTrip: ({ base, ann, mark }) => [{ ...base, id: 'ft', number: mark('trip'), vehicle: 'vh', driver: ann, on: '2026-01-01', state: 'planned', stops: [{ id: 'st1', seq: 1, place: mark('trip.place'), state: 'waiting' }] }],
  fleetCost: ({ base, COST, mark }) => [{ ...base, id: 'fc', vehicle: 'vh', kind: 'repair', on: '2026-01-01', cents: COST, currency: 'GBP', note: mark('cost.note'), state: 'waiting' }],
}
