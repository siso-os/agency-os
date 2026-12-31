# POS Hardware, VietQR Display & Shift Reconciliation

**Live in the till since 29 Dec 2026** (`till/roll.tsx`, `till/shown.ts`, `till/recount.ts`):

| Where | What it uses from here |
|---|---|
| A sale or a closed day → *Máy in hoá đơn* | `encodePictureJob` (`raster.ts`) prints the slip as a picture, so Vietnamese is right on every ESC/POS printer; `EscPosBuilder` for the printer's own letters; `port.ts` for USB, serial and Bluetooth straight from the page |
| Paying by transfer, and the customer's screen at `/display/<key>` | `verifyVietQrPayload` reads each code once more before anybody sees it: another account, sum or reference, and there is no code |
| A closed drawer | `openPosShift` … `closePosShift` add it up again from its entries, and say when cash came in after it was closed |

Not wired yet: `reconcileMarketplacePayouts`, `createTillDisplayState` / `renderTillDisplayHtml` (the till sends whole pictures of the sale, which survive a
lost message; a chain of actions does not) and `buildIdempotentReceiptPrintJob`. No physical printer has been tried: the byte streams are checked by reading them back.
Safari has no USB, serial or Bluetooth for pages; there the ordinary print window is offered.

Zero-dependency unit for white-label point-of-sale hardware encoding, customer-facing VietQR displays, and BigInt-exact shift & marketplace payout reconciliation.

No USB/serial device handles, network clients, system clocks, or tenant branding live in this unit. The host transports encoded ESC/POS `Uint8Array` payloads to a thermal printer, drives `/display/:tillId` screens, and passes shift/settlement records with injected ISO-8601 timestamps. The module door stays empty (`[]`) until a workspace screen wires into it; tests import [index.ts](index.ts).

## Guarantees

- **58mm (32-column) & 80mm (48-column) ESC/POS driver**: Emits spec-compliant `ESC @` init, `ESC t` codepage selection, `ESC a` alignment, `ESC E` bold, `GS !` double-height, exact column-bounded wrapping, right-aligned zero-decimal VND / 2-decimal USD rows, native `GS ( k` QR codes, and `GS V` full/partial cuts.
- **Vietnamese thermal font resilience**: Supports `utf8`, authentic single-byte `tcvn3`, decomposing `cp1258`, and clean 7-bit `ascii-folded` fallback so budget printers without Vietnamese ROM fonts never emit mojibake.
- **RJ-11 cash drawer safety & idempotency**: `ESC p` (`pin2`/`pin5`) is emitted only when `cashReceivedMinor > 0n` or explicit `manualAuthorized` override with `authorizedBy` + `reason` is present. Re-submitting the same `printJobKey` suppresses duplicate drawer kicks cleanly.
- **EMVCo / NAPAS 247 VietQR & customer display**: Computes and verifies exact `CRC-16/CCITT-FALSE` (`poly 0x1021`, `init 0xFFFF`), enforces 6-digit bank BIN, account number, integer VND amount, and deterministic `/display/:tillId` transitions (`IDLE -> CART_ACTIVE -> AWAITING_VIETQR -> PAID_CONFIRMED -> THANK_YOU`) with XSS-safe HTML and SVG card renderers.
- **BigInt shift close & marketplace reconciliation**: Exact integer arithmetic across cash denomination counts (`opening + cashSales + cashTopups - cashRefunds - cashPayouts = expected`), mandatory manager reason when `|variance| > tolerance`, and marketplace/carrier COD reconciliation with strict BigInt conservation proofs flagging underpaid fees, missing payouts, duplicate settlement references, and unresolved returns.

## Usage

```ts
import {
  buildIdempotentReceiptPrintJob,
  buildVietQrPayload,
  closePosShift,
  createPrintJobRegistry,
  createTillDisplayState,
  openPosShift,
  reconcileMarketplacePayouts,
  recordShiftMovement,
  renderTillDisplayHtml,
  transitionTillDisplay,
} from './index.ts'

const qr = buildVietQrPayload({
  bankBin: '970436',
  accountNumber: '0123456789',
  amountVndMinor: 250_000n,
  orderReference: 'ORD-2026-0001',
  merchantName: 'Cửa Hàng Mẫu Ánh Dương',
})

const job = buildIdempotentReceiptPrintJob(
  createPrintJobRegistry(),
  'job-ord-0001',
  {
    receiptNumber: 'HD-0001',
    shopName: 'Cửa Hàng Mẫu Ánh Dương',
    issuedAtLabel: '29/12/2026 14:30',
    cashierName: 'Minh Anh',
    currency: 'VND',
    items: [{ name: 'Cà phê sữa đá', quantity: 2, unitPriceMinor: 125_000n, lineTotalMinor: 250_000n }],
    subtotalMinor: 250_000n,
    totalMinor: 250_000n,
    payments: [{ method: 'vietqr', amountMinor: 250_000n }],
    vietQr: { payload: qr.payload },
  },
  { paperWidth: '58mm', encoding: 'ascii-folded', openCashDrawer: true },
)
// Non-cash VietQR order: job.drawerKicked === false
```

## Verification

From the package root:

```sh
npx vitest run bos/test/pos-hardware-and-shift.test.ts host/test/brand-tree.test.ts bos/test/module.test.ts
```

## MIT License

Copyright (c) 2026 Agency OS contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
