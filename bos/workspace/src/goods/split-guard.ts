import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import type { Row, Table } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import type { ProductRun } from './receipt.ts'

// What a colour of a model has in common with the others. Never what is one product's own: its codes, pictures, links, stock, and where it is shown.
const OWN=/\b(?:bar\s?code|ean|gtin|mpn|sku|serial|ma vach|ma hang|ma sp|haravan|shopify|link|url|web)\b/
export function sharedFields({fields,sell,stock}:Table):string[] {
  const own=new Set([fields[0]!.id,sell?.code,sell?.barcode,sell?.picture,sell?.model,sell?.online,sell?.family,...sell?.options??[],...sell?.channels?.map(c=>c.on)??[],stock?.field,stock?.place,stock?.until])
  return fields.filter(f=>!own.has(f.id) && !['picture','file','url','sum','live'].includes(f.type) && !OWN.test(fold(f.name))).map(f=>f.id)
}

// The visible catalogue may be stale or omit rows. Recheck every new code against all tables.
export function validSplit(here:ServerHere,run:ProductRun,rows:Map<string,Row|null>) {
  const used=new Map<string,Set<string>>(), families=new Map<string,number>()
  const add=(row:Row)=>{
    const sell=here.one('table',row.table)?.sell
    if(!sell || row.bin || row.joined) return
    const word=sell.family && row.values[sell.family]
    if(word) {
      const key=JSON.stringify([row.table,word])
      families.set(key,(families.get(key)??0)+1)
    }
    if(!sell.code) return
    for(const code of String(row.values[sell.code]??'').split(/[,;\s]+/).map(plainCode).filter(Boolean)) {
      const ids=used.get(code)??new Set<string>()
      ids.add(row.id)
      used.set(code,ids)
    }
  }
  for(const row of here.all('row')) add(row)
  const first=rows.values().next().value, table=first && here.one('table',first.table), sell=table?.sell
  if(!table || !first || !sell?.family || !run.lines.some(l=>!l.made)) return false
  const word=first.values[sell.family], allowed=new Set([table.fields[0]!.id,sell.family,...sell.options??[]])
  if(!word || rows.size<2 || rows.size>50) return false
  const shared=new Set(sharedFields(table)), kept=run.lines.flatMap(l=>l.made?[]:[here.one('row',l.row) ?? []].flat())
  for(const line of run.lines) {
    const row=rows.get(line.row)
    if(!row || row.table!==table.id || row.values[sell.family]!==word) return false
    if(line.made) {
      add(row)
      if(sell.online && row.values[sell.online]) return false
    } else {
      const prior=here.one('row',row.id)
      if(!prior || prior.bin || prior.joined || (families.get(JSON.stringify([row.table,prior.values[sell.family]]))??0)>1) return false
    }
    // Another colour of the same model may begin with what the product it came from says, and with nothing else.
    if(line.cells.some(c=>!allowed.has(c.field) && !(line.made && (c.field===sell.code || c.field===sell.online || shared.has(c.field) && kept.some(k=>same(k.values[c.field],c.now)))))) return false
    if(sell.code && String(row.values[sell.code]??'').split(/[,;\s]+/).some(code=>(used.get(plainCode(code))?.size??0)>1)) return false
  }
  return true
}
