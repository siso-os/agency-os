// origin: workspace. Answers and news have their own lists. A news shortcut can never act on a question.
import { useMemo, useState } from 'react'
import { ArrowRight, Moon, Smartphone } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { goingOf } from '../answering.ts'
import { useDevice } from '../base/app.ts'
import { WorkEnds } from '@siso-blocks/bos/cards'
import { useAll, useBox, useHouse, useMe, usePeople, useSaving } from '../base/box.ts'
import { Folds } from '../base/folds.tsx'
import { noticeUnread } from '../base/model.ts'
import { useQuietSince } from '../base/reading.ts'
import { Unread } from '../base/reading.tsx'
import { Rolled } from '../base/rolled.tsx'
import { to, words } from '../base/words.ts'
import { askKeys, AskRow, HAND, lineOf, Missing, momentOf, moved, useAnswer, useMoved, useStill } from '../home/api.ts'
import { useHas } from '../modules.tsx'
import { isWhole, type Needs } from '../needs.ts'
import { heard, lookedAt, toldBy, type Entry } from './list.ts'
import { NewsList } from './news.tsx'
import { useLooked } from './use-looked.ts'
import { evaluateQuietHours } from './quiet.ts'
import { useNewsWords } from './words.ts'
import './bell.css'

const useT = words(
  { needs: 'Needs you', all: 'All {n}', more: '{n} more', none: 'Nothing waits for you.', today: 'Open my day', close: 'Close', going: 'Your last answer is on its way.', first: 'First now', fresh: 'New', waits: 'Still waiting', tellPhone: 'Get these on your phone', busy: '{n} with your agents', quietNow: 'Quiet hours ({zone}) until {until}' },
  { needs: 'Cần bạn', all: 'Xem cả {n}', more: 'Còn {n} việc', none: 'Không có gì đang chờ bạn.', today: 'Xem ngày của tôi', close: 'Đóng', going: 'Câu trả lời cuối của bạn đang được gửi.', first: 'Làm trước tiên', fresh: 'Mới', waits: 'Vẫn đang chờ', tellPhone: 'Nhận tin này trên điện thoại', busy: '{n} việc trợ lý đang làm', quietNow: 'Giờ yên tĩnh ({zone}) đến {until}' },
)
export default function Panel({ needs: all, onClose }: { needs: Needs; onClose: () => void }) {
  const needs = useStill(all), list = useMoved<HTMLDivElement>(needs.stands.map(one => one.id).join('\n'), moved), t = useT(), labels = useNewsWords(), has = useHas(), device = useDevice()
  const box = useBox(), saving = useSaving(), house = useHouse(), me = useMe(), people = usePeople(), since = useQuietSince(), now = useNow(60_000), onSay = useAnswer(), notices = useAll('notice')
  const mine = useMemo(() => notices.filter(one => one.to === me.id), [notices, me.id]), many = needs.yours.length, quiet = evaluateQuietHours(now, { person: me, house })
  const [seen] = useState(() => lookedAt(me.id)), same = useMemo(() => toldBy(box, needs.stands, mine), [box, needs.stands, mine])
  const [told] = useState(() => new Set(mine.flatMap(one => (!one.read && same.get(one.id)?.id) || [])))
  const unread = mine.filter(one => noticeUnread(one, now))
  const urgent = unread.some(one => one.alarm === 'now'), complete = isWhole(needs, since) && saving.state !== 'waiting'
  const [news, setNews] = useState(() => urgent || (!many && !!mine.length))
  const [limit, setLimit] = useState(5)
  const { first, fresh, waits, more } = heard(box, needs.stands, [], seen, now, { told, waits: limit })
  useLooked(me.id, news ? '' : [...first, ...fresh, ...waits].map(one => one.id).join('\n'))
  const heap = (name: string, entries: Entry[], isNew = false) => entries.length ? <section aria-label={name}><h3>{name}</h3>
    <Folds ones={entries} of={one => one.id}>{({ need }) => need && <AskRow line={lineOf(box, need)} face narrow fresh={isNew ? t.fresh : undefined} now={now} onSay={onSay} over={needs.over(need.id)} />}</Folds>
  </section> : null
  const switchTo = (next: boolean) => { setNews(next); list.current?.scrollTo?.(0, 0) }
  const end = (place: 'needs' | 'bell') => <WorkEnds small place={place} complete={complete} pictures={house.icons !== 'line'}
    state={!mine.length && momentOf(box) === 'first' ? 'new' : 'done'} line={place === 'needs' ? t.none : labels.empty}
    action={has('day') ? <a href={to('day')}>{t.today}</a> : <button type="button" onClick={onClose}>{t.close}</button>} />
  return <div className="ws-bell-all" data-asks="" tabIndex={-1} ref={list} {...HAND} onKeyDown={news ? undefined : askKeys} onClick={event => { if ((event.target as Element).closest('a')) onClose() }}>
    <header>
      <button type="button" aria-pressed={!news} onClick={() => switchTo(false)}>{t.needs}{many ? <small><Rolled id="needs" value={many} /></small> : null}</button>
      <button type="button" aria-pressed={news} onClick={() => switchTo(true)}>{labels.news}{unread.length ? <small data-urgent={urgent || undefined}>{urgent ? labels.urgent + ' · ' : ''}{unread.length}</small> : null}</button>
      {!news && many && has('day') ? <a href={to('day')}>{t.all.replace('{n}', String(many))}<ArrowRight aria-hidden="true" /></a> : null}
    </header>
    {quiet.quiet ? <p className="ws-bell-quiet"><Moon size={14} aria-hidden="true" /><span>{t.quietNow.replace('{zone}', quiet.zone).replace('{until}', quiet.window.until)}</span></p> : null}
    {since !== null ? <p>{labels.offline} · <Unread since={since} /></p> : saving.state === 'waiting' ? <p role="status">{labels.waiting}</p> : <Missing />}
    {news ? !mine.length ? end('bell') : <NewsList key={me.id} notes={mine} questions={same} now={now} complete={complete} /> : <>
      {!needs.stands.length && complete ? <div className="ws-bell-empty">{goingOf(box).size ? <b>{t.going}</b> : end('needs')}</div> : null}
      {heap(t.first, first)}{heap(t.fresh, fresh, true)}{heap(t.waits, waits)}
      {more ? <button type="button" className="ws-bell-more" onClick={() => setLimit(limit + 30)}>{t.more.replace('{n}', String(more))}<ArrowRight aria-hidden="true" /></button> : null}
      {needs.agents.length && has('agents') ? <a className="ws-bell-busy" href={to('agents')}>{[...new Set(needs.agents.map(one => one.agent))].slice(0, 3).map(id => <Who key={id} person={people.get(id)} size={24} />)}{t.busy.replace('{n}', String(needs.agents.length))}</a> : null}
    </>}
    {box.source.phones && !device.phone ? <a className="ws-news-phone" href={to('settings', 'phone')}><Smartphone aria-hidden="true" />{t.tellPhone}</a> : null}
  </div>
}
