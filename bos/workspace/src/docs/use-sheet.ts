// origin: siso build. What a page that is only read needs from the workspace: its pictures, its versions, and where to look first.
import { useEffect, useMemo, useState } from 'react'
import { useAll, useBox } from '../base/box.ts'
import type { Doc, Past } from '../base/model.ts'
import { remember } from './passages.ts'
import { opened } from './keeper.ts'
import { inTime, pastOf } from './past.ts'
import type { Block } from './write.ts'

const keptIn = (blocks: Block[]): string[] => blocks.flatMap((one) => [...(String(one.props?.url ?? '').startsWith('kept:') ? [String(one.props!.url)] : []), ...keptIn(one.children ?? [])])
/** The addresses of the pictures kept with the workspace, as each of them comes. */
export function useKept(blocks: Block[]): ReadonlyMap<string, string> {
  const box = useBox(), key = [...new Set(keptIn(blocks))].sort().join(), [all, setAll] = useState<ReadonlyMap<string, string>>(new Map())
  useEffect(() => {
    let on = true; const made: string[] = []
    for (const url of key ? key.split(',') : []) void box.source.openFile?.(url.slice(5)).then((file) => { if (!on || !file) return; const to = URL.createObjectURL(file); made.push(to); setAll((was) => new Map(was).set(url, to)) }).catch(() => {})
    return () => { on = false; for (const one of made) URL.revokeObjectURL(one) }
  }, [box, key])
  return all
}
/** Its versions, oldest first. Null while they come, "away" when nobody answered. */
export function usePast(doc: Doc | undefined): Past[] | null | 'away' {
  const box = useBox(), all = useAll('past'), id = doc?.id, at = doc?.at, asks = !!box.source.past, [sent, setSent] = useState<Past[] | null | 'away'>(null)
  useEffect(() => {
    if (!id || !box.source.past) return
    let on = true
    box.source.past(id).then((list) => { if (on) setSent(inTime(list)) }).catch(() => { if (on) setSent('away') })
    return () => { on = false }
  }, [box, id, at])
  return useMemo(() => (asks ? sent : id ? pastOf(box, id) : null), [asks, sent, box, id, all])
}
/** Goes to the first thing that changed, when it is not in view. */
export function useFirstChange(root: { current: HTMLElement | null }, key: string) {
  useEffect(() => {
    const box = root.current, first = box?.querySelector<HTMLElement>('ins, del, [data-how]')
    if (!box || !first) { box?.scrollTo({ top: 0 }); return }
    const { top, bottom } = first.getBoundingClientRect(), view = box.getBoundingClientRect()
    if (top < view.top + 60 || bottom > view.bottom - 60) box.scrollBy({ top: top - view.top - view.height * .35 })
  }, [root, key])
}
/** Writes down that somebody has opened this page. */
export function useOpened(doc: Doc) {
  const box = useBox(), { id } = doc
  useEffect(() => { remember(box, id); const wait = setTimeout(() => { const now = box.one('doc', id); if (now) opened(box, now) }, 2_000); return () => clearTimeout(wait) }, [box, id])
}
