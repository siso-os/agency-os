# Vietnam E-Invoice & MST Tax Registry

Pure white-label domain unit for Vietnam Enterprise Tax Code (`MST`) verification, cacheable tax-registry lookup coordination, and **Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP** T-VAN e-invoice issuance (effective 2025-06-01), with backward-compatible parsing for legacy Circular 78/2021 records.

The invoice rules are pure: hosts inject `TaxRegistryTransport`, `TvanTransport` and the time. [desk.ts](desk.ts) is the live part, mounted by `server/country-pack.ts` behind `/api/pack/einvoice/*`.

## Switch it on

The country pack a server is given carries the service. Nothing has a stand-in: off answers 403, on without a service answers 503.

```ts
serve({ ..., countryPack: { ...pack, einvoice: { ...pack.einvoice, enabled: true, service: {
  seller: { mst, legalName, address }, series: 'C26TAA', // firstNumber: 1
  sealKey,   // 16 characters or more, from the host's secrets
  transport, // your T-VAN provider
  sign,      // your certificate or HSM
  registry,  // optional: tax-code lookup
  blankVat,  // optional: the rate of a line without one; left out, such a line is refused
} } } })
```

The business also needs `sellingPolicy.editSoldInvoice`: it lets a sale carry its invoice number.

**Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP compliance (effective 1 June 2025).** Payloads issued on or after `2025-06-01` use schema `CIRCULAR_32_2025` (`PBan: 2.1.0`) with strict series/form validation (including POS cash-register `M` series and e-commerce form `7` / `X` series), buyer MST / 12-digit CCCD (`personalId`) / foreign passport (`passportNumber` + `nationality`) / 7-digit state budget unit code (`budgetUnitCode`), Decree 70 written agreement (`writtenAgreement`) enforcement on adjustments and replacements, and prohibition of silent cancellation (`CANCEL_PROHIBITED`). Legacy Circular 78 (`PBan: 2.0.1`) records remain readable via `parseEinvoiceRecord` / `parseEinvoicePayload`. Keep `einvoice.enabled` off until an accountant has signed off on the certified TVAN provider configuration.

| `POST /api/pack/einvoice/` | Body | What it does |
| --- | --- | --- |
| `issue` | `{ order, buyer?, series?, formCode? }` | Signs, writes down, locks the sale, then sends. A lost send goes again under the same number |
| `status` | `{ order }` | Asks the tax office and answers every invoice of the sale |
| `adjust` / `replace` | `{ order, correction, writtenAgreement }` | For a return or buyer correction already filed on the sale; requires Decree 70 `writtenAgreement` on/after 2025-06-01 and replaces without silent cancellation |
| `lookup` | `{ mst }` | Checks a tax code |

Only an owner may ask. On a finished sale the same steps are buttons (`orders/sold.tsx`); with the desk off, the number is typed by hand as before. `replace` has no button.

Each invoice is one sealed row in the table `einvoices`. An edited row or a missing number stops issuing. Limits: whole counts only, and deleting the newest adjustment's row is not noticed.

## Guarantees

- **Official Vietnam MST validation**: Enforces 10-digit enterprise format (`NNNNNNNNNN`) or 13-digit dependent branch format (`NNNNNNNNNN-BBB`, rejecting `000`) and validates the weighted modulo-11 check digit on the 10th digit (`[31, 29, 23, 19, 17, 13, 7, 5, 3]`).
- **Fail-closed cacheable registry lookup**: Invalid MST inputs are rejected before touching cache or invoking `TaxRegistryTransport`. Responses are normalized into `'active' | 'suspended' | 'closed' | 'not_found'` with TTL caching and explicit opt-in `staleIfErrorMs` fallback.
- **Exact integer VND Circular 32/2025 & legacy Circular 78 math**: All line quantities, unit prices, discounts, VAT amounts (`'KCT' | 0 | 5 | 8 | 10`), and invoice totals are `bigint` minor-unit VND with zero floating-point arithmetic.
- **Fail-closed issuance & Decree 70/2025 state machine**: Enforces `draft -> signed -> submitted_tvan -> tax_authority_accepted | rejected`, plus `replaced` / `adjusted` links requiring written agreement records (`WRITTEN_AGREEMENT_REQUIRED`), bans silent cancellation from 2025-06-01 (`CANCEL_PROHIBITED`), and refuses double-issuance or unsigned/invalid-ID submissions.

## Usage

```ts
import {
  createEinvoiceDraft,
  createFakeTvanTransport,
  createTaxRegistryCoordinator,
  emptyEinvoiceState,
  issueEinvoiceViaTvan,
  signEinvoice,
  syncEinvoiceStatusViaTvan,
  validateVietnamMst,
} from './index.ts'

const check = validateVietnamMst('0100100008')
if (!check.valid) throw new Error(check.reason)

const registry = createTaxRegistryCoordinator(
  {
    async lookup() {
      return { status: '00', legalName: 'Cửa Hàng Mẫu Ánh Dương' }
    },
  },
  { ttlMs: 3_600_000, staleIfErrorMs: 86_400_000 },
)

const lookup = await registry.lookup('0100100008', 1_700_000_000_000)

let state = emptyEinvoiceState()
const drafted = createEinvoiceDraft(state, {
  invoiceId: 'einv-001',
  createdAtMs: 1_700_000_000_000,
  payloadInput: {
    orderId: 'ord-1001',
    invoiceSeries: 'C26TAA',
    invoiceNumber: 1,
    issuedAtMs: 1_700_000_000_000,
    seller: {
      mst: '0100100008',
      legalName: 'Cửa Hàng Mẫu Ánh Dương',
      address: '12 Đường Mẫu, Hà Nội',
    },
    buyer: {
      legalName: 'Sample Retail Customer',
    },
    lines: [
      {
        itemName: 'Sample Item',
        unit: 'Cái',
        quantity: 2n,
        unitPriceVnd: 150_000n,
        vatRate: 8,
      },
    ],
  },
})
state = signEinvoice(drafted.state, 'einv-001', {
  signerCertSerial: 'CERT-SAMPLE-01',
  signatureHash: 'sig-sha256-sample-01',
  signedAtMs: 1_700_000_001_000,
}).state

const tvan = createFakeTvanTransport({ clockMs: () => 1_700_000_002_000 })
state = (await issueEinvoiceViaTvan(state, 'einv-001', tvan)).state
state = (await syncEinvoiceStatusViaTvan(state, 'einv-001', tvan)).state
```

## Verification

From the package root:

```sh
npx vitest run bos/test/vn-einvoice.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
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
