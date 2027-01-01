// @vitest-environment jsdom
// Verify ONE Vietnamese bank resolver (`vnBankBin`) handles names, short names, diacritics, SWIFT/BIC,
// and 6-digit BINs across printed papers, buy-for-sale QR preview, evening pay page, country-pack QR,
// and shows "Không nhận ra ngân hàng, mã QR sẽ không hiện" on unknown banks in settings.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { readEmvPayload, vietnamBankList, vnBankBin, vnBankName } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { prepareTransferQr } from '../workspace/src/base/country-pack.ts'
import type { Bill, Order } from '../workspace/src/base/model.ts'
import { claimPage } from '../workspace/src/evening/pay-page.ts'
import { transferQrPreview } from '../workspace/src/orders/buy-for-sale.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import type { Block, Sheet } from '../workspace/src/print/sheet.ts'
import { OurAccount } from '../workspace/src/proof/payee.tsx'
import { BoxContext } from '../workspace/src/base/box.ts'

const NOW = Date.parse('2026-12-24T10:00:00Z')

const qrIn = (sheet: Sheet) => sheet.blocks.find((one): one is Extract<Block, { is: 'qr' }> => one.is === 'qr')

describe('vnBankBin single resolver across papers, screens, pay page, and settings', () => {
  it('resolves all 54 NAPAS participants, Vietnamese names, short names, and 8/11-char SWIFT codes', () => {
    expect(new Set(vietnamBankList.map((b) => b.bin)).size).toBe(54)
    for (const { bin, name } of vietnamBankList) {
      expect(bin).toMatch(/^\d{6}$/)
      expect(vnBankBin(bin)).toBe(bin)
      expect(vnBankBin(name)).toBe(bin)
      expect(vnBankName(bin)).toBe(name)
    }
    const cases: Record<string, string> = {
      VCB: '970436',
      Vietcombank: '970436',
      'Ngân hàng TMCP Ngoại thương Việt Nam': '970436',
      BFTVVNVX: '970436',
      bftvvnvxxxx: '970436',
      CTG: '970415',
      ICBVVNVX: '970415',
      TCB: '970407',
      'Kỹ Thương': '970407',
      VTCBVNVX: '970407',
      MB: '970422',
      'MB Bank': '970422',
      'Quân Đội': '970422',
      BIDV: '970418',
      'Ngân hàng BIDV': '970418',
      Agribank: '970405',
      VBAAVNVX: '970405',
      ACB: '970416',
      ASCBVNVX: '970416',
      Vikki: '970406',
      EACBVNVX: '970406',
      DAB: '970406',
      'I.B.K-HCM': '970456',
      IBKHN: '970455',
    }
    for (const [input, expected] of Object.entries(cases)) {
      expect(vnBankBin(input), input).toBe(expected)
    }
    for (const bad of ['', '   ', 'unknown', 'IBK', 'IBK Bank', '9704', '1234567', null, undefined]) {
      expect(vnBankBin(bad), String(bad)).toBeNull()
    }
  })

  it('builds VietQR on buy-for-sale screen, bill paper, and evening pay page from short names and SWIFT', () => {
    setLocale('vi')
    for (const bank of ['VCB', 'Vietcombank', 'BFTVVNVX', '970436']) {
      const start = bare({ currency: 'VND', lang: 'vi', payto: { holder: 'CHU MAU', bank, number: '0071001234567' } })
      const house = start.house![0]!
      const bill: Bill = {
        id: 'b-1', way: 'in', number: 'HD-001', who: 'Khách', lines: [{ id: 'l1', words: 'Đèn', count: 1, price: 500_000 }],
        tax: '0', currency: 'VND', sent: '2026-12-31', due: '2027-01-10', state: 'sent', by: house.me, at: NOW,
      }
      const order: Order = {
        id: 'o-1', number: 'DH-001', who: 'Khách', currency: 'VND', state: 'confirmed', steps: [], by: house.me, at: NOW,
        lines: [{ id: 'l1', words: 'Đèn', count: 1, price: 500_000, tax: '0' }],
        evening: { id: 'ev-1', until: NOW + 3_600_000 },
      }
      const held = { ...start, bill: [bill], order: [order] }
      const box = new Box(memorySource(), held)

      const preview = transferQrPreview(box, house, 'Khách', 500_000, 'VND')
      expect(preview, bank).not.toBeNull()
      expect(preview!.payload).toContain('970436')

      const sheet = paperOf(box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!
      const qr = qrIn(sheet)
      expect(qr, bank).toBeDefined()
      expect(readEmvPayload(qr!.payload)['38']).toContain('970436')
      expect((qr!.lines ?? []).join(' ')).toContain('Vietcombank')

      const claim = claimPage(house, order, { entries: [], owes: 500_000 }, { scan: { bin: bank, account: '0071001234567', name: 'CHU MAU' } }, NOW)
      expect(claim.more, bank).toContain('<svg')

      const prepared = prepareTransferQr(
        {
          build: (req) => ({ payload: `BIN:${req.bankBin}`, bankBin: req.bankBin, account: req.account, amountMinor: req.amountMinor, currency: 'VND', reference: req.reference, kind: req.kind, proofOfPayment: false }),
          confirmArrival: () => { throw new Error('unused') },
          reverseArrival: () => { throw new Error('unused') },
        },
        house, 'invoice', 'HD-001', 500_000, 'VND',
      )
      expect(prepared.ready, bank).toBe(true)
      if (prepared.ready) {
        expect(prepared.bankBin).toBe('970436')
        expect(prepared.bankName).toBe('Vietcombank')
      }
    }
  })

  it('omits QR and returns unknown_bank when the bank is unrecognized, and warns in Vietnamese on the settings form', () => {
    setLocale('vi')
    const start = bare({ currency: 'VND', lang: 'vi', payto: { holder: 'CHU MAU', bank: 'Ngân hàng lạ XYZ', number: '0071001234567' } })
    const house = start.house![0]!
    const bill: Bill = {
      id: 'b-1', way: 'in', number: 'HD-002', who: 'Khách', lines: [{ id: 'l1', words: 'Đèn', count: 1, price: 200_000 }],
      tax: '0', currency: 'VND', sent: '2026-12-31', due: '2027-01-10', state: 'sent', by: house.me, at: NOW,
    }
    const box = new Box(memorySource(), { ...start, bill: [bill] })
    expect(transferQrPreview(box, house, 'Khách', 200_000, 'VND')).toBeNull()
    expect(qrIn(paperOf(box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!)).toBeUndefined()
    const prepared = prepareTransferQr(
      {
        build: () => { throw new Error('must not be called') },
        confirmArrival: () => { throw new Error('unused') },
        reverseArrival: () => { throw new Error('unused') },
      },
      house, 'invoice', 'HD-002', 200_000, 'VND',
    )
    expect(prepared).toEqual({ ready: false, reason: 'unknown_bank' })

    const noPayto = bare({ currency: 'VND', lang: 'vi' })
    const emptyBox = new Box(memorySource(), noPayto)
    const render = (targetBox: Box) => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const root = createRoot(host)
      act(() => { root.render(createElement(BoxContext.Provider, { value: targetBox }, createElement(OurAccount))) })
      const html = host.innerHTML
      act(() => { root.unmount() })
      host.remove()
      return html
    }
    expect(render(box)).toContain('Không nhận ra ngân hàng, mã QR sẽ không hiện')
    expect(render(emptyBox)).toContain('Khách trả tiền vào đâu?')
  })
})
