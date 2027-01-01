// A return sheet has stable table and field keys. Only blanks can come back. A dash marks an unavailable cell, never a value to copy.
import { minorDigits } from '@siso-blocks/bos'
import { bookOf, type Sheet } from '../books/xlsx.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import type { Field, Lang, Row, Table } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/api.ts'
import { supplierStockIndex } from '../supply/api.ts'
import { findGapField, textIn, type Picks, type Thing } from './list.ts'
import { factFields, missing, resolveFacts } from './specs.ts'

const prefix = 'SKU [gaps/'
export const gapTable = (cells:string[][]) => {
  const head=cells.find(line=>line.some(v=>v.trim()))?.[0]?.trim()
  return head?.startsWith(prefix) && head.endsWith(']') ? head.slice(prefix.length,-1) : undefined
}
export const gapId = (name:string) => /\[field:([^\]]+)\]$/.exec(name.trim())?.[1]
export const skipCell = '—'
const EXTRA_FIELD_GAPS = ['model', 'barcode', 'origin', 'warranty', 'link'] as const
export function possibleGaps(table:Table) {
  const sell=table.sell!, stock=table.stock
  const extra=EXTRA_FIELD_GAPS.flatMap(k=>{const f=findGapField(table,k);return f?[f.id]:[]})
  const ids=new Set([sell.brand,sell.group,sell.specs?.kind,sell.price,sell.words,...extra,...factFields(table).map(f=>f.id)])
  return table.fields.filter(f=>ids.has(f.id) && ![stock?.cost,stock?.from,stock?.field,sell.code].includes(f.id) &&
    !/cost|supplier|floor|gia von|gia san|nha cung cap/.test(fold(f.name+' '+f.id)) && ['choice','number','money','text','long','url'].includes(f.type))
}
export function gapsFor(table:Table, row:Row) {
  const sell=table.sell!, specs=resolveFacts(table,row)
  const extra=EXTRA_FIELD_GAPS.flatMap(k=>{const f=findGapField(table,k);return f?[f.id]:[]})
  const legacy=[...(sell.facts ?? []),...(sell.needs ?? []).filter(n=>n.startsWith('field:')).map(n=>n.slice(6))]
  const ids=new Set([sell.brand,sell.group,sell.specs?.kind,sell.price,...extra,...(sell.needs?.includes('words') ? [sell.words] : []),
    ...(specs ? specs.filter(f=>!f.hidden).map(f=>f.field.id) : legacy)])
  return possibleGaps(table).filter(f=>ids.has(f.id) && missing(row.values[f.id]))
}
/** Maps active missing-info filters to exact editable column IDs so downloaded gap sheets contain only the filtered missing columns. */
export function gapFilterFieldIds(table:Table, picks:Picks):Set<string> | undefined {
  const sell=table.sell; if(!sell)return undefined
  const out=new Set<string>()
  for(const need of picks.miss ?? []) {
    if(need==='price' && sell.price)out.add(sell.price)
    if(need==='group' && sell.group)out.add(sell.group)
    if(need==='brand' && sell.brand)out.add(sell.brand)
    if(need==='words' && sell.words)out.add(sell.words)
  }
  if(picks.noKind && sell.specs?.kind)out.add(sell.specs.kind)
  for(const gap of picks.gaps ?? []) {
    if(gap==='specs') for(const f of factFields(table)) if(sell.facts?.includes(f.id)) out.add(f.id)
    if(gap==='model' || gap==='barcode' || gap==='origin' || gap==='warranty' || gap==='link') {
      const f=findGapField(table,gap); if(f)out.add(f.id)
    }
  }
  return out.size ? out : undefined
}
export function gapSheet(all:readonly Thing[],table:Table,lang:Lang,may:(t:Table,r:Row,id:string)=>boolean=()=>true,onlyFieldIds?:ReadonlySet<string>) {
  const vi=lang==='vi', sell=table.sell!, used=new Set<string>(), rows: {one:Thing;ids:Set<string>}[]=[]
  const own=all.filter(one=>one.table.id===table.id && one.code), counts=new Map<string,number>()
  for (const one of own) { const key=one.code.trim().toLowerCase();counts.set(key,(counts.get(key) ?? 0)+1) }
  for(const one of own) {
    if(counts.get(one.code.trim().toLowerCase())!==1) continue
    const ids=new Set(gapsFor(table,one.row).filter(f=>(!onlyFieldIds || onlyFieldIds.has(f.id)) && may(table,one.row,f.id)).map(f=>f.id))
    if(!ids.size)continue
    for(const id of ids)used.add(id)
    rows.push({one,ids})
  }
  const fields=possibleGaps(table).filter(f=>used.has(f.id)), fixed=vi?'chỉ đọc':'read-only'
  const context=table.fields.filter(f=>[sell.brand,sell.group,sell.specs?.kind,sell.words].includes(f.id) || /^(mpn|model|barcode|ma vach)$/i.test(fold(f.name))).filter(f=>![table.stock?.cost,table.stock?.from,sell.code].includes(f.id) && !/cost|supplier|floor|gia von|gia san|nha cung cap/.test(fold(f.name+' '+f.id)) && ['text','long','choice'].includes(f.type))
  const head=[prefix+table.id+']',(vi?'Sản phẩm':'Product')+' ('+fixed+')',...context.map(f=>f.name+' ('+fixed+')'),...fields.map(f=>[f.name,f.fact?.unit,'[field:'+f.id+']'].filter(Boolean).join(' '))]
  const cells=[head,...rows.map(({one,ids})=>[one.code,one.name,...context.map(f=>textIn(table,one.row,f.id).slice(0,200)),...fields.map(f=>ids.has(f.id)?'':skipCell)])]
  return {cells,fields,offset:2+context.length,rows:rows.map(r=>r.one)}
}
/** Only CEO (owner) and active non-agent deputies may attach read-only supplier and buying-price columns on export (#1606). */
export function mayExportSupplierCols(box: Pick<Box, 'one' | 'me'>): boolean {
  const me = box.one('person', box.me)
  return !!me && !me.agent && isDeputyOrOwner(box, me)
}
const formatMajor = (cents: number | undefined, currency: string): string =>
  cents === undefined || !Number.isFinite(cents) ? '' : (cents / 10 ** minorDigits(currency)).toFixed(minorDigits(currency))
/** Builds read-only supplier + buying price columns (#1606). Returns empty lists for any role other than CEO or deputy. Blank means unknown, never 0. */
export function supplierExportPack(box: Box, things: readonly Thing[], lang: Lang): { heads: string[]; cellsFor(one: Thing): string[] } {
  if (!mayExportSupplierCols(box)) return { heads: [], cellsFor: () => [] }
  const vi = lang === 'vi', fixed = vi ? 'chỉ đọc' : 'read-only'
  const house = box.one('house', 'house'), zone = zoneOf(box)
  const stockIndex = supplierStockIndex(box)
  // Index newest received purchase price per product once in O(B).
  const latestBuy = new Map<string, { day: string; at: number; price: number; currency: string }>()
  for (const buy of box.all('buy')) {
    if (buy.state !== 'in') continue
    for (const line of buy.lines) {
      if (typeof line.price !== 'number' || !Number.isFinite(line.price)) continue
      let rowId = line.stock
      for (let n = 0; n < 20; n += 1) { const r = box.one('row', rowId); if (!r?.bin || !r.joined) break; rowId = r.joined.to }
      const prev = latestBuy.get(rowId)
      if (!prev || buy.day > prev.day || (buy.day === prev.day && buy.at > prev.at)) {
        latestBuy.set(rowId, { day: buy.day, at: buy.at, price: line.price, currency: buy.currency })
      }
    }
  }
  const heads = vi
    ? [
        `Tên nhà cung cấp (${fixed})`,
        `Mã nhà cung cấp (${fixed})`,
        `Giá nhập hiện tại (${fixed})`,
        `Ngày báo giá (${fixed})`,
        `Giá nhập phiếu gần nhất (${fixed})`,
        `Giá vốn nhập tay (${fixed})`,
      ]
    : [
        `Supplier name (${fixed})`,
        `Supplier code (${fixed})`,
        `Current buying price (${fixed})`,
        `Quote date (${fixed})`,
        `Newest receipt buying price (${fixed})`,
        `Hand-typed cost (${fixed})`,
      ]
  const nameOfRow = (id: string | undefined) => {
    if (!id) return ''
    const row = box.one('row', id), table = row && box.one('table', row.table), first = table?.fields[0]?.id
    const v = first ? row?.values[first] : undefined
    return typeof v === 'string' ? v.trim() : ''
  }
  return {
    heads,
    cellsFor(one: Thing): string[] {
      const stock = stockIndex.stocks.get(one.id)
      const pool = stock ? [...stock.fresh, ...stock.staleOffers] : []
      const offer = pool.find((o) => o.cents !== undefined) ?? pool[0]
      const fromVal = one.table.stock?.from ? one.row.values[one.table.stock.from] : undefined
      const fromId = typeof fromVal === 'string' ? fromVal : Array.isArray(fromVal) && typeof fromVal[0] === 'string' ? fromVal[0] : undefined
      const supplierName = offer?.who || nameOfRow(fromId)
      const supplierCode = offer?.code ?? ''
      const currentPrice = offer ? formatMajor(offer.cents, house?.currency ?? one.currency) : ''
      const quoteDay = offer?.readAt ? dayIn(offer.readAt, zone) : ''
      const receipt = latestBuy.get(one.id)
      const receiptPrice = receipt ? formatMajor(receipt.price, receipt.currency) : ''
      const costId = one.table.stock?.cost
      const costField = costId ? one.table.fields.find((f) => f.id === costId) : undefined
      const rawCost = costId ? one.row.values[costId] : undefined
      const handCost = typeof rawCost === 'number' && Number.isFinite(rawCost) ? rawCost.toFixed(minorDigits(costField?.currency ?? one.currency)) : ''
      return [supplierName, supplierCode, currentPrice, quoteDay, receiptPrice, handCost]
    },
  }
}
const col=(n:number):string=> (n>=26?col(Math.floor(n/26)-1):'')+String.fromCharCode(65+n%26)
function refSheets(all: readonly Thing[], table: Table, lang: Lang, fields: readonly Field[], rowCount: number, offset: number, day: string, firstNote: string) {
  const vi = lang === 'vi', sell = table.sell!, own = all.filter((one) => one.table.id === table.id)
  const lists: NonNullable<Sheet['lists']> = []
  const guide: Sheet = { name: vi ? 'Hướng dẫn' : 'Guide', head: [table.name, day], rows: [
    [firstNote],
    [vi ? 'Bỏ qua dấu gạch ngang và các cột chỉ đọc.' : 'Ignore dashes and read-only columns.'],
    [vi ? 'Yêu cầu cho trợ lý: Chỉ dùng dữ liệu đã xác minh, chọn tên theo danh sách, không sửa mã hoặc ô có dữ liệu.' : 'Prompt for an assistant: Use verified facts only. Use the listed names. Keep all codes and populated cells unchanged.'],
    [vi ? 'Dùng đơn vị ghi trên cột. Không đoán dữ liệu thiếu.' : 'Use the unit in the heading. Leave unknown facts blank.'],
  ] }
  const defs: Sheet[] = []
  for (const [id, name] of [[sell.brand, vi ? 'Hãng' : 'Brands'], [sell.group, vi ? 'Nhóm' : 'Groups'], [sell.specs?.kind, vi ? 'Loại' : 'Categories']] as const) {
    const f = possibleGaps(table).find((c) => c.id === id) ?? table.fields.find((c) => c.id === id && c.type === 'choice')
    const groups = new Map<string, { label: string; examples: string[]; count: number }>()
    for (const option of f?.options ?? []) groups.set(option.id, { label: option.label, examples: [], count: 0 })
    if (f) for (const one of own) {
      const key = String(one.row.values[f.id] ?? ''), label = textIn(table, one.row, f.id)
      if (!key || !label) continue
      const info = groups.get(key) ?? { label, examples: [], count: 0 }
      info.count++; if (info.examples.length < 3) info.examples.push(one.name); groups.set(key, info)
    }
    const rows = [...groups].map(([key, v]) => [key, v.label, v.count, v.examples.join(' · '), (f?.help || v.label + ' · ' + v.examples.join(', ')).slice(0, 600), day])
    defs.push({ name, head: vi ? ['Mã', 'Tên', 'Số lượng', 'Ví dụ', 'Mô tả', 'Ngày'] : ['Code', 'Name', 'Count', 'Examples', 'Definition', 'Date'], rows })
    const x = fields.findIndex((c) => c.id === id)
    if (x >= 0 && rows.length && rowCount) {
      const letter = col(offset + x)
      lists.push({ range: letter + '2:' + letter + (rowCount + 1), sheet: name, last: rows.length + 1 })
    }
  }
  return { guide, defs, lists }
}
export function gapBook(all: readonly Thing[], table: Table, lang: Lang, plan: ReturnType<typeof gapSheet>, at = Date.now()) {
  const vi = lang === 'vi', day = new Date(at).toISOString().slice(0, 10)
  const { guide, defs, lists } = refSheets(all, table, lang, plan.fields, plan.cells.length - 1, plan.offset, day, vi ? 'Chỉ điền ô trống ở trang đầu. Giữ nguyên mã và tiêu đề.' : 'Fill blanks on the first sheet only. Keep codes and headings.')
  const first: Sheet = { name: vi ? 'Còn thiếu' : 'Missing', head: plan.cells[0]!, rows: plan.cells.slice(1), lists }
  return bookOf([first, guide, ...defs], at)
}
/** Full-column Excel workbook carrying the same guide and live definition sheets (brand, group, detailed category) as gapBook. */
export function fullBook(all: readonly Thing[], table: Table, lang: Lang, fields: readonly Field[], cells: readonly (readonly string[])[], at = Date.now()) {
  const vi = lang === 'vi', day = new Date(at).toISOString().slice(0, 10), rows = cells.slice(1)
  const { guide, defs, lists } = refSheets(all, table, lang, fields, rows.length, 0, day, vi ? 'Cập nhật cột cần đổi ở trang đầu và giữ nguyên cột mã. Ô trống không đổi gì.' : 'Update only what changes on the first sheet and keep the code column. Blanks change nothing.')
  const first: Sheet = { name: vi ? 'Đủ cột' : 'All columns', head: cells[0] ?? [], rows, lists }
  return bookOf([first, guide, ...defs], at)
}
export function nearChoice(field:Field,typed:string) {
  const key=(name:string)=>fold(name).replace(/\s*\([^)]*\)\s*$/,'').trim().slice(0,100)
  const a=key(typed)
  if(a.length<3)return []
  return (field.options ?? []).filter(o=>{
    const b=key(o.label)
    if(Math.abs(a.length-b.length)>1)return false
    let n=0
    while(n<a.length && a[n]===b[n])n++
    return a.slice(n+1)===b.slice(n+1) || a.slice(n+1)===b.slice(n) || a.slice(n)===b.slice(n+1)
  }).slice(0,3)
}
export async function openGzip(file:File) {
  if(!/\.gz$/i.test(file.name))return file
  const limit=20_000_000
  if(file.size>limit)throw new Error('size')
  const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader(), chunks:BlobPart[]=[]
  let size=0
  for(;;) {
    const {value,done}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>limit){ await reader.cancel(); throw new Error('size') }
    chunks.push(new Uint8Array(value))
  }
  return new File(chunks,file.name.slice(0,-3))
}

export type NewLabel = {field:string; label:string; group?:string}
export function newLabels(table:Table, preview:import('./file.ts').Read) {
  const sell=table.sell!, choices=new Map<string,NewLabel>(), conflicts=new Set<string>()
  if(!preview.gaps)return []
  for(const line of preview.lines) {
    if(!line.one || line.bad.some(b=>b.why!=='choice'))continue
    const group=String(line.one.row.values[sell.group ?? ''] ?? '')
    for(const b of line.bad) {
      const label=b.said?.trim(), field=b.field?.id
      if(!label || !field || label.length>100 || /[\r\n]/.test(label))continue
      const key=field+' '+fold(label)
      if(field===sell.brand && /^.+\s\([A-Z0-9_-]{2,16}\)$/.test(label)) {
        const suffix=label.slice(label.lastIndexOf('('))
        if(!b.field?.options?.some(o=>o.label.endsWith(suffix)))choices.set(key,{field,label})
      }
      if(field===sell.group && !b.field?.options?.some(o=>fold(o.label)===fold(label))) {
        choices.set(key,{field,label})
      }
      if(field===sell.specs?.kind && group) {
        if(choices.has(key) && group!==choices.get(key)?.group)conflicts.add(key)
        choices.set(key,{field,label,group})
      }
    }
  }
  return [...choices].filter(([key])=>!conflicts.has(key)).map(([,value])=>value)
}
export type Approved = NewLabel & {id:string}
export function withLabels(table:Table, approved:Approved[]) {
  const sell=table.sell!, specs=sell.specs, attached=approved.filter(l=>l.group)
  return {...table,fields:table.fields.map(field=>{
    const options=approved.filter(l=>l.field===field.id).map(({id,label})=>({id,label,tone:'neutral' as const}))
    return options.length ? {...field,options:[...(field.options ?? []),...options]} : field
  }),sell:!specs || !attached.length ? sell : {...sell,specs:{...specs,kindGroups:{...specs.kindGroups,...Object.fromEntries(attached.map(l=>[l.id,l.group!]))}}}}
}
