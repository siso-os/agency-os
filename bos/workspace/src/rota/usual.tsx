// origin: siso build. How many are needed in a usual week: said once in one line, then seen as blocks that can be pressed.
import { useMemo, useState } from 'react'
import { CornerDownLeft, Plus, Trash2 } from 'lucide-react'
import { useMedia } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { TONE, TONES } from '../base/glyph.tsx'
import { newId, type Need, type Post } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { DAY, wallOf, zoneOf } from '../calendar/times.ts'
import { Who } from '../agents/face.tsx'
import { works } from '../base/line.ts'
import { MINUTE, SLOT, axisOf, coverOf, dayAt, lanes, lasts, needSpans, weekFrom } from './plan.ts'
import { NeedLine } from './pops.tsx'
import { layNeeds, newPost, postNamed, readNeeds, sayDays } from './read.ts'
import { brief, sayDay } from './say.ts'
import { path } from './shape.tsx'
import { across } from './use-week.ts'
import { useT } from './words.ts'

/** Any Monday: only the days of the week count here. */
const MONDAY = '2024-01-01'
export function Usual() {
  const t = useT(), box = useBox(), me = useMe(), narrow = useMedia('(max-width: 720px)'), { lang } = useHouse(), kinds = useAll('post'), zone = zoneOf(box), today = dayAt(Date.now(), zone), [typed, setTyped] = useState(''), [open, setOpen] = useState<string | null>(null), [wrong, setWrong] = useState(false)
  const posts = useMemo(() => kinds.filter((one) => !one.bin).sort((a, z) => a.order - z.order), [kinds]), days = weekFrom(MONDAY), said = readNeeds(typed, today)
  const usual = useMemo(() => posts.map((one) => ({ ...one, dates: undefined })), [posts]), axis = useMemo(() => axisOf(needSpans(usual, weekFrom(MONDAY))), [usual]), per = axis.span / 15
  const shape = useMemo(() => { const from = wallOf(MONDAY) + axis.cut * MINUTE, cover = coverOf([], usual, from, from + 7 * DAY, zone), tops = Array.from({ length: 7 }, (_, day) => Array.from({ length: per }, (_, at) => cover.posts.reduce((n, one) => n + (one.need[day * (DAY / SLOT) + at] ?? 0), 0))), most = Math.max(2, ...tops.flat()); return path(tops, 7, per, most * 1.06) }, [usual, axis, per, zone])
  const keep = (post: Post, needs: Need[]) => box.patch('post', post.id, { needs, by: me.id, at: Date.now() }), one = (post: Post, need: Need, part: Partial<Need>) => keep(post, post.needs.map((each) => (each.id === need.id ? { ...each, ...part } : each)))
  const send = () => { if (!said) return setWrong(!!typed.trim()); layNeeds(box, said); setTyped('') }
  return (
    <section className="ws-rota-usual">
      <form className="ws-rota-say" onSubmit={(event) => { event.preventDefault(); send() }}>
        <input value={typed} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} placeholder={t.hint} aria-label={t.dayNeeds} aria-invalid={wrong || undefined} spellCheck={false} autoComplete="off" />
        <button type="submit" aria-label={t.added} disabled={!said}><CornerDownLeft aria-hidden="true" /></button>
        <p aria-live="polite">{said ? <><b>{said.date ? sayDay(said.date, { weekday: 'short', day: 'numeric', month: 'short' }, lang) : sayDays(said.days, lang)}</b><b>{said.from} – {said.until}</b>{said.needs.map(({ many, name }) => { const post = postNamed(posts, name); return <span key={name} style={TONE[post?.tone ?? 'neutral']}>{many} {post?.name ?? name}{post ? null : <Plus aria-hidden="true" />}</span> })}</> : null}</p>
      </form>
      {posts.length ? <div className="ws-rota-board" data-days={7} data-usual="" style={{ '--days': 7, '--hours': axis.span / 60 } as Record<string, number>}>
        <div className="ws-rota-top">
          <div className="ws-rota-corner" />
          <div className="ws-rota-shape"><svg viewBox={`0 0 ${7 * per} 100`} preserveAspectRatio="none" aria-hidden="true"><path data-of="need" d={shape} style={{ d: `path("${shape}")` } as object} /></svg></div>
          <span /><div className="ws-rota-days">{days.map((day) => <span key={day}><b>{sayDay(day, { weekday: narrow ? 'narrow' : 'short' }, lang)}</b></span>)}</div>
        </div>
        <div className="ws-rota-rows">
          <div className="ws-rota-back" aria-hidden="true">{days.map((day, n) => <i key={day} data-weekend={n > 4 || undefined} />)}</div>
          {posts.map((post) => {
            const items = days.flatMap((_, d) => post.needs.filter((need) => need.days.includes(d + 1)).map((need) => { const [from, until] = lasts(need), a = from < axis.cut ? from + 1440 : from; return { need, day: a === from ? d : d - 1, from: a, until: a + until - from } })), rows = days.map((_, d) => lanes(items.filter((each) => each.day === d)))
            return (
              <div key={post.id} className="ws-rota-row" data-row={post.id} data-kind="post" style={{ '--lanes': Math.max(...rows.map((each) => each.many)) } as Record<string, number>}>
                <PostName post={post} />
                <div className="ws-rota-track">
                  {days.map((day, d) => <button key={day} type="button" data-cell="1" style={{ insetInlineStart: `${d / 7 * 100}%`, inlineSize: `${100 / 7}%` }} aria-label={`${t.added}, ${post.name}, ${sayDay(day, { weekday: 'long' }, lang)}`} onClick={() => { const same = post.needs.find((need) => need.days.includes(d)) ?? post.needs[0], need: Need = { id: newId(), days: [d + 1], from: same?.from ?? '09:00', until: same?.until ?? '17:00', many: same?.many ?? 1 }; keep(post, [...post.needs, need]); setOpen(`${need.id} ${d}`) }}><Plus aria-hidden="true" /></button>)}
                  {items.map(({ need, day, from, until }) => { const id = `${need.id} ${day}`; return (
                    <Pop key={id} label={post.name} className="ws-rota-pop" align="center" open={open === id} onOpen={(next) => setOpen(next ? id : null)} trigger={<button type="button" className="ws-rota-piece" data-kind="need" style={{ ...across({ axis, days }, day, from, until), '--lane-n': rows[day]!.of.get(items.find((each) => each.need === need && each.day === day)!) ?? 0, ...TONE[post.tone] } as object} aria-label={`${need.many} ${post.name}, ${sayDay(days[day] ?? days[0]!, { weekday: 'long' }, lang)} ${need.from} – ${need.until}`}><b>{need.many}</b><span>{brief(from, until)}</span></button>}>
                      <NeedLine need={need} post={post} onChange={(part) => one(post, need, part)} onOut={() => { setOpen(null); keep(post, post.needs.filter((each) => each !== need)) }} />
                      <div className="ws-rota-week" role="group" aria-label={t.every}>{days.map((each, d) => <button key={each} type="button" aria-pressed={need.days.includes(d + 1)} aria-label={sayDay(each, { weekday: 'long' }, lang)} onClick={() => { const next = need.days.includes(d + 1) ? need.days.filter((n) => n !== d + 1) : [...need.days, d + 1].sort(); if (next.length) one(post, need, { days: next }) }}>{sayDay(each, { weekday: 'narrow' }, lang)}</button>)}</div>
                      <footer><button type="button" className="ws-quiet" data-danger="" onClick={() => { setOpen(null); keep(post, post.needs.filter((each) => each !== need)) }}><Trash2 aria-hidden="true" />{t.remove}</button></footer>
                    </Pop>) })}
                </div>
              </div>)
          })}
        </div>
        <button type="button" className="ws-quiet ws-rota-more" onClick={() => newPost(box, t.job)}><Plus aria-hidden="true" />{t.job}</button>
      </div> : null}
      {posts.some((one) => Object.keys(one.dates ?? {}).some((day) => day >= today)) ? <ul className="ws-rota-dates">{[...new Set(posts.flatMap((one) => Object.keys(one.dates ?? {})))].filter((day) => day >= today).sort().map((day) => <li key={day}><b>{sayDay(day, { weekday: 'short', day: 'numeric', month: 'short' }, lang)}</b>{posts.flatMap((post) => (post.dates?.[day] ?? []).map((need) => <span key={need.id} style={TONE[post.tone]}>{need.many} {post.name}<small>{need.from} – {need.until}</small></span>))}</li>)}</ul> : null}
    </section>
  )
}

/** A job: its word, its colour, and who can do it. */
function PostName({ post }: { post: Post }) {
  const t = useT(), box = useBox(), people = useAll('person').filter(works), keep = (part: Partial<Post>) => box.patch('post', post.id, { ...part, by: box.me, at: Date.now() })
  return (
    <Pop label={post.name} className="ws-rota-pop" side="right" trigger={<button type="button" className="ws-rota-name"><i className="ws-rota-dot" style={TONE[post.tone]} /><span><b>{post.name}</b>{post.who.length ? <Faces ids={post.who} size={20} most={5} /> : null}</span></button>}>{(close) => <>
      <input className="ws-box" aria-label={t.name} defaultValue={post.name} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== post.name) keep({ name }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      <div className="ws-tones" role="group" aria-label={t.what}>{TONES.map((tone) => <button key={tone} type="button" aria-label={tone} aria-pressed={post.tone === tone} style={TONE[tone]} onClick={() => keep({ tone })} />)}</div>
      <ul className="ws-rota-picks" aria-label={t.fits}>{people.map((one) => { const on = post.who.includes(one.id); return <li key={one.id}><button type="button" aria-pressed={on} data-pale={(!on && post.who.length > 0) || undefined} onClick={() => keep({ who: on ? post.who.filter((id) => id !== one.id) : [...post.who, one.id] })}><Who person={one} size={28} /><span><b>{one.name}</b></span></button></li> })}</ul>
      <footer><button type="button" className="ws-quiet" data-danger="" onClick={() => { close(); keep({ bin: Date.now() }) }}><Trash2 aria-hidden="true" />{t.remove}</button></footer>
    </>}</Pop>
  )
}
