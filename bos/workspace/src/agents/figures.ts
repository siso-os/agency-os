// Tool answers can also be read outside the workspace. Check named figures before formatting
// table cells and again on the wire for structured tools. Never change the approval record.
import { fold } from '../base/fold.ts'
import { isOwner, type World } from '../base/line.ts'
import type { Field, RolePart, Row, Table } from '../base/model.ts'
import { isAmount, limitsOf, noSupplierPrices, seesCell } from '../roles/api.ts'
import { lotOf } from '../roles/things.ts'

export const POSITION = 'hidden for your position'
export const fieldKey = (key: string) => fold(key.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2').replace(/([a-z0-9])([A-Z])/g, '$1_$2')).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const financial = /(?:^|_)(?:price|cost|costs|margin|profit|cash|amount|total|debt|deposit|payout|revenue|spend|tax|vat|roas|cpc|balance|discount|bonus|refund|fee|fees|commission|wholesale|cents|salary|wage|paid|payment|loss|value_minor|gia|von|lai|tien|no_phai|doanh_thu)(?:_|$)/
const counts = new Set(['vat_pct', 'tax_pct', 'exchange_rate', 'total_rows', 'total_qty', 'total_count'])
type Right = 'cost' | 'sale' | 'orders' | 'books' | 'marketing'
const fields = new Map<string, Right>()
for (const [right, names] of Object.entries({
  cost: 'cost unit_cost supplier_price purchase_price margin profit gross_profit margin_pct gia_von gia_nhap',
  sale: 'sell selling_price sale_price retail_price gia_ban',
  orders: 'order_amount order_total revenue discount refund',
  books: 'cash cash_balance bank_balance bank_unmatched balance ledger_balance debt',
  marketing: 'ad_spend marketing_ratio roas cpc',
}) as [Right, string][]) for (const key of names.split(' ')) fields.set(key, right)
// A bare price is ambiguous outside these tools. Generated prose has the same right as its source.
const paths = new Map<string, Right>([
  ['product.compare_supplier|price', 'cost'], ['product.compare_supplier|offers.price', 'cost'],
  ['orders.*|lines.price', 'orders'], ['product.show|price', 'sale'],
  ['supplier.*|price', 'cost'], ['buy.*|lines.price', 'cost'],
  ['margin_summary', 'cost'], ['profit_sentence', 'cost'], ['cash_summary', 'books'],
])

export function toolFigures(here: World, who: string, tool: string) {
  const me = here.one('person', who), limits = limitsOf(here, me), cache = new Map<Right, boolean>()
  const all = (part: RolePart) => limits.every(({ roles }) => roles.some(role => lotOf(role, part).sees === 'all'))
  const can = (right: Right) => {
    if (!me || me.left || me.access === 'guest') return false
    if (isOwner(me)) return true
    if (right === 'books') return !!limits.length && all('bills') && !me.agent
    if (right === 'orders' || right === 'marketing') return all(right) && (!me.agent || me.may?.money !== 'never')
    const goods = here.all('table').filter(t => t.sell || t.stock)
    if (right === 'cost' && noSupplierPrices(here, limits)) return false
    // No row context on the wire. A restricted column on any contributing shelf rules out a total.
    return (!limits.length || goods.length > 0) && goods.every(t => {
      const id = right === 'cost' ? t.stock?.cost : t.sell?.price
      return id ? seesCell(here, limits, t.id, id) : !limits.length || t.fields.filter(isAmount).every(f => seesCell(here, limits, t.id, f.id))
    })
  }
  function visit(value: unknown, path = '', depth = 0): unknown {
    if (depth > 14) return POSITION
    if (Array.isArray(value)) return value.map(item => visit(item, path, depth + 1))
    if (!value || typeof value !== 'object') return value
    return Object.fromEntries(Object.entries(value).map(([name, item]) => {
      const key = fieldKey(name), next = path ? path + '.' + key : key
      const right = paths.get(tool + '|' + next) ?? paths.get(tool.split('.')[0] + '.*|' + next) ?? paths.get(key) ?? fields.get(key)
      if (right && !cache.has(right)) cache.set(right, can(right))
      const hidden = right ? !cache.get(right) : !counts.has(key) && financial.test(key)
      return [name, hidden ? POSITION : visit(item, next, depth + 1)]
    }))
  }
  return {
    filter: (value: unknown) => visit(value),
    text(text: string) {
      // MCP also carries JSON in text blocks. Ordinary staff notes, dates and SKUs stay literal.
      if (!/^\s*[[{]/.test(text)) return text
      let value: unknown
      try { value = JSON.parse(text) } catch { return text }
      return JSON.stringify(visit(value))
    },
  }
}

/** Table IDs are assigned locally. A configured price or stock cost has explicit semantics.
 * A new monetary column must be classified before it can appear even in an owner's answer. */
export function hiddenFigure(here: World & { me: string }, table: Table, field: Field, row?: Row): boolean {
  if (!isAmount(field) && field.type !== 'number' && field.type !== 'sum' && field.type !== 'percent') return false
  const key = fieldKey(field.name), named = field.id === table.stock?.cost || field.id === table.sell?.price || field.id === table.sell?.was
  if (!named && !counts.has(key) && (isAmount(field) || financial.test(key)) && !fields.has(key) && !['price', 'amount', 'total', 'tax', 'vat', 'gia', 'tong'].includes(key)) return true
  return !seesCell(here, limitsOf(here, here.one('person', here.me)), table.id, field.id, row)
}
