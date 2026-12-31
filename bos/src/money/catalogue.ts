// origin: siso build (x50-bank). The money components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/money'
export const MONEY_ENTRIES: BankEntry[] = [
  {
    id: 'cash-tender', name: 'CashTender', job: 'money',
    summary: 'Cash at the till: amount due, what the customer gave (typed or one tap on the next note up), change or shortfall; a negative due is a refund.',
    use_when: ['POS checkout and cash collection on delivery', 'Any screen where staff count cash against an amount'],
    avoid_when: ['Bank transfer (use VietQR)', 'Typing a price (use MoneyInput)'],
    origin: 'Hub: arc:money-input (rung 2, the kit\'s MoneyInput); no hub "cash tender" hit, so built on the kit. a partner\'s POS till quick-cash buttons.',
    files: [`${dir}/cash-tender.tsx`, `${dir}/money.css`],
  },
  {
    id: 'price-tiers', name: 'PriceTiers', job: 'money',
    summary: 'One product\'s prices by tier or quantity break, how far each is below retail, the tier that applies now, and a flag on any tier under cost.',
    use_when: ['Product drawer, quote line hover, dealer price lists'],
    avoid_when: ['Editing the price book (use the price module\'s table)'],
    origin: 'a partner\'s ERP gia_ban tiers (le/si/dai_ly); no hub hit for "price tier"; built on the kit.',
    files: [`${dir}/price-tiers.tsx`, `${dir}/money.css`],
  },
  {
    id: 'margin-badge', name: 'MarginBadge', job: 'money',
    summary: 'Margin on a price as a small badge (percent, profit per unit on hover), warn under target, crit on a loss, masked for roles without the money right.',
    use_when: ['CEO views of products, quotes and sales lines'],
    avoid_when: ['Any screen a non-CEO sees without the server stripping cost first'],
    origin: 'AGENTS.md rule 2 (cost and margin CEO-only) and the kit\'s <Money hidden>; built on the kit.',
    files: [`${dir}/margin-badge.tsx`, `${dir}/money.css`],
  },
  {
    id: 'fx-amount', name: 'FxAmount', job: 'money',
    summary: 'A foreign-currency amount with its value in đồng and the date of the rate that made it.',
    use_when: ['Import purchase orders, landed cost, supplier bills in USD or CNY'],
    avoid_when: ['Đồng amounts (use Money)'],
    origin: 'component library CurrencyPicker.tsx (pattern: code + symbol); Intl currency formatting.',
    files: [`${dir}/fx-amount.tsx`, `${dir}/money.css`],
  },
  {
    id: 'payment-progress', name: 'PaymentProgress', job: 'money',
    summary: 'How much of an invoice or bill is paid: one bar, the amount left, due date or days overdue; overpaid and refunds in words.',
    use_when: ['Invoice and supplier bill rows, debt drawer, deposit on a pre-order'],
    avoid_when: ['A customer\'s whole debt by age (use AgeingBar)'],
    origin: 'component library OutstandingInvoices.tsx (overdue days) and payment-log totals; built on the kit.',
    files: [`${dir}/payment-progress.tsx`, `${dir}/money.css`],
  },
]
