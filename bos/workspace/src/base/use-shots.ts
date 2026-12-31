// origin: siso build. Pictures kept in the source's files, as addresses a page can draw.
import { useEffect, useState } from 'react'
import { useBox } from './box.ts'

/** Addresses a page can draw: what lies in the source's files is opened, what is a picture already stays as it is. */
export function useShots(shots: string[] | undefined): Record<string, string> {
  const box = useBox(), [own, setOwn] = useState<Record<string, string>>({}), key = (shots ?? []).filter((one) => one.startsWith('kept:')).join('\n')
  useEffect(() => {
    if (!key) return
    let left = false; const made: string[] = []
    void Promise.all(key.split('\n').map(async (one) => { const file = await box.source.openFile?.(one.slice(5)); if (!file || left) return []; const url = URL.createObjectURL(file); made.push(url); return [[one, url] as const] })).then((all) => { if (!left) setOwn(Object.fromEntries(all.flat())) })
    return () => { left = true; for (const url of made) URL.revokeObjectURL(url) }
  }, [box, key])
  return own
}
