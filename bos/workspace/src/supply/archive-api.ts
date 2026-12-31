// Only this authenticated route can address the nested keys. They are outside /files/<id>.
import type { Box } from '../base/box.ts'
import { newId, type Change } from '../base/model.ts'
import { works } from '../base/line.ts'
import type { ScopedFiles, ServerHere } from '../base/server-kind.ts'
import { limitsOf, noSupplierPrices } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { shelves } from '../buying/find.ts'
import type { Keep } from '../server/sql.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import { openSheets } from '../sheets-in/xlsx.ts'
import { CHUNK, MAX_FILE, differences, type Original, type Reading } from './archive.ts'
import { PARTS, readList, type List } from './read.ts'
import { readInto } from './lists.ts'
import type { Supply, SupplyMap } from './kinds.ts'
import type { Scales } from './units.ts'

type Store = Pick<Keep,'file' | 'putFile'>
export type Upload = { token: string; who: string; name: string; type: string; size: number; received: number; at: number; chunks: Uint8Array[] }
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control':'no-store' } })
const failed = (status: number) => reply({},status)
const keyOf = (one: Supply, id: string) => encodeURIComponent(one.id) + '/' + id
const digest = async (bytes: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n => n.toString(16).padStart(2,'0')).join('')
const signature = (reading: Reading) => JSON.stringify([reading.tab, ...PARTS.map(k => reading.map[k]), reading.scales.price, reading.scales.sell])
const settings = (list: List): Reading => ({ map:list.map, scales:list.scales ?? {}, tab:list.tab })
function valid({map, scales, tab}: Reading) {
  if (!map || typeof map !== 'object' || !scales || typeof scales !== 'object' || (tab !== undefined && typeof tab !== 'string')) return false
  const used = new Set<string>()
  for (const [k,v] of Object.entries(map)) {
    if (!PARTS.some(p => p === k) || typeof v !== 'string' || !v || v.length > 500) return false
    if (used.has(v) && !((k === 'bars' || k === 'code') && map.bars === map.code)) return false
    used.add(v)
  }
  return !!(map.code || map.bars || map.model || map.name) && Object.entries(scales).every(([k,v]) => ['price','sell'].includes(k) && [1,1000,1000000].includes(v))
}
async function parse(bytes: Uint8Array<ArrayBuffer>, name: string, currency: string, reading: Reading) {
  if (!valid(reading)) return
  try {
    const sheets = await openSheets(new File([bytes],name),cellsOf,{supplier:true})
    const list = readList(sheets,{ currency, fixed:true, ...reading })
    if ('wrong' in list || list.needsUnit?.length || PARTS.some(k => list.map[k] !== reading.map[k])) return
    return list
  } catch { return }
}
function linkFile(next: Supply, file: Original, list: List) {
  const latest = next.reads.at(-1)!
  latest.fileId = file.id
  const updated = { ...file, rows:list.lines.length, applied:settings(list), draft:undefined }
  const originals = next.originals ?? []
  return { ...next, originals: originals.some(o=>o.id === file.id)
    ? originals.map(o=>o.id === file.id ? updated : o)
    : [...originals,updated] }
}

async function keepScoped(files: ScopedFiles, next: Supply, list: List, bytes: Uint8Array<ArrayBuffer>, type: string, name: string) {
  const id = await digest(bytes), old = next.originals?.find(o => o.id === id)
  const { by, at } = next.reads.at(-1)!
  const file = old ?? { id, name, type, bytes:bytes.length, by, at, rows:list.lines.length, applied:settings(list) }
  if (!old) await files.put(keyOf(next,id),{bytes,type,by})
  return linkFile(next,file,list)
}

// Both hand uploads and the supplier's delivery address keep the exact input, once per list.
export async function keepOriginal(keep: Store, next: Supply, list: List, bytes: Uint8Array<ArrayBuffer>, type: string, name: string) {
  return keepScoped({ get: k => keep.file('supplier/' + k), put: (k, f) => keep.putFile('supplier/' + k, f) }, next, list, bytes, type, name)
}

export async function supplierFilesCall(
  pending: Map<string, Upload>,
  here: ServerHere,
  who: string,
  files: ScopedFiles,
  own: (id: string) => Supply | undefined,
  input: Record<string, unknown>,
  commit: (changes: Change[]) => Promise<boolean>,
): Promise<Response> {
  const me = here.one('person',who)
  if (!me || !works(me)) return failed(403)
  const limits = limitsOf(here,me), tables = shelves(here)
  const upload = limits.every(({roles}) => !tables.length || tables.some(t => roles.some(r => tableLot(r,t.id).change)))
  const { action, token, size, data, offset } = input
  if (action !== 'download' && action !== 'columns' && action !== 'diff' && !upload) return failed(403)
  for (const [k,u] of pending) if (Date.now() - u.at > 15*60_000) pending.delete(k)
  const stage = typeof token === 'string' ? pending.get(token) : undefined
  if (action === 'start') {
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > MAX_FILE) return failed(413)
    if (typeof input.name !== 'string' || !input.name || input.name.length > 255 || typeof input.type !== 'string') return failed(422)
    for (const [k,u] of pending) if (u.who === who) pending.delete(k)
    const id = newId()
    pending.set(id,{token:id,who,name:input.name,type:input.type.slice(0,150),size,received:0,chunks:[],at:Date.now()})
    return reply({token:id})
  }
  if (action === 'chunk') {
    if (!stage || stage.who !== who || stage.token !== token) return failed(403)
    if (typeof data !== 'string' || data.length > 4*Math.ceil(CHUNK/3)) return failed(413)
    let chunk: Uint8Array
    try { chunk = Uint8Array.from(atob(data),c => c.charCodeAt(0)) } catch { return failed(422) }
    if (offset !== stage.received || chunk.length !== Math.min(stage.size-stage.received,CHUNK) || !chunk.length) return failed(409)
    stage.chunks.push(chunk); stage.received += chunk.length
    return reply({})
  }
  const one = typeof input.source === 'string' ? own(input.source) : undefined
  if (!one) return failed(403)
  const save = async (next: Supply, result: object = {}) => {
    await commit([{ id: newId(), of: 'supply', item: one.id, was: one, now: next, by: who, at: Date.now() }])
    return reply(result)
  }
  if (action === 'commit') {
    if (!stage || stage.who !== who || token !== stage.token || stage.received !== stage.size) return failed(403)
    if (input.previous !== one.reads.at(-1)?.id) return failed(409)
    const bytes = new Uint8Array(stage.size)
    stage.chunks.forEach((part,i) => bytes.set(part,i*CHUNK))
    const reading = { map: input.map as SupplyMap, scales:input.scales as Scales, tab: input.tab as string | undefined }
    const list = await parse(bytes,stage.name,one.currency,reading)
    if (!list) return failed(422)
    const next = readInto(one,list,{ by:who,at:Date.now(),file:stage.name,replaceList:typeof input.replace === 'boolean' ? input.replace : undefined })
    const result = await keepScoped(files,next,list,bytes,stage.type,stage.name)
    pending.delete(stage.token)
    return save(result)
  }
  if (noSupplierPrices(here,limits)) return failed(403)
  const file = one.originals?.find(o => o.id === input.file)
  if (!file) return failed(404)
  const stored = await files.get(keyOf(one,file.id))
  if (!stored || await digest(stored.bytes) !== file.id) return failed(409)
  const log = (kind: 'supply_file_downloaded' | 'supply_file_mapped') => ({kind,id:newId(),by:who,at:Date.now(),file:file.id})
  if (action === 'download') {
    await save({...one,fileEvent:log('supply_file_downloaded')})
    return new Response(stored.bytes,{headers:{'content-type':'application/octet-stream','content-disposition':'attachment','cache-control':'no-store','x-content-type-options':'nosniff'}})
  }
  const reading = file.draft ?? file.applied
  if (action === 'diff') {
    const other = one.originals?.find(o => o.id === input.other)
    if (!other) return failed(404)
    const next = await files.get(keyOf(one,other.id))
    if (!next || await digest(next.bytes) !== other.id) return failed(409)
    const a = await parse(stored.bytes,file.name,one.currency,file.applied), b = await parse(next.bytes,other.name,one.currency,other.applied)
    return a && b ? reply(differences(a.lines,b.lines)) : failed(422)
  }
  if (action === 'columns') {
    const list = await parse(stored.bytes,file.name,one.currency,reading)
    if (!list) return failed(422)
    return reply({reading, version:signature(reading), columns:list.headings.map((header,index) => ({index,header,samples:list.samples?.[index]?.map(v=>v.slice(0,160)) ?? []}))})
  }
  if ((action === 'map' || action === 'reread') && (input.version !== signature(reading) || input.previous !== one.reads.at(-1)?.id)) return failed(409)
  if (action === 'map') {
    const map = input.map as SupplyMap, scales = input.scales as Scales
    if (!valid({map,scales}) || (file.applied.map.code && !map.code && !map.bars && input.generate !== true)) return failed(422)
    const draft = { ...reading,map,scales }
    if (!await parse(stored.bytes,file.name,one.currency,draft)) return failed(422)
    return save({...one,map,fileEvent:log('supply_file_mapped'), originals:one.originals!.map(o => o.id === file.id ? {...o,draft} : o)}, {version:signature(draft)})
  }
  if (action === 'reread') {
    if (!one.reads.at(-1)?.wrong && one.reads.at(-1)?.fileId === file.id && signature(reading) === signature(file.applied)) return reply({ skipped:true })
    const list = await parse(stored.bytes,file.name,one.currency,reading)
    if (!list) return failed(422)
    return save(linkFile(readInto(one,list,{by:who,at:Date.now(),file:file.name}),file,list))
  }
  return failed(400)
}

// A single pending upload per uploader. The caller serializes requests with workspace writes.
export function fileRequests(box: Box, keep: Store, sees: (who: string, one: Supply) => boolean) {
  const pending = new Map<string,Upload>()
  const files: ScopedFiles = { get: k => keep.file('supplier/' + k), put: (k, f) => keep.putFile('supplier/' + k, f) }
  return (who: string, input: Record<string, unknown>) =>
    supplierFilesCall(pending, box, who, files, id => { const one = box.one('supply', id); return one && sees(who, one) ? one : undefined }, input, async (changes) => {
      box.together(() => { for (const c of changes) if (c.now) box.put(c.of, c.now) })
      await box.settled()
      return true
    })
}
