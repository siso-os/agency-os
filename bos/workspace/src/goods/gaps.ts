// A return sheet has stable table and field keys. Only blanks can come back. A dash marks an unavailable cell, never a value to copy.
import { bookOf, type Sheet } from '../books/xlsx.ts'
import { fold } from '../base/fold.ts'
import type { Field, Lang, Row, Table } from '../base/model.ts'
import { textIn, type Thing } from './list.ts'
import { factFields, missing, resolveFacts } from './specs.ts'

const prefix = 'SKU [gaps/'
export const gapTable = (cells:string[][]) => {
  const head=cells.find(line=>line.some(v=>v.trim()))?.[0]?.trim()
  return head?.startsWith(prefix) && head.endsWith(']') ? head.slice(prefix.length,-1) : undefined
}
export const gapId = (name:string) => /\[field:([^\]]+)\]$/.exec(name.trim())?.[1]
export const skipCell = '—'
export function possibleGaps(table:Table) {
  const sell=table.sell!, stock=table.stock
  const ids=new Set([sell.brand,sell.group,sell.specs?.kind,sell.price,sell.words,...factFields(table).map(f=>f.id)])
  return table.fields.filter(f=>ids.has(f.id) && ![stock?.cost,stock?.from,stock?.field,sell.code].includes(f.id) &&
    !/cost|supplier|floor|gia von|gia san|nha cung cap/.test(fold(f.name+' '+f.id)) && ['choice','number','money','text','long'].includes(f.type))
}
export function gapsFor(table:Table, row:Row) {
  const sell=table.sell!, specs=resolveFacts(table,row)
  const legacy=[...(sell.facts ?? []),...(sell.needs ?? []).filter(n=>n.startsWith('field:')).map(n=>n.slice(6))]
  const ids=new Set([sell.brand,sell.group,sell.specs?.kind,sell.price,...(sell.needs?.includes('words') ? [sell.words] : []),
    ...(specs ? specs.filter(f=>!f.hidden).map(f=>f.field.id) : legacy)])
  return possibleGaps(table).filter(f=>ids.has(f.id) && missing(row.values[f.id]))
}
export function gapSheet(all:readonly Thing[],table:Table,lang:Lang,may:(t:Table,r:Row,id:string)=>boolean=()=>true) {
  const vi=lang==='vi', sell=table.sell!, used=new Set<string>(), rows: {one:Thing;ids:Set<string>}[]=[]
  const own=all.filter(one=>one.table.id===table.id && one.code), counts=new Map<string,number>()
  for (const one of own) { const key=one.code.trim().toLowerCase();counts.set(key,(counts.get(key) ?? 0)+1) }
  for(const one of own) {
    if(counts.get(one.code.trim().toLowerCase())!==1) continue
    const ids=new Set(gapsFor(table,one.row).filter(f=>may(table,one.row,f.id)).map(f=>f.id))
    if(!ids.size)continue
    for(const id of ids)used.add(id)
    rows.push({one,ids})
  }
  const fields=possibleGaps(table).filter(f=>used.has(f.id)), fixed=vi?'chỉ đọc':'read-only'
  const context=table.fields.filter(f=>[sell.brand,sell.group,sell.specs?.kind,sell.words].includes(f.id) || /^(mpn|model|barcode|ma vach)$/i.test(fold(f.name))).filter(f=>![table.stock?.cost,table.stock?.from,sell.code].includes(f.id) && !/cost|supplier|floor|gia von|gia san|nha cung cap/.test(fold(f.name+' '+f.id)) && ['text','long','choice'].includes(f.type))
  const head=[prefix+table.id+']',(vi?'Sản phẩm':'Product')+' ('+fixed+')',...context.map(f=>f.name+' ('+fixed+')'),...fields.map(f=>[f.name,f.fact?.unit,'[field:'+f.id+']'].filter(Boolean).join(' '))]
  const cells=[head,...rows.map(({one,ids})=>[one.code,one.name,...context.map(f=>textIn(table,one.row,f.id).slice(0,200)),...fields.map(f=>ids.has(f.id)?'':skipCell)])]
  return {cells,fields,offset:2+context.length}
}
const col=(n:number):string=> (n>=26?col(Math.floor(n/26)-1):'')+String.fromCharCode(65+n%26)
export function gapBook(all:readonly Thing[],table:Table,lang:Lang,plan:ReturnType<typeof gapSheet>,at=Date.now()) {
  const vi=lang==='vi', day=new Date(at).toISOString().slice(0,10), sell=table.sell!, own=all.filter(one=>one.table.id===table.id)
  const lists: NonNullable<Sheet['lists']> = []
  const first:Sheet={name:vi?'Còn thiếu':'Missing',head:plan.cells[0]!,rows:plan.cells.slice(1),lists}
  const guide:Sheet={name:vi?'Hướng dẫn':'Guide',head:[table.name,day],rows:[
    [vi?'Chỉ điền ô trống ở trang đầu. Giữ nguyên mã và tiêu đề.':'Fill blanks on the first sheet only. Keep codes and headings.'],
    [vi?'Bỏ qua dấu gạch ngang và các cột chỉ đọc.':'Ignore dashes and read-only columns.'],
    [vi?'Yêu cầu cho trợ lý: Chỉ dùng dữ liệu đã xác minh, chọn tên theo danh sách, không sửa mã hoặc ô có dữ liệu.':'Prompt for an assistant: Use verified facts only. Use the listed names. Keep all codes and populated cells unchanged.'],
    [vi?'Dùng đơn vị ghi trên cột. Không đoán dữ liệu thiếu.':'Use the unit in the heading. Leave unknown facts blank.'],
  ]}
  const sheets=[first,guide]
  for(const [id,name] of [[sell.brand,vi?'Hãng':'Brands'],[sell.group,vi?'Nhóm':'Groups'],[sell.specs?.kind,vi?'Loại':'Categories']] as const) {
    const f=possibleGaps(table).find(c=>c.id===id), groups=new Map<string,{label:string; examples:string[]; count:number}>()
    for(const option of f?.options ?? [])groups.set(option.id,{label:option.label,examples:[],count:0})
    if(f)for(const one of own) {
      const key=String(one.row.values[f.id] ?? ''),label=textIn(table,one.row,f.id)
      if(!key || !label)continue
      const info=groups.get(key) ?? {label,examples:[],count:0}
      info.count++;if(info.examples.length<3)info.examples.push(one.name);groups.set(key,info)
    }
    const rows=[...groups].map(([key,v])=>[key,v.label,v.count,v.examples.join(' · '),(f?.help || v.label+' · '+v.examples.join(', ')).slice(0,600),day])
    sheets.push({name,head:vi?['Mã','Tên','Số lượng','Ví dụ','Mô tả','Ngày']:['Code','Name','Count','Examples','Definition','Date'],rows})
    const x=plan.fields.findIndex(c=>c.id===id)
    if(x>=0 && rows.length && first.rows.length) {
      const letter=col(plan.offset+x)
      lists.push({range:letter+'2:'+letter+(first.rows.length+1),sheet:name,last:rows.length+1})
    }
  }
  return bookOf(sheets,at)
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
