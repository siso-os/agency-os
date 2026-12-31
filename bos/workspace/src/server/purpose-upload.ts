// origin: workspace. The normal PUT checks the session, origin, ownership and View As
// before pulling the body, then checks the session again before calling putFile.
// Stage the payload privately and pass only its signature through that bounded reader.
import { AsyncLocalStorage } from 'node:async_hooks'
import { streamUpload, UploadError, uploadPolicy, type UploadCaps } from '../base/upload.ts'
import { plain } from '../found/plain.ts'
import { Shut } from './ways.ts'
import type { Keep } from './sql.ts'
import type { Served } from './server.ts'

const STRIP_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/** `caps`: the sizes the business set, or a way to read them as they stand at that moment. */
export function purposeUploads(store: Keep, caps: UploadCaps | (() => UploadCaps) = {}) {
  type Stage = { key: string; id: string; type: string; ready: boolean }
  const active = new AsyncLocalStorage<Stage>()
  const keep: Keep = {
    ...store,
    async file(id) {
      // The PUT preflight needs only the owner. Avoid assembling an existing
      // large file in memory before we can even reject an oversized replacement.
      const stage = active.getStore()
      if (!stage || stage.id !== id || stage.ready) return store.file(id)
      return store.beside(run => {
        const old = [...run('SELECT who, type FROM files WHERE id = ?', id)][0]
        return old ? { by: String(old.who), type: String(old.type), bytes: new Uint8Array() } : null
      })
    },
    async putFile(id, file) {
      const stage = active.getStore()
      if (!stage || stage.id !== id) return store.putFile(id, file)
      if (!stage.ready) throw new Error('Incomplete upload')
      await store.beside(run => {
        const old = [...run('SELECT who FROM files WHERE id = ?', id)][0]
        if (old && old.who !== file.by) throw new Shut(403, 'File owner changed')
        run('DELETE FROM pieces WHERE id = ?', id)
        run('INSERT OR REPLACE INTO files (id, type, who, at, bytes) VALUES (?, ?, ?, ?, ?)', id, stage.type, file.by, Date.now(), file.bytes)
        run('INSERT INTO pieces (id, n, bytes) SELECT ?, n, bytes FROM upload_parts WHERE batch = ?', id, stage.key)
      })
    },
  }
  const wrap = (handle: Served['fetch']): Served['fetch'] => async (request, from) => {
    const url = new URL(request.url), id = /^\/api\/files\/([\w-]{1,80})$/.exec(url.pathname)?.[1]
    if (!id || request.method !== 'PUT' || !url.searchParams.has('purpose')) return handle(request, from)
    const body = request.body
    if (!body) return new Response(null, { status: 415 })
    let policy: ReturnType<typeof uploadPolicy>
    try {
      policy = uploadPolicy(url.searchParams.get('purpose')!, url.searchParams.get('name') ?? '', request.headers.get('content-type') ?? '', typeof caps === 'function' ? caps() : caps)
    } catch (error) {
      void body.cancel().catch(() => {})
      return new Response(null, { status: error instanceof UploadError ? error.status : 415 })
    }
    const stage: Stage = { key: crypto.randomUUID(), id, type: policy.type, ready: false }
    let started = false
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        started = true
        await store.beside(run => {
          run('CREATE TEMP TABLE IF NOT EXISTS upload_parts (batch TEXT, n INTEGER, bytes BLOB, PRIMARY KEY(batch,n)) WITHOUT ROWID')
        })
        let signature: Uint8Array | undefined, n = 0
        const stripImage = STRIP_IMAGE_TYPES.has(policy.type)
        const chunks: Uint8Array[] = []
        let total = 0
        try {
          await streamUpload(body, policy, async bytes => {
            if (stripImage) {
              chunks.push(bytes.slice())
              total += bytes.length
              return
            }
            if (!signature) { signature = bytes; return }
            for (let at = 0; at < bytes.length; at += 1024 * 1024) {
              const piece = bytes.slice(at, at + 1024 * 1024)
              await store.beside(run => { run('INSERT INTO upload_parts VALUES (?, ?, ?)', stage.key, ++n, piece) })
            }
          }, request.headers.get('content-length'))
          if (stripImage) {
            const raw = new Uint8Array(total)
            let offset = 0
            for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.length }
            const clean = plain(raw, policy.type)
            signature = clean.slice(0, Math.min(12, clean.length))
            const rest = clean.subarray(signature.length)
            for (let at = 0; at < rest.length; at += 1024 * 1024) {
              const piece = rest.slice(at, at + 1024 * 1024)
              await store.beside(run => { run('INSERT INTO upload_parts VALUES (?, ?, ?)', stage.key, ++n, piece) })
            }
          }
          stage.ready = true
          controller.enqueue(signature!)
        } catch (error) {
          if (!(error instanceof UploadError)) throw error
          controller.error(new Shut(error.status, error.message))
          return
        }
        controller.close()
      },
    }, { highWaterMark: 0 })
    const headers = new Headers(request.headers)
    headers.delete('content-length')
    const checked = new Request(request.url, { method: 'PUT', headers, body: stream, signal: request.signal, duplex: 'half' } as RequestInit)
    try {
      return await active.run(stage, () => handle(checked, from))
    } finally {
      if (started) await store.beside(run => { run('DELETE FROM upload_parts WHERE batch = ?', stage.key) })
      else void body.cancel().catch(() => {})
    }
  }
  return { keep, wrap }
}
