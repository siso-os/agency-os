// origin: siso build. The pictures of one record: looked at large, shrunk and kept as stored file references, never inline base64.
import { useEffect, useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, type Box } from './box.ts'
import { newId } from './model.ts'
import { useShots } from './use-shots.ts'
import { words } from './words.ts'
import './shots.css'

const useT = words({ photo: 'Add a picture', drop: 'Take away' }, { photo: 'Thêm ảnh', drop: 'Bỏ' })
const MOST = 6
export const MAX_SHOT_BYTES = 500 * 1024
const SIDES = [1400, 1120, 896, 640] as const
const QUALITIES = [0.82, 0.72, 0.6, 0.48] as const

/** Inline data-URI images must never be persisted into SQLite record JSON. */
export const isInlineImage = (value: string): boolean => /^data:image\//i.test(value.trim())

/** Drops any inline base64 image URIs before saving shot references on a record. */
export const storedShots = (shots: readonly string[]): string[] => {
  const clean: string[] = []
  for (const one of shots) !isInlineImage(one) && clean.push(one)
  return clean
}

const canvasBlob = (sheet: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((done) => sheet.toBlob(done, type, quality))

/** Shrinks an image file on a canvas until it fits within `maxBytes` (default 500 KB). */
export async function shrinkShot(file: Blob, maxBytes = MAX_SHOT_BYTES): Promise<Blob> {
  const bitmap = typeof createImageBitmap === 'function'
    ? await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file).catch(() => null))
    : null
  const sheet = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const ctx = bitmap && sheet ? sheet.getContext('2d') : null
  if (!bitmap || !sheet || !ctx) {
    bitmap?.close()
    return file.size > 0 && file.size <= maxBytes ? file : Promise.reject(new Error('Picture exceeds 500 KB limit'))
  }
  try {
    const { width, height } = bitmap
    const longest = Math.max(width, height) || 1
    for (const side of SIDES) {
      const scale = Math.min(1, side / longest)
      sheet.width = Math.max(1, Math.round(width * scale))
      sheet.height = Math.max(1, Math.round(height * scale))
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, sheet.width, sheet.height)
      for (const quality of QUALITIES) {
        const blob = (await canvasBlob(sheet, 'image/webp', quality)) ?? (await canvasBlob(sheet, 'image/jpeg', quality))
        if (blob && blob.size > 0 && blob.size <= maxBytes) return blob
      }
    }
    throw new Error('Picture exceeds 500 KB limit')
  } finally {
    sheet.width = 0
    sheet.height = 0
    bitmap.close()
  }
}

/** Shrinks an image (<= 500 KB) and writes it via file storage, returning a `kept:<id>` reference. */
export async function keepShot(source: Pick<Box['source'], 'keepFile'>, file: Blob, maxBytes = MAX_SHOT_BYTES): Promise<string> {
  if (!source.keepFile) throw new Error('File storage is unavailable')
  const blob = await shrinkShot(file, maxBytes)
  if (blob.size > maxBytes) throw new Error('Picture exceeds 500 KB limit')
  const id = newId()
  await source.keepFile(id, blob)
  return `kept:${id}`
}

/** Where a kept file is drawn from. One that carries its own image (the example's) has no bytes on a server to ask for. */
export function drawnAt(box: Box, id: string, /** A smaller one will do, where there is one. */ wide?: 320): string | undefined {
  return box.one('file', id)?.url ?? box.source.fileAt?.(id, wide)
}

/** Pictures in a row, and one more from the camera. */
export function Shots({ shots, onChange, label }: { shots: string[] | undefined; onChange?: (next: string[]) => void; label: string }) {
  const box = useBox(), t = useT(), own = useShots(shots), { toast } = useToast(), [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<{ id: string; url: string }[]>([])
  const pendingRef = useRef(pending)
  pendingRef.current = pending
  useEffect(() => () => { for (const one of pendingRef.current) URL.revokeObjectURL(one.url) }, [])
  const all = shots ?? []
  const put = async (files: FileList | null) => {
    const picked = files?.length && onChange ? [...files].slice(0, Math.max(0, MOST - all.length)) : []
    const previews = picked.length && typeof URL.createObjectURL === 'function' ? picked.map((one, n) => ({ id: `${Date.now()}-${n}`, url: URL.createObjectURL(one) })) : []
    return picked.length && onChange
      ? (async () => {
          setPending(previews)
          setBusy(true)
          try {
            const kept = await Promise.all(picked.map((one) => keepShot(box.source, one)))
            onChange([...storedShots(all), ...kept])
          } catch {
            toast({ type: 'error', title: t.photo })
          } finally {
            for (const one of previews) URL.revokeObjectURL(one.url)
            setPending([])
            setBusy(false)
          }
        })()
      : undefined
  }
  return !all.length && !pending.length && !onChange ? null : (
    <div className="ws-shots" role="group" aria-label={label}>
      {all.map((one, n) => {
        const src = own[one] ?? (one.startsWith('kept:') ? drawnAt(box, one.slice(5)) : one)
        return <span key={one.slice(-40) + n}>{src ? <a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={`${label} ${n + 1}`} /></a> : <i />}{onChange ? <button type="button" aria-label={t.drop} onClick={() => onChange(storedShots(all.slice(0, n).concat(all.slice(n + 1))))}><X aria-hidden="true" /></button> : null}</span>
      })}
      {pending.map((one, n) => <span key={one.id} data-busy=""><img src={one.url} alt={`${label} ${all.length + n + 1}`} /></span>)}
      {onChange && all.length + pending.length < MOST ? <label data-busy={busy || undefined}><Camera aria-hidden="true" /><span>{t.photo}</span><input type="file" className="sr-only" accept="image/*" capture="environment" multiple onChange={(event) => { void put(event.target.files); event.target.value = '' }} /></label> : null}
    </div>
  )
}
