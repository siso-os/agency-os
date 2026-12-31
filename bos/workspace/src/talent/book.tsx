// origin: siso build. The book of one of the roster: every picture a client gets to see, the one on the wall first. Each can be put first or taken out.
import { Plus, Star, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Talent } from '../base/model.ts'
import { usePicture } from '../files/use-kept.ts'
import { portfolio } from './portfolio.ts'
import { putUp } from './acts.ts'
import { put, useT } from './say.ts'
import './book.css'

function Page({ of, name, first, onFirst, onOut }: { of: string; name: string; first: boolean; onFirst: () => void; onOut: () => void }) {
  const t = useT(), url = usePicture(of)
  if (!url) return null
  return (
    <li>
      <a href={url} target="_blank" rel="noreferrer" aria-label={name}><img src={url} alt="" loading="lazy" /></a>
      {first ? <small>{t.onWall}</small> : <button type="button" aria-label={`${t.putFirst}: ${name}`} title={t.putFirst} onClick={onFirst}><Star aria-hidden="true" /></button>}
      <button type="button" data-out="" aria-label={`${t.takeOut}: ${name}`} title={t.takeOut} onClick={onOut}><X aria-hidden="true" /></button>
    </li>
  )
}
export function Book({ one }: { one: Talent }) {
  const t = useT(), box = useBox(), { toast } = useToast(), { all, without, first } = portfolio(one)
  const keep = (next: string[]) => box.patch('talent', one.id, { photo: next[0], photos: next.slice(1) })
  const add = (files: FileList | null) => { if (files?.length) void putUp(box, [...files], (_n, wrong) => { if (wrong) toast({ type: 'error', title: wrong }) }).then((kept) => { if (kept.length) keep([...all, ...kept.map((file) => `kept:${file.id}`)]) }) }
  const out = (each: string) => { keep(without(each)); toast({ type: 'success', title: t.tookOut, action: { label: t.undo, onClick: () => box.undo() } }) }
  return (
    <section className="tal-sec tal-book">
      <header><h2>{t.book}<small>{t.bookHelp}</small></h2></header>
      <ul>{all.map((each, n) => <Page key={each} of={each} name={put(t.pictureN, one.stage, { n: n + 1 })} first={n === 0} onFirst={() => keep(first(each))} onOut={() => out(each)} />)}
        <li><label><Plus aria-hidden="true" /><span>{t.addPictures}</span><input type="file" accept="image/*" multiple className="sr-only" onChange={(event) => { add(event.target.files); event.target.value = '' }} /></label></li>
      </ul>
    </section>
  )
}
