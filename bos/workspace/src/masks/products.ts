// Only labelled catalogue attributes cross this boundary. Validate the original tree, including
// branches the projection will discard. A refusal contains field paths and no record values.
import type { World } from '../base/line.ts'
import { fieldKey } from '../agents/figures.ts'
import { EMAIL } from './mask.ts'
import { numbersIn } from './numbers.ts'

const forbidden = /(?:^|_)(?:costs?|prices?|margin|profit|cash|amount|total|balance|revenue|discount|tax|vat|invoice|orders?|payments?|paid|debt|bank|account|spend|payout|refund|salary|commission|wholesale|retail|customers?|clients?|buyers?|phones?|mobile|tel|fax|e_?mail|address|contacts?|sales_rep|representative|web_?site|social|whatsapp|zalo|url|person|staff|gia|von|tien|chiet_khau|thue|hoa_don|don_hang|thanh_toan|cong_no|khach_hang|sdt|dien_thoai|dia_chi|lien_he)(?:_|$)/
const allowed = new Set(('id sku code gtin ean barcode mpn supplier_code product_code model part_number name title about brand manufacturer category group type family unit pack material colour color size weight length width height depth volume capacity power voltage frequency origin country description words note notes facts specs attributes variants options label features tags dimensions state ' +
  'ma ma_hang ma_sp ma_san_pham ten ten_hang ten_san_pham thuong_hieu nhom don_vi quy_cach thong_so mau_sac kich_thuoc chat_lieu mo_ta ghi_chu').split(' '))
const unit = /_(?:mm|cm|m|kg|g|l|ml|w|kw|v|hz|db|bar|mah|inch|rpm)$/
const code = /(?:^|_)(?:id|sku|code|gtin|ean|barcode|mpn|model|part_number|ma)(?:_|$)/
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const amount = /(?:\p{Sc}|\b(?:usd|eur|vnd|gbp|price|cost|giá|tiền)\b)\s*[:=]?\s*-?\d[\d., ]*|\d[\d., ]{0,32}\s*(?:\p{Sc}|đồng|đ|usd|eur|gbp|vnd)/giu
const mask = '[hidden]'
export class ForbiddenFieldError extends Error {
  readonly reason = { en: 'Blocked a field in the product data', vi: 'Đã chặn trường trong dữ liệu sản phẩm' }
  readonly paths: string[]
  constructor(paths: string[]) {
    super('Blocked product fields – ' + paths.join(', '))
    this.name = 'ForbiddenFieldError'
    this.paths = paths
  }
}

type Item = Record<string, unknown>
export function buildProductPayload(rows: readonly Item[]) {
  const paths = new Set<string>(), dropped = new Set<string>()
  let redactedCount = 0
  function clean(raw: string, key: string) {
    const value = raw.slice(0, 4096).normalize('NFKC').replace(/\p{Cf}/gu, '')
    if (uuid.test(value)) return value
    const hide = () => { redactedCount++; return mask }
    let out = value.replace(EMAIL, hide).replace(/(?:https?:\/\/|www\.)\S+/gi, hide).replace(amount, hide)
    for (const { start, end } of numbersIn(out, () => undefined, 7).sort((a, b) => b.start - a.start)) out = out.slice(0, start) + hide() + out.slice(end)
    return out.replace(/\+?\d(?:[ .()-]*\d){7,}/g, hide).slice(0, code.test(key) ? 300 : 2000)
  }
  function visit(value: unknown, path: string, depth: number, key: string, keep = true): unknown {
    if (depth > 8) { paths.add(path); return }
    if (Array.isArray(value)) {
      if (value.length > 50) { paths.add(path); return }
      return value.map((v, i) => visit(v, path + '[' + i + ']', depth + 1, key, keep))
    }
    if (value && typeof value === 'object') {
      const entries: [string, unknown][] = []
      for (const [name, child] of Object.entries(value)) {
        const k = fieldKey(name), at = path + '.' + name
        if (forbidden.test(k)) { paths.add(at); continue }
        const known = allowed.has(k) || unit.test(k)
        const safe = visit(child, at, depth + 1, k, keep && known)
        if (!known) { dropped.add(name); continue }
        if (!keep) continue
        if (safe !== undefined) entries.push([clean(name, 'code'), safe])
      }
      return Object.fromEntries(entries)
    }
    if (!keep) return
    if (typeof value === 'string') return clean(value, key)
    if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value
  }
  if (!Array.isArray(rows) || rows.length > 50) throw new ForbiddenFieldError(['items'])
  const items = rows.map((row, i) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new ForbiddenFieldError(['[' + i + ']'])
    return visit(row, '[' + i + ']', 0, '') as Item
  })
  if (paths.size) throw new ForbiddenFieldError([...paths])
  return { items, droppedFields: [...dropped], redactedCount }
}

/** A product-only app reads a projection of the caller's already scoped rows. The ordinary
 * open and search tools also contain comments, row history and other business records. */
export function catalogueRead(box: World, tool: string, args: Record<string, unknown>) {
  const tables = box.all('table').filter(table => table.stock || table.sell)
  const query = String(args.table ?? '').replace(/^table\//, '')
  const from = Math.max(0, Number(args.from) || 0), most = Math.min(50, Math.max(1, Number(args.most) || 50))
  const rows = box.all('row').flatMap(row => {
    const table = tables.find(t => t.id === row.table)
    if (!table || row.bin || (tool === 'open' && args.what !== 'row/' + row.id)) return []
    if (tool === 'rows' && query !== table.id && query.toLowerCase() !== table.name.toLowerCase()) return []
    const values = table.fields.flatMap(field => {
      const value = row.values[field.id]
      if (value == null || field.type === 'money' || field.id === table.stock?.cost || field.id === table.sell?.price || field.id === table.sell?.was || field.id === table.sell?.tax) return []
      return [[field.name, value]]
    })
    return [{ ...Object.fromEntries(values), id: 'row/' + row.id }]
  })
  try {
    if (tool === 'look') return { text: JSON.stringify(buildProductPayload(tables.slice(0, 50).map(t => ({ id: 'table/' + t.id, name: t.name }))).items) }
    if (!['rows', 'open', 'find'].includes(tool)) return { text: 'This key reads products only.', wrong: true }
    const { items } = buildProductPayload(rows.slice(from, from + most))
    const search = String(args.words ?? '').toLowerCase()
    return { text: JSON.stringify(items.filter(item => !search || JSON.stringify(item).toLowerCase().includes(search))) }
  } catch (error) {
    if (!(error instanceof ForbiddenFieldError)) throw error
    return { text: error.message, wrong: true }
  }
}
