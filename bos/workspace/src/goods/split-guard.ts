import { plainCode } from '../base/code.ts'
import type { Row } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import type { ProductRun } from './receipt.ts'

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
    if(line.cells.some(c=>!allowed.has(c.field) && !(line.made && (c.field===sell.code || c.field===sell.online)))) return false
    if(sell.code && String(row.values[sell.code]??'').split(/[,;\s]+/).some(code=>(used.get(plainCode(code))?.size??0)>1)) return false
  }
  return true
}
