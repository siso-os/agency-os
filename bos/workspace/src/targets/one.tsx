// origin: siso build. One target: how far it is, which posts count, and which do not yet, with why.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { Button, Field, formatNumber, Input, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { fill, typedCount } from '../base/money-say.ts'
import { formatDate, go } from '../base/words.ts'
import { setTarget } from './acts.ts'
import { Filled } from './filled.tsx'
import type { PostTarget } from './kinds.ts'
import { progressOf, outInWeek } from './kept.ts'
import { PACE_TONE, useT, wrongSays } from './words.ts'

export function OneTarget({ one }: { one: PostTarget }) {
  const t = useT(), box = useBox(), me = useMe(), { lang } = useHouse(), { toast } = useToast(), posts = useAll('clientpost'), accounts = useAll('viewaccount'), snaps = useAll('viewsnap'), now = useNow(60_000), [typed, setTyped] = useState(String(one.many)), [week, setWeek] = useState(String(one.week ?? '')), [day, setDay] = useState(String(one.day ?? ''))
  const report = useMemo(() => progressOf(one, posts, accounts, snaps, now), [one, posts, accounts, snaps, now]), titles = new Map(posts.map((post) => [post.id, post.words])), many = typedCount(typed), { pacing } = report, may = one.by === me.id || isOwner(me)
  const asWeek = typedCount(week) || undefined, asDay = typedCount(day) || undefined, same = many === one.many && asWeek === one.week && asDay === one.day
  const save = () => { const wrong = setTarget(box, { ...one, many, week: asWeek, day: asDay }, one); toast(wrong ? { type: 'error', title: wrongSays(wrong, lang === 'vi') } : { type: 'success', title: t.saved }) }
  return (
    <div className="tg-one">
      <header><strong>{fill(t.progress, { a: formatNumber(report.counted), b: formatNumber(report.target) })}</strong><StatusBadge tone={PACE_TONE[pacing.status]}>{t[pacing.status]}</StatusBadge><Filled bps={report.completionBps} label={fill(t.progress, { a: report.counted, b: report.target })} /><p>{[accounts.find((each) => each.id === one.account)?.handle, report.remaining ? fill(t.left, { n: report.remaining }) : '', one.week && pacing.phase === 'active' ? fill(t.thisWeek, { a: outInWeek(one, posts, snaps, now), b: one.week }) : '', one.day ? fill(t.dayLimit, { n: one.day }) : '', pacing.phase === 'active' && pacing.minPostsPerRemainingDay ? fill(t.perDay, { n: pacing.minPostsPerRemainingDay }) : '', one.words].filter(Boolean).join(' · ')}</p></header>
      <section><h2>{t.counted}</h2>{report.countedPosts.length ? <ul>{report.countedPosts.map((post) => <li key={post.id}><a href={post.externalUrl} target="_blank" rel="noreferrer">{titles.get(post.id)}</a><span>{formatDate(post.publishedAtMs)}</span></li>)}</ul> : <p className="ws-none">{t.none}</p>}</section>
      {report.excludedPosts.length ? <section><h2>{t.notCounted}</h2><ul>{report.excludedPosts.map((post) => <li key={post.postId}><b>{titles.get(post.postId)}</b><span>{wrongSays(post.reason, lang === 'vi')}</span></li>)}</ul></section> : null}
      {may ? <form className="tg-form" onSubmit={(event) => { event.preventDefault(); if (many > 0 && !same) save() }}><Field label={t.many}>{(part) => <Input {...part} inputMode="numeric" value={typed} maxLength={6} onChange={(event) => setTyped(event.target.value)} />}</Field><Field label={t.week}>{(part) => <Input {...part} inputMode="numeric" value={week} maxLength={6} onChange={(event) => setWeek(event.target.value)} />}</Field><Field label={t.day}>{(part) => <Input {...part} inputMode="numeric" value={day} maxLength={6} onChange={(event) => setDay(event.target.value)} />}</Field><div className="tg-acts"><Button type="submit" disabled={many <= 0 || same}>{t.save}</Button><Button type="button" variant="outline" onClick={() => { box.drop('posttarget', one.id); go('targets') }}>{t.remove}</Button></div></form> : null}
    </div>
  )
}
