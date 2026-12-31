// origin: siso build. A letter as its readers will see it, with its pictures: from the server where there is one, else out of this browser.
import { useEffect, useMemo, useState } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import type { Block } from '../docs/door.ts'
import type { Newsletter } from './kinds.ts'
import { mailOf } from './mail.ts'

const AT = 'https://letter.invalid', keptIn = (blocks: readonly Block[]): string[] => blocks.flatMap((one) => [...(String(one.props?.url ?? '').startsWith('kept:') ? [String(one.props!.url).slice(5)] : []), ...keptIn(one.children ?? [])])
export function useMail(one: Newsletter, lang: Lang): string {
  const box = useBox(), house = useHouse(), docs = useAll('doc'), doc = docs.find((each) => each.id === one.docs[lang] && !each.bin), [own, setOwn] = useState<Record<string, string>>({})
  const blocks = useMemo(() => (doc?.body ?? []) as Block[], [doc]), ids = useMemo(() => keptIn(blocks).join(' '), [blocks])
  useEffect(() => {
    let gone = false; const made: string[] = []
    void Promise.all(ids.split(' ').filter((id) => id && !box.source.fileAt?.(id)).map(async (id) => { const blob = await box.source.openFile?.(id); if (!blob || gone) return; const url = URL.createObjectURL(blob); made.push(url); setOwn((had) => ({ ...had, [id]: url })) }))
    return () => { gone = true; for (const url of made) URL.revokeObjectURL(url) }
  }, [box, ids])
  return useMemo(() => {
    if (!doc) return ''
    let html = mailOf({ house, lang, title: doc.title, blocks, at: AT, id: one.id, slug: one.slug }).html
    for (const id of ids.split(' ').filter(Boolean)) html = html.replaceAll(`${AT}/n/f/${one.slug}/${encodeURIComponent(id)}`, box.source.fileAt?.(id) ?? own[id] ?? 'data:,')
    return html
  }, [house, lang, doc, blocks, one.id, one.slug, ids, own, box])
}
