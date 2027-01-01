// origin: siso build. Finds anything in the business: pages, synonym-ranked tools, and live permission-checked records. It opens on the person's own work
// (`find-open.ts`), puts the best match first (`find-order.ts`), hears as well as reads, and always ends in Ask, so nothing found is never the end.
// Opens on ⌘K, so it is fetched after the first page.
import { isValidElement, useMemo, useState, type ReactNode } from 'react'
import { useAfter } from '@siso-blocks/bos'
import { Button, CommandPalette, type CommandGroup } from '@siso-blocks/bos/ui'
import { AskSign } from '@siso-blocks/bos/ui'
import { BookOpenText, History } from 'lucide-react'
import { AgentFace, Who } from './agents/face.tsx'
import { exactly, forgive, noteOpened } from './base/alike.ts'
import { WorkEnds } from '@siso-blocks/bos/cards'
import { PagePicture } from './base/art.tsx'
import { useBox, useHeard, useHouse, useMe, type Box } from './base/box.ts'
import { Glyph } from './base/glyph.tsx'
import { GATHERED_KINDS, gatheredHref } from './base/gather.ts'
import { fold, go, to as at, words } from './base/words.ts'
import { useFindActions, type Match } from './find-actions.tsx'
import { useOpening, type Row } from './find-open.ts'
import { inOrder, meant, nearness, MOST_IN_ALL, type Hit } from './find-order.ts'
import { findAll, findsIn, langOf, startsIn } from './finds.tsx'
import type { SearchHit } from './base/model.ts'
import { pageOfHref, pageOn, useWaits, type Found, type Module } from './modules.tsx'
import { standing } from './order-rules/order.ts'
import { standWords } from './order-rules/words.ts'
import { TaskMic } from './mine/speak.tsx'
import { OWN } from './own/find.ts'
import { scoreTools, toolsFor } from './tools-index.ts'
import { answerTo } from './ways/answer.ts'
import { useAsk } from './ways/ask-say.ts'
import { showMe } from './ways/pointed.ts'
import { useHear } from './ways/use-hear.ts'
import { canGoBack, goBack } from './then/now.ts'
import { useLiveHits, useOrderedMatches, useWarmFinds } from './use-finds.ts'
import './find.css'

const useT = words(
  { find: 'Find anything, or ask', open: 'Open or start', tools: 'Tools', then: 'Go back in time', ask: 'Ask “{words}”', none: 'Nothing here is called that', clearSearch: 'Clear search', move: 'move', opens: 'open', yes: 'yes', newest: 'Newest', waits: '{n} waiting', hearing: 'Listening', more: 'More results', looking: 'Searching…', failed: 'Couldn’t finish searching', retry: 'Try again' },
  { find: 'Tìm bất cứ gì, hoặc hỏi', open: 'Mở hoặc tạo', tools: 'Công cụ', then: 'Xem dữ liệu ngày trước', ask: 'Hỏi “{words}”', none: 'Không có gì tên như vậy', clearSearch: 'Xoá tìm kiếm', move: 'di chuyển', opens: 'mở', yes: 'đồng ý', newest: 'Mới nhất', waits: '{n} đang chờ', hearing: 'Đang nghe', more: 'Kết quả khác', looking: 'Đang tìm…', failed: 'Tìm kiếm gặp lỗi', retry: 'Thử lại' },
)
/** The page a kind of record of a live search lives on, for its picture. */
const HIT_PAGE: Record<SearchHit['kind'], string> = { order: 'orders', bill: 'money', row: 'tables', doc: 'docs', person: 'people', file: 'files' }
type SearchRow = Hit & Row & Match
const HELP = new Set(['docs', 'help'])
/** Where a record stands, for the end of its line, by the page it lives on. */
const STANDS: Partial<Record<string, (box: Box, id: string, lang: 'en' | 'vi') => string | undefined>> = { orders: (box, id, lang) => { const one = box.one('order', id); return one && standWords(standing(one), lang).label } }
/** What a start makes, where its place keeps other things too: Money holds the invoices they send and the bills they pay. */
const MAKES: Partial<Record<string, (one: { way?: string }) => boolean>> = { 'money invoice': (one) => one.way === 'in' }
/** The same business with only these records of one kind in it, so a module's own search says what one record is called without reading them all. */
const only = (box: Box, kind: string, some: readonly unknown[]): Box => new Proxy(box, { get: (whole, name) => { if (name === 'all') return (of: string) => (of === kind ? some : whole.all(of as 'order')); const it: unknown = Reflect.get(whole, name, whole); return typeof it === 'function' ? it.bind(whole) : it } })
/** The newest of a place, called what its own search calls them. What went over the counter to nobody by name is no news. */
function newestIn(box: Box, modules: Module[], module: Module, like: (one: { way?: string }) => boolean = () => true, most = 3): Found[] {
  const find = module.find ?? findsIn(langOf(box), modules)[module.id]
  if (!find) return []
  type One = { id: string; way?: string; at?: number; number?: string | number; title?: string; name?: string; who?: unknown; drawer?: string }
  const kinds = GATHERED_KINDS.filter((kind) => { try { return gatheredHref(kind, '~', box as never) === at(module.id, '~') } catch { return false } })
  const newest = kinds.flatMap((kind) => (box.all(kind) as One[]).filter((one) => one.at && !one.drawer && one.who !== '' && like(one)).map((one) => ({ one, kind }))).sort((a, z) => z.one.at! - a.one.at!).slice(0, most)
  return newest.flatMap(({ one, kind }) => {
    const called = [one.number, one.title, one.name, one.who].find((each) => (typeof each === 'string' && each.trim()) || typeof each === 'number')
    return called === undefined ? [] : find(only(box, kind, [one]), fold(String(called)).split(/[^\p{L}\p{N}]+/u).filter(Boolean)).filter((each) => each.id === one.id).slice(0, 1)
  })
}
/** How long what was just done stays at the foot, with the way back. */
const SAID_MS = 7_000
/** What can stand beside the page while you work on it. `words`: what Ask is asked at once. */
export interface Beside { id: string; label: string; icon: ReactNode; run: (words?: string) => void }
export default function Find({ modules, front, beside = [], start = '', restore, onClose }: { modules: Module[]; /** The places they open most, in the order of the menu. */ front?: readonly string[]; beside?: Beside[]; /** What was typed before this was here. */ start?: string; restore?: (query: string) => void; onClose: () => void }) {
  const box = useBox(), me = useMe(), t = useT(), w = useAsk(), { lang: spoken } = useHouse(), [asked, setAsked] = useState(start)
  // A block of their own may have to ask its server first (`lastSaid`): what it finds comes in while the words stand.
  const heard = useHeard(), { of: waits } = useWaits(modules), typed = !!asked.trim(), none = useMemo(() => [], []), opening = useOpening(modules, front ?? none, !typed)
  const ear = useHear(spoken === 'vi' ? 'vi' : 'en', { onWords: setAsked, onDone: setAsked }), [consent, setConsent] = useState(false)

  const { live, out, failed, retry } = useLiveHits(box, asked)
  const acts = useFindActions(box.saving.state === 'waiting', href => { onClose(); location.hash = href }, restore && (() => restore(asked)))
  useWarmFinds(box, modules)
  const { done, forget } = opening
  useAfter(done?.id, SAID_MS, forget)

  const askIt = beside.find((one) => one.id === 'helper')
  const found = useMemo((): { items: Row[]; groups: Record<string, CommandGroup> } => {
    const q = meant(asked); if (!q) return { items: [], groups: {} }
    const lang = langOf(box), idx = lang === 'vi' ? 1 : 0, said = fold(q).split(/\s+/).filter(Boolean), open = new Map(modules.map((one) => [one.id, one]))
    const can = (href: string | undefined) => { const id = pageOfHref(href); return !id || (open.has(id) && pageOn(box, id, me, OWN)) }
    const picture = (id: string | undefined, icon?: ReactNode) => <PagePicture id={id ?? ''} icon={icon ?? open.get(id ?? '')?.icon} size={24} />
    // A face, or an icon somebody gave the thing, says more than the picture of its page. A plain line icon says less.
    const own = (icon: ReactNode) => isValidElement(icon) && [Who, AgentFace, Glyph].includes(icon.type as typeof Who), to = (href: string) => () => { noteOpened(href); location.hash = href }
    const place = (one: Module): SearchRow => { const n = waits.get(one.id); return { id: `go ${one.id}`, kind: 'place', title: one.label, label: one.label, description: one.line, note: n ? t.waits.replace('{n}', String(n)) : undefined, group: t.open, icon: picture(one.id, one.icon), run: () => go(one.id) } }
    const gather = (): (SearchRow)[] => {
      const places = modules.filter((one) => can(`#/${one.id}`) && forgive(`${one.label} ${one.short ?? ''}`, said)).map(place), atPlace = new Set(places.map((one) => `#/${one.id.slice(3)}`))
      // A few letters stand in the middle of many words: a text only counts from where one of its words begins.
      const speaks = (one: { title: string; line?: string }) => q.length > 3 || !!forgive(one.title, said) && !!nearness(one.title, q) || !!nearness(one.line ?? '', q)
      const local = findAll(box, modules, q).filter((one) => can(one.href) && speaks(one)).slice(0, 60), starting = startsIn(lang)
      // A row of a table is a task, a machine, a supplier: it stands under the name of its own table, and not under "Tables".
      const tableOf = (one: Found) => { const row = box.one('row', one.id); return row && box.one('table', row.table)?.name }
      const lineOf = (one: Found) => [one.line, STANDS[pageOfHref(one.href) ?? '']?.(box, one.id, lang)].filter(Boolean).join(' · ') || undefined
      // The name of a place brings its newest with it: "orders" is mostly asked for one of them. So does the name of what only one place starts:
      // no place is called "invoice", and whoever types it means one of them.
      const named = q.length > 2 ? places.find((one) => ['exact', 'begins'].includes(nearness(one.title, q) ?? '')) : undefined, makes = named || q.length < 3 ? [] : modules.flatMap((one) => { const start = can(`#/${one.id}`) ? (one.starts ?? starting[one.id] ?? []).find((each) => (!each.may || each.may(box)) && nearness(each.label, q)) : undefined; return start ? [{ one, like: MAKES[`${one.id} ${start.id}`] }] : [] }), made = makes.length === 1 ? makes[0] : undefined, module = named ? open.get(named.id.slice(3)) : made?.one, newest: (SearchRow)[] = []
      if (module && !HELP.has(module.id)) newest.push(...newestIn(box, modules, module, made?.like).filter((one) => can(one.href)).map((one, n): SearchRow => ({ id: `record ${one.href}`, commands: one.actions, kind: 'record', title: one.title, label: one.title, description: lineOf(one), group: module.label, worth: 200 - n, icon: own(one.icon) ? one.icon : picture(module.id), run: to(one.href) })))
      return [
        ...places,
        ...newest,
        ...modules.flatMap((one) => (one.starts ?? starting[one.id] ?? []).filter((each) => (!each.may || each.may(box)) && forgive(each.label, said)).map((each): SearchRow => ({ id: `start ${each.id}`, kind: 'start', title: each.label, label: each.label, group: t.open, icon: <span className="ws-find-start">{picture(one.id, one.icon)}</span>, run: () => { location.hash = each.run(box) } }))),
        ...modules.flatMap((one) => (one.pages?.(box) ?? []).filter((each) => !atPlace.has(each.href) && can(each.href) && forgive(`${each.title} ${one.label}`, said)).map((each): SearchRow => ({ id: `page ${one.id} ${each.id}`, kind: nearness(each.title, q) ? 'place' : 'record', title: each.title, label: each.title, description: each.line ?? one.label, group: nearness(each.title, q) ? t.open : one.label, worth: -1, icon: own(each.icon) ? each.icon : picture(one.id, one.icon), run: () => { location.hash = each.href } }))),
        ...local.map((one, n): SearchRow => { const at = pageOfHref(one.href), table = tableOf(one); return { id: `record ${one.href}`, commands: one.actions, kind: HELP.has(at ?? '') ? 'help' : 'record', title: one.title, label: one.title, description: table ? lineOf(one)?.replace(`${table} · `, '') : lineOf(one), group: table ?? one.of, worth: 100 - n, inText: !forgive(one.title, said), inLine: !nearness(one.title, q), icon: own(one.icon) ? one.icon : picture(at, one.icon), run: to(one.href) } }),
        ...scoreTools(toolsFor(new Set(open.keys()), me), q, lang).filter((one) => !atPlace.has(one.href)).map((one): SearchRow => ({ id: one.id, kind: 'tool', title: one.label[idx], label: one.label[idx], description: one.description[idx], group: t.tools, worth: one.score, icon: picture(one.module), run: () => { location.hash = one.href } })),
        ...beside.filter((one) => one.id !== 'helper' && forgive(one.label, said)).map((one): SearchRow => ({ id: one.id, kind: 'place', title: one.label, label: one.label, group: t.open, icon: one.icon, run: () => one.run() })),
        ...(canGoBack(box) && forgive(t.then, said) ? [{ id: 'then', kind: 'place' as const, title: t.then, label: t.then, group: t.open, icon: <History />, run: () => { void goBack(box) } }] : []),
      ]
    }
    // A letter wrong is forgiven where nothing holds the words as they are.
    const sure = exactly(gather), hits = sure.length ? sure : gather()
    // One written answer, where one is clearly meant: it opens the page it is about and shows where to press.
    const told = can('#/docs') ? answerTo(box.all('doc'), asked)?.doc : undefined
    if (told) hits.push({ id: `how ${told.id}`, kind: 'answer', title: told.title, label: told.title, description: told.shows?.press?.length ? w.show : w.open, group: w.how, icon: <BookOpenText />, run: () => showMe(told) })
    const items = inOrder(asked, hits).flatMap(one => one.hits)
    // A late result never displaces a local match or adds a heading above a person's finger.
    if (live?.length) {
      const seen = new Set(hits.map(one => one.id))
      for (const hit of live) {
        if (items.length >= MOST_IN_ALL) break
        const id = `record ${hit.href}`
        if (seen.has(id) || !can(hit.href)) continue
        seen.add(id)
        items.push({ id, kind: 'record', title: hit.title, label: hit.title, description: hit.line, group: t.more,
          note: open.get(HIT_PAGE[hit.kind])?.label ?? hit.group, inLine: !nearness(hit.title, q), icon: picture(HIT_PAGE[hit.kind]), run: to(hit.href) })
      }
    }
    return { items, groups: { [t.open]: { alone: '' } } }
  }, [asked, box, box.beat, me, modules, live, t, w, heard, waits, beside])

  const ask: Row | undefined = typed && askIt ? { id: 'ask', plain: true, label: t.ask.replace('{words}', asked.trim()), icon: <AskSign />, shortcut: '⇧ ↵', run: () => askIt.run(asked.trim()) } : undefined
  const label = ear.hears ? w.stop : w.speak
  const mic = <TaskMic line={asked} done={onClose} search={{ can: ear.can, label, on: ear.hears, tap: () => ear.on ? ear.listen() : setConsent(!consent) }} />
  // Off until this person turns it on, and before that it says where the sound goes.
  const notice = consent && !ear.on ? <div className="ws-find-ear"><b>{w.turn}</b><p>{w.turnLine}</p><span><Button size="sm" onClick={() => { ear.turn(true); setConsent(false); ear.listen() }}>{w.turnOn}</Button><Button size="sm" variant="ghost" onClick={() => setConsent(false)}>{w.not}</Button></span></div>
    : ear.wrong && !ear.hears ? <div className="ws-find-ear" role="status"><p>{w[`w_${ear.wrong}`]}</p></div>
      : ear.hears ? <div className="ws-find-ear" data-hears="" role="status"><i aria-hidden="true"><b /><b /><b /><b /><b /></i><p>{t.hearing}…</p><button type="button" className="ws-quiet" onClick={() => ear.turn(false)}>{w.turnOff}</button></div> : undefined
  const items = useOrderedMatches(asked, found.items)
  const shown = typed ? { ...found, items } : opening
  const finish = (next: () => void) => {
    document.querySelector<HTMLInputElement>('.ws-finder [role=combobox]')?.focus()
    next()
  }
  const end = typed && !items.length && !out && !ear.hears && (failed
    ? <WorkEnds small place="search" state="error" lang={spoken === 'vi' ? 'vi' : 'en'} retry={() => finish(retry)} />
    : <WorkEnds small place="search" state="miss" complete line={t.none} action={<button type="button" onClick={() => finish(() => setAsked(''))}>{t.clearSearch}</button>} />)
  return <CommandPalette autoFocus given sheet panel={acts.panel} actionsFor={typed ? acts.actionsFor : undefined} query={asked} marks={meant(asked)} items={shown.items} groups={shown.groups} last={ask} placeholder={ear.hears ? `${t.hearing}…` : t.find} emptyTitle="" emptyHint=""
    footer={failed && items.length > 0 ? <span className="ws-find-done" role="status"><span>{t.failed}</span><button type="button" onClick={() => finish(retry)}>{t.retry}</button></span> : out && !items.length ? <span role="status">{t.looking}</span> : undefined}
    tools={mic} notice={notice ?? end} busy={out || ear.hears} starts={typed ? undefined : opening.starts} keys={{ move: t.move, open: t.opens, yes: t.yes }}
    said={typed ? acts.said : done ? <span key={done.id} className="ws-find-done"><span>{done.words}</span>{done.back ? <button type="button" onClick={done.back}>{opening.undo}</button> : null}</span> : undefined}
    onQueryChange={setAsked} onClose={onClose} onSelect={(item) => { onClose(); (item as Row).run() }} />
}
