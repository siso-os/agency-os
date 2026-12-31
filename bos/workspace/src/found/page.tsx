// origin: siso build. One page of the shop: what is wrong with it and what a press would write, how it reads in a search, and for a page of words where its text is.
import { useState, type FormEvent } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { Button, Field, Input, SegmentedControl, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { said } from '../shop/settings.ts'
import { saidIn } from './leaf.ts'
import { LeafPart } from './leaf.tsx'
import { byPress, useMend } from './list.tsx'
import { heading, offerFor } from './mend.ts'
import { BASE, cardName, type Page, type Stand } from './pages.ts'
import { langSays, useT, wrongSays } from './say.ts'
import type { Shop } from './use-found.ts'

const cut = (words: string, most: number) => (words.length > most ? `${words.slice(0, most - 1).replace(/\s+\S*$/, '')}…` : words)
export function PageView({ id, shop, stand, may }: { id: string; shop: Shop; stand: Stand; may: boolean }) {
  const t = useT(), { lang } = useHouse(), vi = lang === 'vi', mends = useMend(stand), leaves = useAll('leaf'), one = shop.pages.find((each) => each.id === id), leaf = id.startsWith('r:') ? leaves.find((each) => each.id === id.slice(2)) : undefined
  if (!one && !leaf) return <NotHere bare title={t.gone} onBack={() => go('found')} backLabel={t.back} />
  return (
    <div className="ws-fd-page">
      {one?.wrong.length ? <ul className="ws-fd-rows ws-fd-mend">{one.wrong.map((each, n) => {
        const offer = offerFor(stand, one, each), press = byPress(stand, one, each)
        return <li key={`${each.is} ${n}`}><span className="ws-fd-two"><b>{wrongSays(vi, each)}</b>{offer ? <small>{each.is === 'out' ? t.wouldPut : t.wouldWrite}: {offer}</small> : null}</span>{may && (press || one.kind === 'thing') ? <Button variant={n ? 'outline' : 'default'} disabled={!!mends.busy} onClick={() => void mends.one(one, each)}>{press ? t.mend : t.writeIt}</Button> : null}</li>
      })}</ul> : null}
      {leaf ? <LeafPart key={leaf.slug} leaf={leaf} stand={stand} may={may} /> : null}
      {one ? <InSearch key={`${one.id} ${stand.headings.get(one.id)?.at}`} one={one} stand={stand} may={may} /> : null}
      {one ? <WhenShared key={`shared ${one.id}`} one={one} lang={stand.lang} /> : null}
      {one ? <p><a className="ws-quiet" href={`${BASE}/${one.path}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t.see}</a></p> : null}
    </div>
  )
}
/** The picture a chat shows under the address. Only a server draws it: without one there is nothing to show here. */
function WhenShared({ one, lang }: { one: Page; lang: Lang }) {
  const t = useT(), [none, setNone] = useState(false), src = `${BASE}/share/${cardName(lang, one.id)}`
  return none ? null : (
    <section className="ws-fd-sect">
      <h2>{t.whenShared}</h2>
      <a className="ws-fd-card" href={src} download={`${one.path.split('/').filter(Boolean).at(-1) ?? 'shop'}.jpg`} aria-label={t.savePicture}><img src={src} alt="" width={1200} height={630} loading="lazy" onError={() => setNone(true)} /><span className="ws-quiet"><Download aria-hidden="true" />{t.savePicture}</span></a>
    </section>
  )
}
/** What a page says of itself where nobody wrote it another title or another line. */
function ownWords(stand: Stand, page: Page, lang: Lang, line: string): { title: string; about: string } {
  const leaf = page.id.startsWith('r:') ? stand.leaves.find((one) => one.id === page.id.slice(2)) : undefined, thing = page.id.startsWith('p:') ? stand.goods.byId.get(page.id.slice(2)) : undefined, is = leaf && saidIn(leaf, lang)
  return { title: is?.title ?? page.name, about: is?.about ?? (thing ? thing.words.replace(/\s+/g, ' ').trim() : page.kind === 'home' ? said(stand.set.line, lang) || line : '') }
}
function InSearch({ one, stand, may }: { one: Page; stand: Stand; may: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), [lang, setLang] = useState<Lang>(stand.lang), had = stand.headings.get(one.id), [title, setTitle] = useState(had?.title ?? {}), [about, setAbout] = useState(had?.about ?? {}), own = ownWords(stand, one, lang, house.line ?? '')
  const neat = (all: Partial<Record<Lang, string>>) => Object.fromEntries(Object.entries(all).flatMap(([key, words]) => (words.trim() ? [[key, words.trim()]] : []))), changed = JSON.stringify([neat(title), neat(about)]) !== JSON.stringify([neat(had?.title ?? {}), neat(had?.about ?? {})])
  const save = (event: FormEvent) => { event.preventDefault(); if (!changed) return; heading(box, one.id, { title: neat(title), about: neat(about) }); toast({ type: 'success', title: t.saved, action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return (
    <section className="ws-fd-sect">
      <h2>{t.inSearch}</h2>
      <div className="ws-fd-shown"><small>{`${location.host}${BASE}/${one.path}`}</small><b>{`${cut(title[lang]?.trim() || own.title, 60)} | ${house.name}`}</b>{about[lang]?.trim() || own.about ? <span>{cut(about[lang]?.trim() || own.about, 158)}</span> : null}</div>
      {may ? <form className="ws-fd-form" onSubmit={save}>
        {stand.langs.length > 1 ? <div><SegmentedControl label={t.inSearch} value={lang} onValueChange={(to) => setLang(to as Lang)} options={stand.langs.map((each) => ({ value: each, label: langSays(house.lang === 'vi', each) }))} /></div> : null}
        <Field label={t.titleIs} help={t.titleOwn}>{(part) => <Input {...part} value={title[lang] ?? ''} maxLength={120} autoComplete="off" onChange={(event) => setTitle({ ...title, [lang]: event.target.value })} />}</Field>
        <Field label={t.aboutIs} help={t.aboutOwn}>{(part) => <Textarea {...part} rows={2} maxLength={300} value={about[lang] ?? ''} onChange={(event) => setAbout({ ...about, [lang]: event.target.value })} />}</Field>
        {changed ? <p className="ws-fd-acts"><Button type="submit">{t.save}</Button></p> : null}
      </form> : null}
    </section>
  )
}
