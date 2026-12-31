// origin: a partner's rules, taken over and set on our own box. Products that look like one written down twice: held beside each other by the same engine that
// reads suppliers' lists, so a colour, a size or a maker that differs is a no. What somebody said is not the same is never asked again. No page in here.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { NameRule } from './join-guard.ts'
import type { Row } from '../base/model.ts'
import { find, indexOf, knownOf, type Index, type Ours, type Theirs } from '../supply/match/search.ts'
import { sideOf } from '../supply/match/side.ts'
import { oursOf } from '../supply/work.ts'

/** `code`: the same code stands on both. `name`: what they say of themselves agrees. */
export interface Twin { a: string; z: string; why: 'code' | 'model' | 'name'; model?: string; score: number }
const LEAST = 75
const plain = (name: string) => fold(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const theirs = (one: Ours): Theirs => ({ ...one, code: one.codes[0] ?? '' })
function taught(name:string,rules:NameRule[]) {
  let words=' '+plain(name)+' '
  for(const rule of rules) {
    const from=' '+plain(rule.from)+' ', to=' '+plain(rule.to)+' '
    if(rule.kind==='synonym')words=words.replaceAll(from,to)
    else if(words.startsWith(from))words=to+words.slice(from.length)
  }
  return words.trim()
}
export function shelfIn(box: Box, table?:string): Index {
  const rules=new Map(box.all('table').map(t=>[t.id,t.sell?.names ?? []]))
  const all=oursOf(box).flatMap(one=>{
    const id=box.one('row',one.id)?.table
    if(!id || (table && table!==id))return []
    const names=rules.get(id)
    return names?.length ? [{...one,name:taught(one.name,names)}] : [one]
  })
  const index=indexOf(all, knownOf(all, [], { viet: box.one('house', 'house')?.lang === 'vi' }))
  if(table)learned.set(index,rules.get(table) ?? [])
  return index
}
const different=(a?:string,b?:string)=>!!a && !!b && plain(a)!==plain(b)
const clash=(a:Ours,b:Ours)=>different(a.brand,b.brand) || different(a.colour,b.colour) || different(a.size,b.size)
function models(one:Ours) {
  const brand=plain(one.brand ?? '').replaceAll(' ','').toUpperCase()
  const tokens=[...(one.models ?? []).filter((t): t is string => !!t),...one.name.split(/[^\p{L}\p{N}-]+/u)]
  return tokens.map(t=>t.toUpperCase().replace(/[- ]/g,'')).filter(t=>t!==brand && /[A-Z]/.test(t) && /\d/.test(t) && !/^\d+(?:MM|CM|M|KG|G|L|ML|W|KW|V|HZ|IN)$/.test(t))
}
const learned=new WeakMap<Index,NameRule[]>()
const exact=new WeakMap<Index,Map<string,Ours[]>>()
function matches(index:Index) {
  const saved=exact.get(index)
  if(saved)return saved
  const items=new Map<string,Ours[]>()
  const add=(key:string,row:Ours)=>{const group=items.get(key) ?? [];group.push(row);items.set(key,group)}
  for(const row of index.things.values()) {
    for(const code of row.codes)add('code:'+code,row)
    for(const model of models(row))add('model:'+model,row)
    add('name:'+plain(row.name),row)
  }
  exact.set(index,items)
  return items
}
/** A shared code is strongest. Otherwise a size, colour or brand disagreement rules the pair out. */
function twinOf(index: Index, one: Ours, not: ReadonlySet<string>, within:(id:string)=>boolean=()=>true): Omit<Twin, 'a'> | undefined {
  const items=matches(index), name=plain(one.name)
  const get=(key:string,code=false)=>items.get(key)?.find(other=>!not.has(other.id) && within(other.id) && (code || !clash(one,other)))
  for(const code of one.codes) {
    const other=get('code:'+code,true)
    if(other)return {z:other.id,why:'code',score:100}
  }
  for(const model of models(one)) {
    const other=get('model:'+model)
    if(other)return {z:other.id,why:'model',score:100,model}
  }
  if(!name.includes(' '))return
  const named=get('name:'+name)
  if(named)return {z:named.id,why:'name',score:100}
  const met=find(index,theirs(one),sideOf(index.known,theirs(one)),{not})
  const other=met && index.things.get(met.row)
  return met && other && !clash(one,other) && met.score>=LEAST ? {z:met.row,why:'name',score:met.score} : undefined
}
const saidNot = (row: Row | undefined, all: readonly Row[]): string[] => (row ? [row.id, ...(row.unlike ?? []), ...all.flatMap((one) => (one.unlike?.includes(row.id) ? [one.id] : []))] : [])
/** Every two that look like one, the surest first, each of them once. */
export function twinsIn(box: Box, index = shelfIn(box)): Twin[] {
  const seen = new Set<string>(), out: Twin[] = [], rows = new Map(box.all('row').map((one) => [one.id, one])), marked = [...rows.values()].filter((one) => one.unlike), family = new Map(box.all('table').flatMap((one) => (one.sell?.family ? [[one.id, one.sell.family] as const] : []))), kin = new Map<string, string[]>()
  const of = (id: string) => { const row = rows.get(id), field = row && family.get(row.table), word = field && row.values[field]; return word ? `${row.table} ${String(word)}` : '' }
  for (const id of index.things.keys()) { const key = of(id); if (key) kin.set(key, [...(kin.get(key) ?? []), id]) }
  for (const one of index.things.values()) {

    // The kinds of one product are alike and meant to be: they are not two of the same.
    const met = twinOf(index, one, new Set([...saidNot(rows.get(one.id), marked), ...(kin.get(of(one.id)) ?? [])]),id=>rows.get(id)?.table===rows.get(one.id)?.table); if (!met || rows.get(met.z)?.table !== rows.get(one.id)?.table) continue
    out.push({ a: one.id, ...met })
  }
  const rank={code:0,model:1,name:2}
  return out.sort((a,z)=>rank[a.why]-rank[z.why] || z.score-a.score || a.a.localeCompare(z.a)).filter(pair=>{
    if(seen.has(pair.a) || seen.has(pair.z))return false
    seen.add(pair.a);seen.add(pair.z);return true
  })
}
/** Somebody writes one down: is it here already? Said by its name, and its code when there is one. */
export function likeThis(index: Index, { name, code = '' }: { name: string; code?: string }): string | undefined {
  if (plain(name).length < 3 && !code) return undefined
  const rules=learned.get(index)
  return twinOf(index, { id: '', name:rules?.length ? taught(name,rules) : name, codes: code ? [code] : [] }, new Set())?.z
}
/** They only look alike. */
export const sayUnlike = (box: Box, a: string, z: string) => { const row = box.one('row', a); if (row) box.patch('row', a, { unlike: [...new Set([...(row.unlike ?? []), z])], by: box.me, at: Date.now() }) }
