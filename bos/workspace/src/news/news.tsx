// origin: siso build. Letters to everybody who asked for them: how many read us, the letters and what came of each, the readers, and how they come in. The address says
// where one is: news, news/readers, news/set, news/new, news/add, news/<id>.
import { useMemo, useState, type CSSProperties } from 'react'
import { Check, Copy, ExternalLink, Plus, Trash2, UserPlus, UserX } from 'lucide-react'
import { DataTable, RowMenu, Switch, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, dateFormat, Field, Input, SearchInput, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Do, DoLink } from '../base/do.tsx'
import { Fill } from '../base/fill.tsx'
import { fold } from '../base/fold.ts'
import { isOwner } from '../base/line.ts'
import { PageTabs, Top, Two } from '../base/list.tsx'
import type { Lang } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { exact, TypedText } from '../base/type-over.tsx'
import { go, promised, to } from '../base/words.ts'
import { useCopied } from '../doors/use-window.ts'
import { dayKey } from '../fields/values.ts'
import { isOn } from '../own/block.ts'
import { useSending } from '../send/use-sending.ts'
import { addReaders, newLetter } from './acts.ts'
import type { Newsletter, Reader } from './kinds.ts'
import { Letter, share } from './letter.tsx'
import { docFor, LANGS, maySend, NEWS, peopleIn, pressedBy, standing, standOf } from './letters.ts'
import { useNewsT } from './words.ts'
import './news.css'

const TABS = ['readers', 'set'] as const
export default function News({ path: [at] }: { path: string[] }) {
  const t = useNewsT(), box = useBox(), { lang } = useHouse(), me = useMe(), letters = useAll('newsletter'), readers = useAll('reader'), docs = useAll('doc'), live = !!box.source.rules, now = Date.now(), { now: sending } = useSending()
  const tab = TABS.find((one) => one === at) ?? 'letters', opens = at && tab === 'letters' ? at : undefined, [shown, setShown] = useState(opens), one = box.one('newsletter', shown), may = maySend(me), off = live && !!sending && !(sending.ways.find((way) => way.id === 'email')?.joined && sending.rules.on.email === true)
  if (opens && opens !== shown) setShown(opens)
  const { on, fresh, left, waits } = useMemo(() => standing(box, now), [readers, box]), all = [...letters].sort((a, z) => Number(!!a.out) - Number(!!z.out) || (z.out?.at ?? z.at) - (a.out?.at ?? a.at)); void docs
  return (
    <div className="ws-sheet ws-work nl">
      <Head title={t.title}>
        {live ? <DoLink data-quiet="" icon={<ExternalLink aria-hidden="true" />} label={t.open} href={`${NEWS}/`} target="_blank" rel="noreferrer" /> : null}
        {tab === 'readers' ? (may ? <Do icon={<UserPlus aria-hidden="true" />} label={t.addThem} onClick={() => go('news', 'add')} /> : null) : <Do icon={<Plus aria-hidden="true" />} label={t.write} onClick={() => go('news', 'new')} />}
      </Head>
      <PageTabs label={t.title} at={tab} all={[{ id: 'letters', label: t.letters, href: to('news') }, { id: 'readers', label: readers.length ? `${t.readers} ${exact(on)}` : t.readers, href: to('news', 'readers') }, { id: 'set', label: t.set, href: to('news', 'set') }]} />
      {off && tab !== 'set' && letters.length + readers.length ? <p className="nl-off"><span><b>{t.offTitle}</b> {t.offLine}</span><Button size="sm" onClick={() => go('settings', 'sending')}>{t.offGo}</Button></p> : null}
      {tab === 'set' ? <Settings live={live} /> : tab === 'readers' ? <Readers all={readers} /> : !letters.length && !readers.length ? <Nothing under scene="sorting-letters" picture="newsletters" title={t.empty} line={t.emptyLine}><Button onClick={() => go('news', 'new')}>{t.begin}</Button></Nothing> : <div className="nl-page">
        <Top figure={exact(on)} says={on === 1 ? t.read1 : t.readUs} line={[fresh ? fill(t.fresh, { n: fresh }) : '', left ? fill(t.left, { n: left }) : '', waits ? fill(t.waits, { n: waits }) : ''].filter(Boolean).join(' · ')}><Grown all={readers} now={now} /></Top>
        {all.length ? <ul className="nl-rows">{all.map((each) => <Row key={each.id} one={each} lang={lang} />)}</ul> : <Nothing under scene="sorting-letters" picture="newsletters" title={t.noneYet}><Button onClick={() => go('news', 'new')}>{t.begin}</Button></Nothing>}
      </div>}
      <Opened open={!!opens} wide={!!one} onClose={() => (shown === 'add' ? go('news', 'readers') : go('news'))} title={shown === 'new' ? t.newOne : shown === 'add' ? t.addTitle : (one && docFor(box, one, lang)?.doc.title) || t.title}>
        {!shown ? null : shown === 'new' ? <Fresh /> : shown === 'add' ? <Add /> : one ? <Letter key={one.id} one={one} live={live} /> : <Nothing under scene="evening-close" title={t.gone} line={t.goneLine} />}
      </Opened>
    </div>
  )
}

/** Twelve months of readers: a column is how many read us at its end, its bright top who came in it. */
function Grown({ all, now }: { all: Reader[]; now: number }) {
  const { lang } = useHouse(), [at, setAt] = useState(11), months = useMemo(() => Array.from({ length: 12 }, (_, n) => {
    const here = new Date(now), from = new Date(here.getFullYear(), here.getMonth() - 11 + n, 1).getTime(), end = Math.min(now, new Date(here.getFullYear(), here.getMonth() - 10 + n, 1).getTime()), on = all.filter((one) => one.yes && one.yes < end && !(one.left && one.left < end))
    return { from, on: on.length, came: on.filter((one) => one.yes! >= from).length }
  }), [all, now]), most = Math.max(1, ...months.map((one) => one.on)), here = months[at]!, name = (from: number, long?: boolean) => dateFormat(lang, { month: long ? 'long' : 'narrow' }).format(from)
  if (months.filter((one) => one.on).length < 2) return null
  return (
    <figure className="nl-grown" onPointerLeave={() => setAt(11)}>
      <div role="group">{months.map((one, n) => <button key={one.from} type="button" aria-label={`${name(one.from, true)}: ${exact(one.on)}, +${exact(one.came)}`} aria-pressed={n === at} onPointerEnter={() => setAt(n)} onFocus={() => setAt(n)} onClick={() => setAt(n)}><span style={{ '--on': `${((one.on - one.came) / most) * 100}%`, '--came': `${(one.came / most) * 100}%` } as CSSProperties}><i data-of="came" /><i /></span><small>{name(one.from)}</small></button>)}</div>
      <figcaption aria-hidden="true"><b>{name(here.from, true)}</b> {exact(here.on)}{here.came ? <em> +{exact(here.came)}</em> : null}</figcaption>
    </figure>
  )
}
function Row({ one, lang }: { one: Newsletter; lang: Lang }) {
  const t = useNewsT(), box = useBox(), how = standOf(one), pressed = pressedBy(one), by = box.one('person', one.by)
  const line = how === 'draft' ? [t.draft, by ? fill(t.by, { name: by.name }) : ''].filter(Boolean).join(', ') : how === 'planned' ? fill(t.planned, { when: promised(dayKey(one.go!.at)) }) : how === 'going' ? fill(t.going, { n: exact(one.out!.sent), all: exact(one.out!.many) }) : `${promised(dayKey(one.out!.at))}, ${fill(t.sentTo, { n: one.out!.sent }).replace(String(one.out!.sent), exact(one.out!.sent))}`
  return <li data-is={how}><a href={to('news', one.id)}><span><b>{docFor(box, one, lang)?.doc.title || one.slug}</b><small>{line}</small></span>{one.out?.sent ? <span className="nl-share"><i style={{ '--part': `${Math.min(100, (pressed / one.out.sent) * 100)}%` } as CSSProperties} /><small>{pressed ? fill(t.share, { n: share(pressed / one.out.sent) }) : t.noPress}</small></span> : null}</a></li>
}
function Fresh() {
  const t = useNewsT(), box = useBox(), { lang } = useHouse(), [title, setTitle] = useState('')
  return <form className="nl-new" onSubmit={(event) => { event.preventDefault(); if (title.trim()) go('news', newLetter(box, title, lang).id) }}><Field label={t.called}>{(field) => <Input {...field} value={title} placeholder={t.calledLike} autoFocus onChange={(event) => setTitle(event.target.value)} />}</Field><Button type="submit" disabled={!title.trim()}>{t.start}</Button></form>
}
/** Everybody who asked for our letters, and whoever left: their no is kept. */
function Readers({ all }: { all: Reader[] }) {
  const t = useNewsT(), box = useBox(), { toast } = useToast(), may = maySend(useMe()), [find, setFind] = useState(''), words = fold(find).split(/\s+/).filter(Boolean)
  const some = all.filter((one) => words.every((word) => fold(`${one.name ?? ''} ${one.email}`).includes(word))).sort((a, z) => Number(!!a.left) - Number(!!z.left) || (z.yes ?? z.at) - (a.yes ?? a.at))
  const stands = (one: Reader) => (one.left ? fill(t.stateLeft, { when: promised(dayKey(one.left)) }) : one.yes ? t.stateOn : t.stateWaits), came = (one: Reader) => (one.how === 'hand' ? fill(t.h_hand, { name: box.one('person', one.by)?.name ?? '' }) : one.how === 'order' ? t.h_order : t.h_web)
  const back = { label: t.undo, onClick: () => { box.undo() } }
  const columns: DeskColumn<Reader>[] = [
    { id: 'who', header: t.who, sortable: true, value: (one) => one.name ?? one.email, cell: (one) => <Two who={one.name ?? one.email} top={one.name ?? one.email} under={one.name ? one.email : undefined} /> },
    { id: 'state', header: t.stands, sortable: true, phone: 'line', value: (one) => (one.left ? 2 : one.yes ? 0 : 1), cell: (one) => <span className="nl-state" data-is={one.left ? 'left' : one.yes ? 'on' : 'waits'}>{stands(one)}</span> },
    { id: 'how', header: t.how, phone: 'line', value: came, cell: came },
    { id: 'lang', header: t.langCol, phone: 'line', value: (one) => one.lang, cell: (one) => t[one.lang] },
    { id: 'since', header: t.since, sortable: true, numeric: true, phone: 'named', value: (one) => one.yes ?? one.at, cell: (one) => promised(dayKey(one.yes ?? one.at)) },
    { id: 'does', header: '', phone: 'menu', cell: (one) => (may && !one.left ? <RowMenu label={one.name ?? one.email} items={[!!one.yes && { id: 'no', label: t.sendNoMore, icon: <UserX />, onSelect: () => { box.patch('reader', one.id, { left: Date.now() }); toast({ type: 'success', title: fill(t.noMoreDone, { name: one.name ?? one.email }) }) } }, { id: 'off', label: t.off, icon: <Trash2 />, onSelect: () => { box.drop('reader', one.id); toast({ type: 'success', title: t.offDone, action: back }) } }]} /> : null) },
  ]
  if (!all.length) return <Nothing under scene="sorting-letters" picture="newsletters" title={t.noReaders} line={t.noReadersLine}><Button onClick={() => go('news', 'add')}>{t.addThem}</Button><Button variant="outline" onClick={() => go('news', 'set')}>{t.page}</Button></Nothing>
  return <section className="nl-page"><SearchInput label={t.find} placeholder={t.find} value={find} onValueChange={setFind} /><DataTable<Reader> label={t.readers} rows={some} columns={columns} rowKey={(one) => one.id} columnFilters={false} memoryKey={false} maxHeight="none" pageSize={50} state="ready" empty={{ title: t.noneFound }} /></section>
}
/** People who told one of us themselves. Without that tick nobody is put on the list. */
function Add() {
  const t = useNewsT(), box = useBox(), house = useHouse(), { toast } = useToast(), [text, setText] = useState(''), [sure, setSure] = useState(false), [lang, setLang] = useState<Lang>(house.lang), found = useMemo(() => peopleIn(text), [text])
  const add = () => { const { added, had, left } = addReaders(box, found, lang); go('news', 'readers'); toast({ type: 'success', title: fill(t.addDone, { n: added.length }), ...(had || left ? { description: [had ? fill(t.hadN, { n: had }) : '', left ? fill(t.leftN, { n: left }) : ''].filter(Boolean).join('. ') } : {}), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return (
    <form className="nl-new" onSubmit={(event) => { event.preventDefault(); if (found.length && sure) add() }}>
      <p>{t.addLine}</p>
      <Field label={t.addBox} help={found.length ? fill(t.found, { n: found.length }) : undefined}>{(field) => <Textarea {...field} rows={8} value={text} placeholder={t.addLike} autoFocus onChange={(event) => setText(event.target.value)} />}</Field>
      <p className="nl-lang">{t.addLang} <Fill label={t.addLang} said={t[lang]} items={LANGS.map((id) => ({ id, label: t[id] }))} chosen={[lang]} onPick={(id) => setLang(id as Lang)} /></p>
      <label className="nl-sure"><input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} /><span><b>{t.saidYes}</b><small>{t.saidLine}</small></span></label>
      <Button type="submit" disabled={!found.length || !sure}>{fill(t.addGo, { n: found.length })}</Button>
    </form>
  )
}
function Settings({ live }: { live: boolean }) {
  const t = useNewsT(), box = useBox(), house = useHouse(), { lang, news } = house, me = useMe(), { now: sending } = useSending(), address = `${typeof location === 'undefined' ? '' : location.origin}${NEWS}/`, [did, copy] = useCopied(address), put = (part: NonNullable<typeof news>) => box.patch('house', 'house', { news: { ...news, ...part } })
  return (
    <div className="nl-set" inert={!isOwner(me)}>
      <div className="nl-row"><span><b>{t.page}</b><small>{live ? address : t.pageLine}</small></span>{live ? <Button size="sm" variant="outline" onClick={() => void copy()}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{did ? t.copied : t.copy}</Button> : null}</div>
      <div className="nl-row"><span><b>{t.shut}</b><small>{t.pageLine}</small></span><Switch label={t.shut} checked={!news?.shut} onCheckedChange={(on) => box.patch('house', 'house', { news: { ...news, shut: on ? undefined : true } })} /></div>
      {isOn(house, 'shop') ? <div className="nl-row"><span><b>{t.inShop}</b><small>{t.inShopLine}</small></span><Switch label={t.inShop} checked={!news?.quiet} onCheckedChange={(on) => box.patch('house', 'house', { news: { ...news, quiet: on ? undefined : true } })} /></div> : null}
      <div className="nl-row"><span><b>{t.line}</b><TypedText cell bare wide label={t.line} holder={t.lineHint} value={news?.line?.[lang] ?? ''} onSave={(words) => put({ line: { ...news?.line, [lang]: words.slice(0, 160) } })} /></span></div>
      <div className="nl-row"><span><b>{t.limit}</b><small>{fill(t.limitLine, { n: exact(sending?.rules.day.email ?? 200) })}</small></span><Button size="sm" variant="outline" onClick={() => go('settings', 'sending')}>{t.limitGo}</Button></div>
      <p className="nl-quiet">{t.forget}</p>
    </div>
  )
}
