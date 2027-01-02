// Store only the changed cells. A receipt travels with the rows even when they came from a paste.
import { holdersOf } from './holders.ts'
import { same } from '../base/merge.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { newId, type Row } from '../base/model.ts'

export const week = 7 * 86400000
export type CellChange = {field:string; was?:unknown; now?:unknown}
export interface ProductLine { row:string; cells:CellChange[]; version:number; made?:true }
export interface ProductRun {
  id:string; at:number; by:string; kind:'fill'|'prices'|'kinds'|'group'|'ungroup'|'split'
  lines:ProductLine[]
  /** Several made with one press carry one word. */ with?:string
  backs?: {by:string; at:number; rows:string[]}[]
}

export function differences(was: Row | undefined, now: Row): CellChange[] {
  const prior = was?.values ?? {}
  return Object.keys({...prior,...now.values}).filter(field => !same(prior[field],now.values[field]))
    .map(field => ({field,was:prior[field],now:now.values[field]}))
}

export function record<T>(box:Box, kind:ProductRun['kind'], ids:Iterable<string>, write:()=>T, made?:(result:T)=>string[], together?:string):T {
  const before = new Map([...ids].map(id=>[id,box.one('row',id)]))
  return box.together(()=>{
    const result = write(), lines:ProductLine[] = []
    for (const id of made?.(result) ?? []) before.set(id,undefined)
    for (const [id,was] of before) {
      const row = box.one('row',id)
      if (!row || row === was) continue
      const cells = differences(was,row)
      if (cells.length) lines.push({row:id,cells,version:row.at,...(!was ? {made:true} : {})})
    }
    if (lines.length) box.receipt('productRun',{id:newId(),kind,by:box.me,at:Date.now(),lines,...(together?{with:together}:{})})
    return result
  })
}

export function unchanged(here:World, line:ProductLine, used = holdersOf(here,new Set(line.made?[line.row]:[]))) {
  const current = here.one('row',line.row)
  return !!current && !current.bin && !current.joined && current.at === line.version &&
    line.cells.every(c=>same(current.values[c.field],c.now)) && !(line.made && used.has(line.row))
}
export function restored(row:Row, line:ProductLine, by:string, at:number):Row {
  if (line.made) return {...row,by,at,bin:at}
  const values = {...row.values}
  for (const c of line.cells) {
    if (c.was === undefined) delete values[c.field]
    else values[c.field] = c.was
  }
  return {...row,values,by,at}
}
