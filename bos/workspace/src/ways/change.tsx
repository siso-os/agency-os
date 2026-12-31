// origin: a partner's "suggest an edit", drawn anew. The page as you would have it, and why. Nobody sees it before it is sent.
import { Suspense } from 'react'
import { ArrowLeft, Send } from 'lucide-react'
import { Button, Input, SkeletonText, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import Editor from '../docs/editor.tsx'
import { fill } from '../profit/say.ts'
import { askTheirs } from './acts.ts'
import { useT } from './say.ts'
import { useDraft } from './use.ts'
import { isSame, openOn } from './ways.ts'
import '../docs/docs.css'
import './ways.css'

export default function Change({ id }: { id: string }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), doc = useOne('doc', id), open = openOn(useAll('amend'), id), { one, first, set, take, onReady } = useDraft(doc), alike = !doc || !one || isSame(doc, one)
  if (!doc || doc.bin || !one || !first) return <NotHere title={t.gone} line={t.goneLine} back={['ways']} backLabel={t.backAll} />
  const send = () => { const now = take(); if (!now || isSame(doc, now)) return; askTheirs(box, { ...now, ...(now.note?.trim() ? { note: now.note.trim() } : { note: undefined }) }, t.toldAsk); toast({ type: 'success', title: t.sent }); go('ways') }
  return (
    <div className="ws-sheet wy-page wy-change">
      <header><a href={to('docs', id)}><ArrowLeft aria-hidden="true" />{t.back}</a><div><h1>{t.suggest}</h1>{open ? null : <Do icon={<Send aria-hidden="true" />} label={t.send} disabled={alike} onClick={send} />}</div><p>{open ? '' : alike ? t.sameAs : t.nobodyElse}</p></header>
      {open ? <Nothing under scene="reading-room" title={t.oneOnly} line={`${fill(t.waitsBy, { who: people.get(open.by)?.name ?? '?' })}. ${t.oneOnlyLine}`}><Button size="sm" onClick={() => go('ways', 'see', open.id)}>{t.look}</Button></Nothing> : <>
        <label className="wy-note"><span>{t.note}</span><Input value={one.note ?? ''} maxLength={300} placeholder={t.noteHint} onChange={(event) => set({ note: event.target.value })} /></label>
        <article className="ws-paper"><input className="wy-name" value={one.title} aria-label={t.name} placeholder={t.untitled} maxLength={200} onChange={(event) => set({ title: event.target.value })} /><Suspense fallback={<SkeletonText lines={6} />}><Editor id={id} body={first.body} apart onReady={onReady} /></Suspense></article>
      </>}
    </div>
  )
}
