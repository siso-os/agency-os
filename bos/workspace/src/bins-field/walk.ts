// origin: siso build. Walk-test fixtures for Warehouse bins and Pre-delivery site-readiness photo gate. Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { binsField } from './kinds.ts'

export const walk: WalkFor<typeof binsField> = {
  warehouseBin: ({ base }) => [
    { ...base, id: 'wb1', warehouse: 'main', code: 'A-01-01-01', zone: 'A', aisle: '01', shelf: '01', binSlot: '01', capacity: 100, active: true },
  ],
  binPlacement: ({ base }) => [
    { ...base, id: 'bp1', warehouse: 'main', binCode: 'A-01-01-01', sku: 'TEA-01', qty: 4 },
  ],
  siteReadiness: ({ base, ann, mark }) => [
    {
      ...base,
      id: 'sr1',
      orderId: 'o',
      inspector: ann,
      siteAddress: mark('siteready.address'),
      dimensionsVerified: true,
      accessClear: true,
      utilitiesReady: true,
      customerConfirmed: true,
      photos: [
        {
          url: 'https://cdn.example.com/site/sr1.jpg',
          sha256: 'a'.repeat(64),
          caption: mark('siteready.caption'),
          takenAt: '2026-01-01T10:00:00.000Z',
        },
      ],
    },
  ],
}
