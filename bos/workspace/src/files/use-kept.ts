// origin: siso build. A kept file as an address the page can draw, given back when nothing shows it.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Board, Kept } from '../base/model.ts'
import { drawnAt } from '../base/shots.tsx'

/** How big, in one short word. */
export const sizeWords = (bytes: number) => (bytes < 1000 ? `${bytes} B` : bytes < 1_000_000 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`)
export function useKept(file: Pick<Kept, 'id' | 'url'> | undefined, on = true): string | null {
  const box = useBox(), [own, setOwn] = useState<{ id: string; url: string } | null>(null), id = file && !file.url && on ? file.id : null
  useEffect(() => {
    if (!id || !box.source.openFile) return
    let url = '', gone = false
    void box.source.openFile(id).then((blob) => { if (blob && !gone) { url = URL.createObjectURL(blob); setOwn({ id, url }) } })
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [box, id])
  return file?.url ?? (own && own.id === id ? own.url : null)
}
/** What a picture says it is, as an address the page can draw: `kept:<id>` stands for a file of ours. Null while it is being fetched. */
export function usePicture(ref: string | undefined, /** Drawn small: a smaller one will do. */ small = false): string | null | undefined {
  const box = useBox(), id = ref?.startsWith('kept:') ? ref.slice(5) : undefined, at = id ? drawnAt(box, id, small ? 320 : undefined) : undefined, own = useKept(id && !at ? box.one('file', id) ?? { id } : undefined)
  return id ? at ?? own : ref
}
/** A board's pictures as addresses the page can draw: uses `fileAt` when the host gives one, else opens each kept file once. */
export function usePictures(pictures: Board['pictures']): Record<string, string> {
  const box = useBox(), [own, setOwn] = useState<Record<string, string>>({})
  const key = Object.entries(pictures ?? {}).filter(([, one]) => one.url.startsWith('kept:') && !box.source.fileAt?.(one.url.slice(5))).map(([id, one]) => `${id} ${one.url.slice(5)}`).join('\n')
  useEffect(() => {
    if (!key) return
    let left = false; const made: string[] = []
    void Promise.all(key.split('\n').map(async (line) => { const [id = '', kept = ''] = line.split(' '), file = await box.source.openFile?.(kept); if (!file || left) return []; const url = URL.createObjectURL(file); made.push(url); return [[id, url] as const] })).then((all) => { if (!left) setOwn(Object.fromEntries(all.flat())) })
    return () => { left = true; for (const url of made) URL.revokeObjectURL(url) }
  }, [box, key])
  return { ...Object.fromEntries(Object.entries(pictures ?? {}).map(([id, one]) => [id, one.url.startsWith('kept:') ? box.source.fileAt?.(one.url.slice(5)) ?? '' : one.url]).filter(([, url]) => url)), ...own }
}
