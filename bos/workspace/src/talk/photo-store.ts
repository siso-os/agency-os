// origin: siso build. A draft keeps stable file IDs. Only unsent bytes live here,
// scoped to this installation, person and draft, never in a shared room record.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'

const inHand = new Map<string,File>()
const key = (box:Box, at:string, id:string) => JSON.stringify([box.source.installationId,box.me,at,id])
let opening: Promise<IDBDatabase> | undefined
async function store<T>(mode:IDBTransactionMode, run:(table:IDBObjectStore)=>IDBRequest<T>):Promise<T> {
  const db = await (opening ??= new Promise<IDBDatabase>((resolve,reject) => {
    const open = indexedDB.open('ws-chat-uploads',1)
    open.onupgradeneeded = () => open.result.createObjectStore('files')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      db.onversionchange = () => {db.close(); opening = undefined}
      resolve(db)
    }
  }))
  return new Promise<T>((resolve,reject) => {
    const tx = db.transaction('files',mode), request = run(tx.objectStore('files'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

export function stageFile(box: Box, at:string, file:File, unavailable:()=>void) {
  const id = newId(), k = key(box,at,id)
  inHand.set(k,file)
  void store('readwrite', table => table.put(file,k)).then(() => inHand.delete(k), unavailable)
  return id
}

export function stagedFile(box:Box, at:string, id:string): Promise<File | undefined> {
  const k = key(box,at,id), held = inHand.get(k)
  return held ? Promise.resolve(held) : store<File | undefined>('readonly',table => table.get(k)).catch(()=>undefined)
}

export function discardFile(box:Box, at:string, id:string) {
  const k = key(box,at,id)
  inHand.delete(k)
  void store('readwrite',table => table.delete(k)).catch(()=>{})
}

// Hand the already decoded preview to the sent row during the same React commit.
// The tile and row each release their own reference, including on cancellation.
const previews = new WeakMap<Box,Map<string,{url:string; users:number}>>()
export function previewOf(box:Box,id:string) { return previews.get(box)?.get(id)?.url }
export function retainPreview(box:Box,id:string,file?:File) {
  let cache = previews.get(box)
  if (!cache) previews.set(box,cache = new Map())
  let entry = cache.get(id)
  if (!entry && file) cache.set(id,entry = {url:URL.createObjectURL(file),users:0})
  if (!entry) return
  const owned = entry
  owned.users++
  return () => queueMicrotask(() => {
    if (!--owned.users) { URL.revokeObjectURL(owned.url); cache.delete(id) }
  })
}
