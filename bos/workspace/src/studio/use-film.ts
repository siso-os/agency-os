// origin: siso build. Phone-first raw take upload queue hook: SHA-256 deduplication,
// JPEG EXIF/GPS metadata stripping via canvas re-encode (video kept raw with honest note),
// photo quality readout, sequential uploads that go on by themselves when the net is back, and the first still of a film.
import { useCallback } from 'react'
import { useBox } from '../base/box.ts'
import type { ClipPhotoScore } from '../base/model.ts'
import { useUploadQueue, type UploadJob } from '../base/upload.ts'
import { hasJpegExif } from './engine.ts'
import { analyzeRgb, LOOK_GRID } from './photo-look.ts'

export interface HandledFile {
  job: UploadJob
  stripped?: boolean
  photoScore?: ClipPhotoScore
  previewUrl?: string
}

export interface FilmNote { stripped?: boolean; score?: ClipPhotoScore; isVideo?: boolean }

/** Re-encode JPEG/PNG through canvas so EXIF/GPS tags are removed before upload. */
async function stripAndScoreImage(file: File): Promise<{ blob: Blob; stripped: boolean; score?: ClipPhotoScore }> {
  const buf = await file.arrayBuffer()
  const hadExif = file.type === 'image/jpeg' && hasJpegExif(new Uint8Array(buf))
  try {
    const bmp = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = bmp.width
    canvas.height = bmp.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bmp, 0, 0)
    const small = document.createElement('canvas')
    small.width = LOOK_GRID
    small.height = LOOK_GRID
    const sctx = small.getContext('2d')!
    sctx.drawImage(bmp, 0, 0, LOOK_GRID, LOOK_GRID)
    const img = sctx.getImageData(0, 0, LOOK_GRID, LOOK_GRID).data
    const rgb = new Uint8Array(LOOK_GRID * LOOK_GRID * 3)
    for (let i = 0, j = 0; i < img.length; i += 4, j += 3) {
      rgb[j] = img[i]!
      rgb[j + 1] = img[i + 1]!
      rgb[j + 2] = img[i + 2]!
    }
    const score = analyzeRgb(rgb, LOOK_GRID, LOOK_GRID)
    bmp.close()
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9)
    })
    return { blob, stripped: hadExif || true, score }
  } catch {
    return { blob: file, stripped: false }
  }
}

const once = (on: HTMLVideoElement, name: string) => new Promise<void>((done, wrong) => { on.addEventListener(name, () => done(), { once: true }); on.addEventListener('error', () => wrong(new Error('film')), { once: true }) })
const jpeg = (from: CanvasImageSource, wide: number, high: number) => new Promise<Blob | null>((done) => { const size = Math.min(1, 720 / Math.max(wide, high)), to = document.createElement('canvas'); to.width = Math.round(wide * size); to.height = Math.round(high * size); to.getContext('2d')?.drawImage(from, 0, 0, to.width, to.height); to.toBlob(done, 'image/jpeg', 0.8) })
/** What a picture or a film is: its shape, how long, and a still of it. Null where this browser cannot open it. */
export async function lookInto(file: Blob): Promise<{ wide: number; high: number; seconds?: number; still: Blob | null } | null> {
  const url = URL.createObjectURL(file)
  try {
    if (file.type.startsWith('image/')) { const pic = await createImageBitmap(file), out = { wide: pic.width, high: pic.height, still: await jpeg(pic, pic.width, pic.height) }; pic.close(); return out }
    const film = document.createElement('video'); film.muted = true; film.playsInline = true; film.preload = 'auto'; film.src = url
    await once(film, 'loadeddata')
    const long = Number.isFinite(film.duration) ? film.duration : undefined
    if (long && long > 0.6) { film.currentTime = Math.min(0.5, long / 3); await once(film, 'seeked') }
    return { wide: film.videoWidth, high: film.videoHeight, ...(long ? { seconds: long } : {}), still: await jpeg(film, film.videoWidth, film.videoHeight) }
  } catch { return null } finally { URL.revokeObjectURL(url) }
}
/** Keeps a file for one piece, with its own entry, and a still of it beside it. */
export function useKeep() {
  const box = useBox()
  return useCallback(async (clip: string, id: string, blob: Blob, name: string) => {
    if (!box.source.keepFile) throw new Error('off')
    const put = async (at: string, one: Blob, called: string) => { await box.source.keepFile!(at, one); box.put('file', { id: at, name: called, folder: null, type: one.type, size: one.size, by: box.me, at: Date.now(), of: `clip/${clip}` }) }
    const seen = await lookInto(blob)
    await put(id, blob, name)
    if (seen?.still) await put(`${id}-still`, seen.still, `${name}.jpg`)
    return { ...seen, still: seen?.still ? `kept:${id}-still` : undefined }
  }, [box])
}

export type KeepOne = (id: string, blob: Blob, shotId: string | undefined, sha: string, score: ClipPhotoScore | undefined, name: string) => Promise<void>
export function useFilmQueue(onKeep: KeepOne) {
  const uploads = useUploadQueue<undefined, FilmNote>({
    concurrency: 1,
    autoRetryOnline: true,
    prepare: async (file) => {
      const made = file.type.startsWith('image/') ? await stripAndScoreImage(file) : { blob: file as Blob, stripped: false, score: undefined }
      return {
        blob: made.blob,
        extra: { stripped: made.stripped, ...(made.score ? { score: made.score } : {}), isVideo: file.type.startsWith('video/') },
      }
    },
    send: async (item) => {
      await onKeep(item.id, item.blob, item.shotId, item.sha, item.extra?.score, item.file.name)
    },
  })

  const addFiles = useCallback(
    (files: Iterable<File> | null, shotId?: string) => uploads.addFiles(files, shotId ? { shotId } : undefined),
    [uploads.addFiles],
  )

  return {
    queue: uploads.queue,
    notes: uploads.extras,
    deduped: uploads.deduped,
    busy: uploads.busy,
    addFiles,
    retryOne: uploads.retryOne,
    retryFailed: uploads.retryFailed,
  }
}
