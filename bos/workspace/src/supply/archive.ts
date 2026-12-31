// Transport for original price sheets. Chunks stay below the workspace JSON body limit.
import type { SupplyLine, SupplyMap } from './kinds.ts'
import type { Scales } from './units.ts'
import type { Source } from '../base/model.ts'

export const CHUNK = 1024 * 1024, MAX_FILE = 20 * CHUNK
export interface Reading { map: SupplyMap; scales: Scales; tab?: string }
export interface Original { id: string; name: string; type: string; bytes: number; by: string; at: number; rows: number; applied: Reading; draft?: Reading }
export interface Column { index: number; header: string; samples: string[] }
export type Send = NonNullable<Source['supplierFiles']>

export function differences(a: SupplyLine[], b: SupplyLine[]) {
  const old = new Map(a.map(l => [l.code, l]))
  const added: string[] = [], priceUp: string[] = [], priceDown: string[] = []
  for (const line of b) {
    const was = old.get(line.code)
    old.delete(line.code)
    if (!was) added.push(line.code)
    else if (line.price !== undefined && was.price !== undefined) {
      if (line.price > was.price) priceUp.push(line.code)
      if (line.price < was.price) priceDown.push(line.code)
    }
  }
  const removed = [...old.keys()]
  return { added, removed, priceUp, priceDown, counts: { added: added.length, removed: removed.length, priceUp: priceUp.length, priceDown: priceDown.length } }
}

export async function transfer(send: Send, file: File) {
  if (!file.size || file.size > MAX_FILE) throw Error('size')
  const start = await send({ action:'start', name:file.name, type:file.type, size:file.size })
  if (!start.ok) throw Error('start')
  const { token } = await start.json()
  for (let offset = 0; offset < file.size; offset += CHUNK) {
    const bytes = new Uint8Array(await file.slice(offset,offset + CHUNK).arrayBuffer())
    let data = ''
    for (let i = 0; i < bytes.length; i += 8192) data += String.fromCharCode(...bytes.subarray(i,i+8192))
    const sent = await send({ action:'chunk', token, offset, data:btoa(data) })
    if (!sent.ok) throw Error('chunk')
  }
  return token as string
}
