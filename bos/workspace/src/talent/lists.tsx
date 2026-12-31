// origin: siso build. Pages for clients: a few people of the roster, by an address that shuts by itself. What the client ticks comes back here, and one
// press holds the days of everybody they chose.
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, Copy, Heart } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import type { Shortlist, Talent } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { go, to } from '../base/words.ts'
import { addressFor, useCopied } from '../doors/use-window.ts'
import { holdLiked, shortlist, soonest, todayIn } from './acts.ts'
import { holds, type Span } from './dates.ts'
import { isOpen } from './door.ts'
import { Act, Day, Line, Portrait, Tag, Words } from './parts.tsx'
import { dayWords, put, spanWords, useT } from './say.ts'

export function MakeList({ talents, days, onDone }: { talents: string[]; days?: Span; onDone: (made?: Shortlist) => void }) {
  const t = useT(), box = useBox(), today = todayIn(box), some = useAll('talent').filter((one) => talents.includes(one.id)), [it, setIt] = useState({ title: '', client: '', words: '', until: soonest(today), from: days?.from ?? '', to: days?.until ?? '' }), set = (key: keyof typeof it) => (value: string) => setIt((was) => ({ ...was, [key]: value }))
  return <Act open onOpen={(open) => { if (!open) onDone() }} title={t.toClient} line={t.hides} does={t.make} off={!it.title.trim() || it.until < today || (!!it.from && !!it.to && it.to < it.from)} onDo={() => onDone(shortlist(box, { title: it.title.trim(), client: it.client.trim(), talents: some.map((one) => one.id), until: it.until, ...(it.words.trim() ? { words: it.words.trim() } : {}), ...(it.from ? { days: { from: it.from, until: it.to || it.from } } : {}) }))}>
    <p className="tal-act-who" data-wide="">{some.map((one) => <span key={one.id}><Portrait one={one} />{one.stage}</span>)}</p><Line autoFocus label={t.listTitle} value={it.title} onChange={set('title')} /><Line label={t.client} value={it.client} onChange={set('client')} /><Day label={t.from} value={it.from} onChange={set('from')} /><Day label={t.until} value={it.to} onChange={set('to')} /><Words label={t.listWords} rows={2} value={it.words} onChange={set('words')} /><Day label={t.listUntil} value={it.until} onChange={set('until')} />
  </Act>
}
const Heads = ({ some }: { some: Talent[] }) => <span className="tal-stack">{some.slice(0, 4).map((one) => <Portrait key={one.id} one={one} />)}</span>
export function Lists({ nav, at }: { nav: ReactNode; at?: string }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), talents = useAll('talent'), all = [...useAll('shortlist')].sort((a, z) => (z.answered ?? z.at) - (a.answered ?? a.at)), today = todayIn(box, useNow(60_000))
  return (
    <div className="ws-sheet tal"><Head title={t.lists}>{nav}</Head>
      {all.length ? <ul className="tal-rows">{all.map((one) => <li key={one.id}><a href={to('talent', 'lists', one.id)}><Heads some={talents.filter((each) => one.talents.includes(each.id))} /><span><b>{one.title}</b><small>{[one.client, isOpen(one, today) ? put(t.shutOn, dayWords(one.until, lang, { day: 'numeric', month: 'short' })) : t.isShut].filter(Boolean).join(' · ')}</small></span>{one.liked?.length ? <Tag tone="action">{put(t.chose, one.liked.length)}</Tag> : <Tag tone="neutral">{one.answered ? t.noAnswer : t.waitsClient}</Tag>}<ArrowUpRight aria-hidden="true" /></a></li>)}</ul> : <Nothing scene="studio-set" title={t.noLists} line={t.noListsLine}><Button onClick={() => go('talent')}>{t.roster}</Button></Nothing>}
      {at ? <OneList key={at} id={at} /> : null}
    </div>
  )
}
function OneList({ id }: { id: string }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), one = useOne('shortlist', id), bookings = useAll('booking'), talents = useAll('talent'), now = useNow(60_000), today = todayIn(box, now), url = one ? addressFor(box, one.key) : '', [copied, copy] = useCopied(url), close = () => go('talent', 'lists')
  if (!one) return <Opened open title={t.lists} onClose={close}><NotHere bare title={t.gone} onBack={close} backLabel={t.lists} /></Opened>
  const open = isOpen(one, today), some = one.talents.flatMap((each) => talents.find((talent) => talent.id === each) ?? []), chosen = some.filter((each) => one.liked?.includes(each.id)), held = (who: string) => !!one.days && bookings.some((each) => each.talent === who && (holds(each, now) || each.state === 'sure') && each.title === one.title && each.from === one.days!.from), left = chosen.filter((each) => !held(each.id))
  const hold = () => { const made = holdLiked(box, one); toast({ type: made.length ? 'success' : 'info', title: made.length ? put(t.held, made.length) : t.offDay, ...(made.length ? { action: { label: t.undo, onClick: () => { box.undo() } } } : {}) }) }
  return (
    <Opened open title={one.title} description={one.client || undefined} onClose={close} aside={open ? <MoreMenu label={t.more} items={[{ id: 'shut', label: t.shut, onSelect: () => box.patch('shortlist', one.id, { off: Date.now() }) }]} /> : null}>
      <div className="tal-list"><header><div><p>{open ? put(t.shutOn, dayWords(one.until, lang)) : t.isShut}{one.days ? <span>{spanWords(one.days, lang)}</span> : null}</p><strong>{one.answered ? put(t.chose, chosen.length) : t.waitsClient}</strong></div></header>
        {one.said ? <blockquote>{one.said}<small>{one.client}</small></blockquote> : null}
        <ul className="tal-rows">{some.map((each) => <li key={each.id} data-chosen={one.liked?.includes(each.id) || undefined}><a href={to('talent', each.id)}><Portrait one={each} /><span><b>{each.stage}</b><small>{each.craft.join(', ')}</small></span>{held(each.id) ? <Tag tone="ok">{t.holdDays}</Tag> : null}{one.liked?.includes(each.id) ? <Heart aria-label={put(t.chose, 1)} className="tal-heart" /> : null}</a></li>)}</ul>
        <p className="tal-help">{t.hides}</p></div>
      {open || (left.length && one.days) ? <ThingFoot>{open ? <><a className="ws-quiet tal-look" href={url} target="_blank" rel="noreferrer"><ArrowUpRight aria-hidden="true" /><span>{t.look}</span></a><Button variant={left.length && one.days ? 'outline' : 'default'} onClick={copy}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? t.copied : t.copy}</Button></> : null}{left.length && one.days ? <Button onClick={hold}>{t.holdThem}</Button> : null}</ThingFoot> : null}
    </Opened>
  )
}
