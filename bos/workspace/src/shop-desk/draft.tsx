// origin: siso build. What is not live yet, in a few words, with the one press that puts it live; and what stood there before, to be put back.
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Site } from '../base/model.ts'
import { when } from '../base/words.ts'
import { Part } from './parts.tsx'
import { put, useSay } from './say.ts'
import { differs, goLive, isDraft, liveOf, nameOf, putBack, throwAway, wornNow } from './worn.ts'

const upper = (words: string, lang: string) => words.charAt(0).toLocaleUpperCase(lang) + words.slice(1)
export function useDraft(site: Site): { changes: string[]; live: () => void; away: () => void } {
  const box = useBox(), t = useSay(), { lang } = useHouse(), { toast } = useToast()
  const back = (at: number) => () => { const fresh = box.one('site', site.id)?.before?.find((one) => one.at === at); if (fresh) putBack(box, site.id, at) }
  return {
    changes: isDraft(site) ? differs(liveOf(site), wornNow(site), lang) : [],
    live: () => { if (!goLive(box, site.id)) return; const at = box.one('site', site.id)?.before?.[0]?.at; toast({ type: 'success', title: t.liveNow, ...(at ? { action: { label: t.back, onClick: back(at) } } : {}) }) },
    away: () => { const was = site.next; throwAway(box, site.id); toast({ type: 'info', title: t.gone, ...(was ? { action: { label: t.back, onClick: () => box.patch('site', site.id, { next: was }) } } : {}) }) },
  }
}
/** Stands over the page while something waits. */
export function Draft({ site }: { site: Site }) {
  const t = useSay(), box = useBox(), { changes, live, away } = useDraft(site), by = site.next && site.next.by !== box.me ? box.one('person', site.next.by)?.name : undefined; if (!changes.length) return null
  return <div className="ws-shopd-draft" role="status"><p><b>{by ? put(t.draftBy, { name: by }) : t.draft}</b><span>{changes.slice(0, 3).join(' · ')}{changes.length > 3 ? ` · ${put(t.and, { n: changes.length - 3 })}` : ''}</span></p><Button variant="ghost" onClick={away}>{t.away}</Button><Button onClick={live}>{t.live}</Button></div>
}
export function Before({ site }: { site: Site }) {
  const box = useBox(), t = useSay(), { lang } = useHouse(), all = site.before ?? []
  return <Part title={t.before}>{all.length ? <ul className="ws-shopd-befores">{all.map((one) => <li key={one.at}><span><b>{nameOf(one, lang) === nameOf(liveOf(site), lang) ? differs(liveOf(site), one, lang)[0] ?? t.first : upper(nameOf(one, lang), lang)}</b><small>{put(t.by, { when: when(one.at), name: box.one('person', one.by)?.name ?? '?' })}</small></span><button type="button" className="ws-quiet" onClick={() => putBack(box, site.id, one.at)}>{t.putBack}</button></li>)}</ul> : <p className="ws-shopd-none">{t.none_}</p>}</Part>
}
