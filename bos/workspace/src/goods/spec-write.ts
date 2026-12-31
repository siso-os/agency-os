// A dedicated key may submit proposals, never edit a product. The server gives us the key owner's filtered seat.
import type { Box } from '../base/box.ts'
import { newId, type Row } from '../base/model.ts'
import { propose, type Evidence } from './offers.ts'
import { missing } from './specs.ts'

const object = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v)
const code = (value:unknown) => typeof value==='string' ? value.trim().toLowerCase() : ''
export async function postSpecs(box:Box, key:string, data:Record<string,unknown>) {
  const { products, dry_run=false } = data
  if (!Array.isArray(products) || !products.length || products.length>500 || typeof dry_run!=='boolean') return Response.json({error:'products'}, {status:400})
  const tables=new Map(box.all('table').filter(t=>t.sell?.code).map(t=>[t.id,t])), byCode=new Map<string,Row|null>()
  for(const row of box.all('row')) {
    const table=tables.get(row.table)
    if(!table || row.bin || row.joined)continue
    const sku=code(row.values[table.sell!.code!])
    if(sku)byCode.set(sku,byCode.has(sku) ? null : row)
  }
  const seen=new Set<string>(), inputs:Evidence[]=[]
  let total=0
  for(const item of products) {
    if(!object(item) || !object(item.facts) || !code(item.sku) || seen.has(code(item.sku)) || typeof item.ref!=='string' || !item.ref.trim() || item.ref.length>1000)
      return Response.json({error:'product'}, {status:400})
    const sku=code(item.sku),row=byCode.get(sku)
    seen.add(sku)
    for(const [field,raw] of Object.entries(item.facts)) {
      total++
      if(!row || !missing(row.values[field]))continue
      const table=tables.get(row.table)!, column=table.fields.find(f=>f.id===field)
      if(!column || field===table.sell!.code)continue
      const value=object(raw) ? raw.value : raw, unit=object(raw) ? raw.unit : undefined
      if((typeof value!=='string' && typeof value!=='number') || (unit!==undefined && (typeof unit!=='string' || !unit.trim() || !column.fact?.unit)))continue
      inputs.push({source:'external',ref:item.ref.trim(),row:row.id,field,value:unit ? value+' '+unit : value})
    }
  }
  const batch=newId(), added=propose(box,inputs,{key,batch,dry:dry_run})
  if(!dry_run && added.length && (await box.settled()).state!=='saved')return Response.json({error:'changed'},{status:409})
  return Response.json({dry_run, proposed:added.length, skipped:total-added.length,...(!dry_run && added.length ? {batch} : {})})
}
