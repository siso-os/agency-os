// origin: siso build (x50-bank). The documents components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/docs'
export const DOCUMENTS_ENTRIES: BankEntry[] = [
  {
    id: 'line-editor', name: 'LineEditor', job: 'documents',
    summary: 'The lines of an invoice, quote or purchase order: product, quantity, unit price, discount per unit, line total, add and remove; stacks at 600 px; long documents a page at a time.',
    use_when: ['Quotes, invoices, purchase orders, returns', 'Any document whose body is product lines'],
    avoid_when: ['A read-only list of many documents (use DataTable)', 'The till (POS has its own scan-first line list)'],
    origin: 'component library InvoiceComputationTable.tsx (pattern); no hub hit for "invoice line editor"; built on the kit (QuantityStepper, MoneyInput).',
    files: [`${dir}/line-editor.tsx`, `${dir}/docs.css`],
  },
  {
    id: 'doc-timeline', name: 'DocTimeline', job: 'documents',
    summary: 'Where a document is in its life (draft, sent, approved, paid) with who and when; a cancelled step ends it in the crit ink; across on a desk, down on a phone.',
    use_when: ['The head of an invoice, quote, order or purchase drawer'],
    avoid_when: ['An activity log of many events (use Timeline)', 'A state in a table cell (use StateChip)'],
    origin: 'Hub arc:stepper (reviewed) and arc:timeline (pick); component library invoiceStatus.ts status styles; built on the kit.',
    files: [`${dir}/doc-timeline.tsx`, `${dir}/docs.css`],
  },
  {
    id: 'version-diff', name: 'VersionDiff', job: 'documents',
    summary: 'Two versions of a record field by field: before struck through, after, and the money difference; added and removed said in words.',
    use_when: ['Quote and price revisions, audit views, approvals of a change'],
    avoid_when: ['Approving field by field (use ChangeApproval)'],
    origin: 'Hub 21st:educalvolpz__ai-diff and kinetics:state-diff (idea only, rung 3/4); built on the kit.',
    files: [`${dir}/version-diff.tsx`, `${dir}/docs.css`],
  },
  {
    id: 'doc-totals', name: 'DocTotals', job: 'documents',
    summary: 'The foot of a document: goods, discount, VAT at its rate, shipping, total, paid and still to collect; a negative total reads as a credit note.',
    use_when: ['Under a LineEditor, in an invoice or quote drawer, on a printed preview'],
    avoid_when: ['Dashboard totals (use KpiSpark or StatBand)'],
    origin: 'a partner\'s ERP hoa_don totals (VAT on the document total); component library paymentLogTotals.ts (integer minor units); built on the kit.',
    files: [`${dir}/doc-totals.tsx`, `${dir}/docs.css`],
  },
]
