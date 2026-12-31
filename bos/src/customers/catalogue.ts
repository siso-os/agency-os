// origin: siso build (x50-bank). The customer components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/customers'
export const CUSTOMERS_ENTRIES: BankEntry[] = [
  {
    id: 'customer-card', name: 'CustomerCard', job: 'customers',
    summary: 'A customer as a thing: name, code, phone, tier, what they owe or their credit, last order and order count, one button that opens the record in place.',
    use_when: ['POS customer pick result, chat-order side panel, dealer lists on a phone'],
    avoid_when: ['A long list of customers on a desk (use DataTable rows; a list beats a pile of cards)'],
    origin: 'a partner\'s ERP (code, hang, cong_no); hub "customer card": no hit (opensourceui:customers-table is a table, rung 3); component library CreatorCard is creator-specific (not taken).',
    files: [`${dir}/customer-card.tsx`, `${dir}/customers.css`],
  },
  {
    id: 'merge-preview', name: 'MergePreview', job: 'customers',
    summary: 'Two records of the same customer side by side: one choice per field that differs, the merged result before anything is written, one Gộp button with the field count.',
    use_when: ['Customer identity merge (shop, Zalo, Facebook, web)', 'SKU and supplier dedupe'],
    avoid_when: ['Reviewing an edit to one record (use VersionDiff)'],
    origin: 'SKU and customer merges in a partner OS; the component library has no merge/dedupe component; hub: none.',
    files: [`${dir}/merge-preview.tsx`, `${dir}/customers.css`],
  },
  {
    id: 'ageing-bar', name: 'AgeingBar', job: 'customers',
    summary: 'One customer\'s debt by age (0–30, 31–60, 61–90, over 90 days) as one stacked bar with a legend naming every bucket, amount and share; credit said in words.',
    use_when: ['Debt drawer and customer rows on /m/debt', 'Dealer statements'],
    avoid_when: ['The whole book\'s ageing across customers (use the kit\'s DebtAgeing chart)'],
    origin: 'component library OutstandingInvoices.tsx (overdue days, one bucket: extended to four); kit DebtAgeing (whole book).',
    files: [`${dir}/ageing-bar.tsx`, `${dir}/customers.css`],
  },
]
