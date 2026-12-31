// origin: siso build. The help centre: how many found their answer by themselves, the answers under their shelves, and what somebody looked for in vain. The address
// says where one is: help, help/missing, help/set, help/new, help/<id>.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, Plus, Trash2, X } from 'lucide-react'
import { MoreMenu, Switch } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SearchInput, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do, DoLink } from '../base/do.tsx'
import { fold } from '../base/fold.ts'
import { PageTabs, Top, type Part } from '../base/list.tsx'
import { Marked } from '../base/marked.tsx'
import type { Lang } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { exact, TypedText } from '../base/type-over.tsx'
import { go, promised, to } from '../base/words.ts'
import { useCopied } from '../doors/use-window.ts'
import { addPage, addShelf, begin } from './begin.ts'
import type { HelpMiss, HelpPage, HelpShelf } from './kinds.ts'
import { Answer } from './one.tsx'
import { gapsIn } from '../docs/door.ts'
import { asked, docFor, HELP, howOf, openPages, readsOf, shelfName, shelvesOf } from './pages.ts'
import { useHelpT } from './words.ts'
import './help.css'

const TABS = ['missing', 'set'] as const
export default function Help({ path: [at] }: { path: string[] }) {
  const t = useHelpT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), pages = useAll('helppage'), docs = useAll('doc'), shelves = shelvesOf(box), misses = useAll('helpmiss'), [find, setFind] = useState(''), live = !!box.source.rules, now = Date.now()
  const tab = TABS.find((one) => one === at) ?? 'all', opens = at && tab === 'all' ? at : undefined, [shown, setShown] = useState(opens), one = box.one('helppage', shown)
  if (opens && opens !== shown) setShown(opens)
  void useAll('helpshelf'); const vain = useMemo(() => asked(box), [misses, pages, docs, box]), open = useMemo(() => openPages(box), [pages, docs, box]), how = howOf(pages, now), titled = (page: HelpPage) => docFor(box, page, lang)?.doc.title || page.slug
  const some = pages.filter((page) => !find.trim() || fold(titled(page)).includes(fold(find.trim()))).sort((a, z) => a.order - z.order || a.at - z.at), loose = some.filter((page) => !shelves.some((shelf) => shelf.id === page.shelf))
  const parts: Part[] = [{ id: 'yes', sum: how.yes, shown: exact(how.yes), says: fill(t.yes, { n: how.yes }).replace(/^\S+ /, ''), tone: 'ok' }, { id: 'no', sum: how.no, shown: exact(how.no), says: fill(t.no, { n: how.no }).replace(/^\S+ /, ''), tone: 'warn' }]
  const start = () => { const had = pages.length; begin(box, lang); toast({ type: 'success', title: fill(t.begun, { n: box.all('helppage').length - had }) }) }
  return (
    <div className="ws-sheet ws-work hc">
      <Head title={t.title}>
        {live && open.length ? <DoLink data-quiet="" icon={<ExternalLink aria-hidden="true" />} label={t.see} href={`${HELP}/`} target="_blank" rel="noreferrer" /> : null}
        <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('help', 'new')} />
      </Head>
      {pages.length ? <PageTabs label={t.title} at={tab} all={[{ id: 'all', label: t.answers, href: to('help') }, { id: 'missing', label: vain.length ? `${t.missing} ${vain.length}` : t.missing, href: to('help', 'missing') }, { id: 'set', label: t.set, href: to('help', 'set') }]} /> : null}
      {tab === 'set' ? <Settings live={live} /> : tab === 'missing' && pages.length ? (vain.length ? <ul className="hc-vain">{vain.map((miss) => <Miss key={miss.id} one={miss} />)}</ul> : <Nothing under scene="all-done" title={t.vain} line={t.vainLine} />) : !pages.length ? <Nothing under scene="reading-room" title={t.empty} line={t.emptyLine}><Button onClick={start}>{t.begin}</Button></Nothing> : <div className="hc-page">
        <Top figure={how.helped === undefined ? exact(how.reads) : `${Math.round(100 * how.helped)}%`} says={how.helped === undefined ? t.reads : t.helped} parts={how.helped === undefined ? [] : parts} line={!open.length ? t.noneOpen : how.helped === undefined ? `${fill(t.openN, { n: open.length })}. ${t.nobody}` : `${fill(t.openN, { n: open.length })} · ${exact(how.reads)} ${t.reads}`} />
        {pages.length > 7 ? <SearchInput value={find} onValueChange={setFind} label={t.find} placeholder={t.find} /> : null}
        {shelves.map((shelf, n) => { const own = some.filter((page) => page.shelf === shelf.id); return find.trim() && !own.length ? null : <Shelf key={shelf.id} shelf={shelf} pages={own} lang={lang} up={shelves[n - 1]} down={shelves[n + 1]} now={now} title={titled} /> })}
        {loose.length ? <section className="hc-shelf"><header><h2>{shelves.length ? t.noShelf : t.answers}</h2></header><Rows pages={loose} now={now} title={titled} /></section> : null}
        {find.trim() && !some.length ? <p className="hc-quiet">{t.noneHere}</p> : null}
        <button type="button" className="ws-quiet hc-more" onClick={() => { addShelf(box, t.addShelf) }}><Plus aria-hidden="true" />{t.addShelf}</button>
      </div>}
      <Opened open={!!opens} onClose={() => go('help')} title={shown === 'new' ? t.newOne : one ? titled(one) : t.title}>
        {!shown ? null : shown === 'new' ? <Fresh lang={lang} /> : one ? <Answer key={one.id} one={one} live={live} /> : <Nothing under scene="evening-close" title={t.gone} line={t.goneLine} />}
      </Opened>
    </div>
  )
}

const swap = (box: ReturnType<typeof useBox>, a: HelpShelf, z: HelpShelf) => box.together(() => { box.patch('helpshelf', a.id, { order: z.order }); box.patch('helpshelf', z.id, { order: a.order === z.order ? a.order + 1 : a.order }) })
function Shelf({ shelf, pages, lang, up, down, now, title }: { shelf: HelpShelf; pages: HelpPage[]; lang: Lang; up?: HelpShelf | undefined; down?: HelpShelf | undefined; now: number; title: (page: HelpPage) => string }) {
  const box = useBox(), t = useHelpT(), { toast } = useToast()
  const drop = () => { box.together(() => { for (const page of box.all('helppage')) if (page.shelf === shelf.id) box.patch('helppage', page.id, { shelf: undefined }); box.drop('helpshelf', shelf.id) }); toast({ type: 'success', title: t.dropLine, action: { label: t.back, onClick: () => { box.undo() } } }) }
  return (
    <section className="hc-shelf">
      <header>
        <Marked id={shelf.mark ?? 'help'} icon={null} size={32} />
        <h2><TypedText cell label={t.shelfName} value={shelfName(shelf, lang)} onSave={(name) => box.patch('helpshelf', shelf.id, shelf.said?.[lang] ? { said: { ...shelf.said, [lang]: name.slice(0, 60) } } : { name: name.slice(0, 60) })} /></h2>
        <MoreMenu label={shelfName(shelf, lang)} items={[{ id: 'add', label: t.add, icon: <Plus />, onSelect: () => go('help', 'new') }, up && { id: 'up', label: t.up, icon: <ArrowUp />, onSelect: () => { swap(box, shelf, up) } }, down && { id: 'down', label: t.down, icon: <ArrowDown />, onSelect: () => { swap(box, shelf, down) } }, { id: 'drop', label: t.drop, icon: <Trash2 />, separated: true, onSelect: drop }]} />
      </header>
      {pages.length ? <Rows pages={pages} now={now} title={title} /> : <p className="hc-quiet">{t.noneHere}</p>}
    </section>
  )
}
function Rows({ pages, now, title }: { pages: HelpPage[]; now: number; title: (page: HelpPage) => string }) {
  const box = useBox(), t = useHelpT(), { lang } = useHouse()
  return <ul className="hc-rows">{pages.map((page) => {
    const doc = docFor(box, page, lang)?.doc, gaps = doc ? gapsIn(doc).length : 0, reads = readsOf(page, now), { helped } = howOf([page], now)
    return <li key={page.id}><a href={to('help', page.id)}><span>{title(page)}</span><small data-tone={page.on ? 'open' : gaps ? 'gap' : undefined}>{page.on ? [reads ? fill(t.readN, { n: exact(reads) }) : t.open, helped === undefined ? '' : fill(t.helpedN, { n: Math.round(helped * 100) })].filter(Boolean).join(' · ') : gaps ? fill(t.gaps, { n: gaps }) : t.shut}</small></a></li>
  })}</ul>
}
function Miss({ one }: { one: HelpMiss }) {
  const box = useBox(), t = useHelpT(), write = () => { const page = addPage(box, { title: one.words[0]!.toUpperCase() + one.words.slice(1), lang: one.lang }); go('docs', page.docs[one.lang]!) }
  return <li><span><b>{one.words}</b><small>{fill(t.times, { n: one.n, day: promised(one.day) })}</small></span><Button size="sm" variant="outline" onClick={write}>{t.write}</Button><button type="button" className="ws-out" aria-label={`${t.aside}: ${one.words}`} title={t.aside} onClick={() => { box.patch('helpmiss', one.id, { off: true }) }}><X aria-hidden="true" /></button></li>
}
function Fresh({ lang }: { lang: Lang }) {
  const box = useBox(), t = useHelpT(), shelves = shelvesOf(box), [title, setTitle] = useState(''), [shelf, setShelf] = useState<string>()
  const make = () => { if (!title.trim()) return; const page = addPage(box, { title, shelf, lang }); go('docs', page.docs[lang]!) }
  return (
    <form className="hc-new" onSubmit={(event) => { event.preventDefault(); make() }}>
      <Field label={t.question}>{(control) => <Input {...control} autoFocus value={title} maxLength={140} placeholder={t.questionHint} onChange={(event) => setTitle(event.target.value)} />}</Field>
      {shelves.length ? <div className="hc-pick" role="radiogroup" aria-label={t.pickShelf}>{shelves.map((one) => <button key={one.id} type="button" role="radio" aria-checked={shelf === one.id} onClick={() => setShelf(shelf === one.id ? undefined : one.id)}><Marked id={one.mark ?? 'help'} icon={null} size={24} />{shelfName(one, lang)}</button>)}</div> : null}
      <Button type="submit" disabled={!title.trim()}>{t.make}</Button>
    </form>
  )
}
function Settings({ live }: { live: boolean }) {
  const box = useBox(), t = useHelpT(), house = useHouse(), { lang, help } = house, address = `${typeof location === 'undefined' ? '' : location.origin}${HELP}/`, [did, copy] = useCopied(address), owner = box.one('person', box.me)?.access === 'owner'
  const put = (part: NonNullable<typeof help>) => box.patch('house', 'house', { help: { ...help, ...part } })
  return (
    <div className="hc-set">
      <div className="hc-row"><span><b>{t.address}</b><small>{live ? address : t.needs}</small></span>{live ? <Button size="sm" variant="outline" onClick={() => void copy()}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{did ? t.copied : t.copy}</Button> : null}</div>
      <div className="hc-row" inert={!owner}><span><b>{t.line}</b><TypedText cell bare label={t.line} holder={t.lineHint} value={help?.line?.[lang] ?? ''} onSave={(words) => put({ line: { ...help?.line, [lang]: words.slice(0, 160) } })} /></span></div>
      <div className="hc-row" inert={!owner}><span><b>{t.form}</b><small>{t.formLine}</small></span><Switch checked={!help?.shut} label={t.form} onCheckedChange={(on) => { const { shut: _shut, ...rest } = help ?? {}; box.patch('house', 'house', { help: on ? rest : { ...rest, shut: true } }) }} /></div>
    </div>
  )
}
