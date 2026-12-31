// origin: siso build (x50-bank). The stock components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/stock'
export const STOCK_ENTRIES: BankEntry[] = [
  {
    id: 'stock-qty', name: 'StockQty', job: 'stock',
    summary: 'A quantity in the units staff count in ("3 thùng 4 cái (40 cái)"); oversold stock below zero said in the crit ink with why.',
    use_when: ['Stock columns, product drawers, receipts and transfers'],
    avoid_when: ['Typing a quantity (use QuantityStepper)'],
    origin: 'a partner\'s ERP unit conversions (don_vi_quy_doi); no hub or library stock component; built on the kit.',
    files: [`${dir}/stock-qty.tsx`, `${dir}/stock.css`],
  },
  {
    id: 'lot-chip', name: 'LotChip', job: 'stock',
    summary: 'One stock lot: code, quantity, expiry with days left (warn at 30, crit once expired) and its FIFO pick order.',
    use_when: ['Picking lists, lot tables, the stock drawer, receiving'],
    avoid_when: ['Products without lots or expiry (use StockQty)'],
    origin: 'a partner\'s FIFO lots (Wave 1 stock, lo_hang); no hub or library lot component; built on the kit.',
    files: [`${dir}/lot-chip.tsx`, `${dir}/stock.css`],
  },
  {
    id: 'low-stock-badge', name: 'LowStockBadge', job: 'stock',
    summary: 'On hand against the reorder point as one badge: enough, running low, out, or below zero, with the number in the words.',
    use_when: ['Product lists, reorder screens, the POS product picker'],
    avoid_when: ['The full reorder suggestion (use the reorder module\'s table)'],
    origin: 'a partner\'s ERP reorder point (muc_dat_lai); built on the kit\'s chip tones.',
    files: [`${dir}/low-stock-badge.tsx`, `${dir}/stock.css`],
  },
  {
    id: 'warehouse-picker', name: 'WarehousePicker', job: 'stock',
    summary: 'Pick the warehouse to ship from with what each holds; ones short of the order are flagged and cannot be picked; native radios for the keyboard.',
    use_when: ['Order fulfilment, transfers, a sale that ships from another store'],
    avoid_when: ['Filtering a report by warehouse (use SearchSelect)'],
    origin: 'No hub or library warehouse component; built on the kit (radio group pattern).',
    files: [`${dir}/warehouse-picker.tsx`, `${dir}/stock.css`],
  },
  {
    id: 'brand-mark', name: 'BrandMark', job: 'stock',
    summary: 'A brand as people know it: his logo from his own brand wall beside its name, or the name alone when his wall has none; matched by name, never fetched.',
    use_when: ['A brand in a table, a list or a drawer: the catalogue, maker codes, prices'],
    avoid_when: ['Choosing a brand in a form (use the select)', 'A row of filters (keep its plain names)'],
    origin: 'His brand wall (sites/shop/public/his/brand-*.webp, the logos of his home page), read one by one (UI lane, 24 Nov 2026); built on the kit.',
    files: [`${dir}/brand-mark.tsx`, `${dir}/stock.css`],
  },
]
