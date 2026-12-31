// origin: siso build. Lists that come round. Today's as cards with a ring that fills; under them every list, with its last weeks as
// one mark a day.
import { Activity, ClipboardList, Clock, Plus, UserPlus } from 'lucide-react'
import { ListCard, useNow, useRepeatText } from '@siso-blocks/bos'
import { NotHere } from '../base/nothing.tsx'
import { useAll, useBox, useHouse, useMe, type Box } from '../base/box.ts'
import { Glyph, TONE, readGlyph } from '../base/glyph.tsx'
import type { Checklist, Round } from '../base/model.ts'
import { Faces, Head } from '../base/parts.tsx'
import { DoLink } from '../base/do.tsx'
import { go, to, words } from '../base/words.ts'
import { nameOf } from '../base/links.ts'
import { isOwner } from '../base/line.ts'
import { checkQuestions } from './questions.ts'
import { fromReady, READY } from './ready.ts'
import { DayPage, ListPage } from './list.tsx'
import { Marks, Ring } from './marks.tsx'
import { RoundPage } from './round.tsx'
import { dayOf, doneIn, fallsOn, isLate, live, makeList, marksOf, roundAt, roundsNow, today } from './rounds.ts'
import './checks.css'

const useT = words(
  { title: 'Checklists', attention: 'For your attention', make: 'New checklist', today: 'Today', every: 'Every list', by: 'by', done: 'Done', late: 'Late', of: 'of', nothing: 'Nothing comes round today', none: 'No checklists yet', empty: 'Empty checklist', unnamed: 'No name', steps: 'steps', gone: 'This list is not here any more.' },
  { title: 'Việc định kỳ', attention: 'Cần lưu ý', make: 'Danh sách mới', today: 'Hôm nay', every: 'Tất cả danh sách', by: 'trước', done: 'Xong', late: 'Trễ', of: 'trên', nothing: 'Hôm nay không có việc định kỳ', none: 'Chưa có danh sách nào', empty: 'Danh sách trống', unnamed: 'Chưa đặt tên', steps: 'bước', gone: 'Danh sách này không còn nữa.' },
)
const WEEKS = 28, DAY = /^\d{4}-\d{2}-\d{2}$/
/** Who or what a round was begun for. */
const aboutOf = (box: Box, round?: Round) => (round?.on ? nameOf(box)(round.on.of, round.on.id) || undefined : round?.who && round.who !== box.me ? box.one('person', round.who)?.name : undefined)
export default function Checks({ path: [id, key] }: { path: string[] }) {
  const t = useT(), box = useBox(), lists = useAll('list'), rounds = useAll('round')
  if (id === 'new') return <New />
  if (!id) return <Every />
  const list = lists.find((one) => one.id === id)
  if (!list || list.bin) return <NotHere title={t.gone} back={['checks']} backLabel={t.title} />
  if (!key) return <ListPage key={id} list={list} />
  const kept = rounds.find((one) => one.id === `${id}.${key}`), [day = '', who] = key.split('.')
  if (list.each && !who && DAY.test(day)) return <DayPage key={key} list={list} day={day} />
  return DAY.test(day) || kept ? <RoundPage key={key} list={list} round={roundAt(box, list, key, box.me)} about={aboutOf(box, roundAt(box, list, key, box.me))} /> : <ListPage key={id} list={list} />
}
function Every() {
  const t = useT(), box = useBox(), now = useNow(60_000), said = useRepeatText(), lists = useAll('list').filter((one) => !one.bin).sort((a, z) => a.order - z.order)
  useAll('round')
  useAll('person')
  const { lang } = useHouse(), questions = isOwner(useMe()) ? checkQuestions(box, lang, now) : []
  const due = roundsNow(box, now), day = today(now), others = live(box).filter((list) => list.each && fallsOn(list, day) && !due.some((one) => one.list === list && one.round.who))
  return (
    <div className="ws-sheet ws-checks">
      <Head title={t.title}><DoLink icon={<Plus aria-hidden="true" />} label={t.make} href={to('checks', 'new')} /></Head>
      {questions.length > 0 && <ListCard className="ws-check-questions" title={t.attention} rows={questions.map(({ id, title, evidence, next, href }) => {
        const Icon = { reading: Activity, missing: Activity, late: Clock, shared: UserPlus, empty: ClipboardList, start: ClipboardList }[id]
        return { id, title, line: evidence, href, icon: <Icon />, mark: { text: next, tone: 'info' } }
      })} />}
      {!lists.length ? <Ready /> : <>
        <section className="ws-block"><h2>{t.today}</h2>{due.length || others.length ? <div className="ws-due-lists">{due.map(({ list, round }) => <Due key={round.id} list={list} round={round} late={isLate(list, round, now)} about={aboutOf(box, round)} />)}{others.map((list) => <DueAll key={list.id} list={list} day={day} />)}</div> : <p className="ws-none">{t.nothing}</p>}</section>
        <section className="ws-block"><h2>{t.every}</h2><ul className="ws-lists">{lists.map((list) => <li key={list.id}><a href={to('checks', list.id)}><Glyph icon={list.icon} size={18} tile /><span><b>{list.name || t.unnamed}</b><small>{said(list.repeat, list.start)}</small></span><Marks marks={marksOf(box, list, WEEKS, now)} /><Faces ids={list.who} size={26} /></a></li>)}</ul></section>
      </>}
    </div>
  )
}
function Due({ list, round, late, about }: { list: Checklist; round: Round; late: boolean; about?: string }) {
  const t = useT(), done = doneIn(round), all = round.steps.length
  return (
    <a className="ws-due-list" href={to('checks', list.id, round.id.slice(list.id.length + 1))} data-done={round.done ? '' : undefined} style={TONE[readGlyph(list.icon).tone]}>
      <Ring part={round.done ? 1 : all ? done / all : 0}><Glyph icon={list.icon} size={24} /></Ring>
      <span><b>{list.name || t.unnamed}</b><small data-late={late || undefined}>{round.done ? t.done : `${done} ${t.of} ${all}`}{about ? ` · ${about}` : ''}{!round.done && list.time ? ` · ${late ? t.late : t.by} ${late ? '' : list.time}` : ''}</small></span>
      <Faces ids={list.who} size={26} most={3} />
    </a>
  )
}
/** One that others do, each for themselves: how many have. */
function DueAll({ list, day }: { list: Checklist; day: string }) {
  const t = useT(), all = dayOf(useBox(), list, day), done = all.filter((one) => one.done), left = all.filter((one) => !one.done).map((one) => one.who!)
  return <a className="ws-due-list" href={to('checks', list.id, day)} data-done={left.length ? undefined : ''} style={TONE[readGlyph(list.icon).tone]}><Ring part={all.length ? done.length / all.length : 0}><Glyph icon={list.icon} size={24} /></Ring><span><b>{list.name || t.unnamed}</b><small>{done.length} {t.of} {all.length}</small></span><Faces ids={left} size={26} most={3} /></a>
}
function New() { const t = useT(); return <div className="ws-sheet ws-checks"><Head title={t.make} /><Ready /></div> }
/** Lists somebody has already thought through, each as the paper it would be. */
function Ready() {
  const t = useT(), box = useBox(), { lang } = useHouse(), said = useRepeatText(), start = '2026-01-05'
  const begin = (part: Partial<Checklist>) => go('checks', makeList(box, part).id)
  return (
    <div className="ws-ready">
      <button type="button" className="ws-ready-empty" onClick={() => begin({})}><Plus aria-hidden="true" /><b>{t.empty}</b></button>
      {READY.map((one) => { const part = fromReady(one, lang), steps = part.steps!; return (
        <button key={one.id} type="button" onClick={() => begin(part)} style={TONE[readGlyph(one.icon).tone]}>
          <span><Glyph icon={one.icon} size={18} tile /><b>{part.name}</b></span>
          <ul aria-hidden="true">{steps.slice(0, 5).map((step) => <li key={step.id}>{step.words}</li>)}</ul>
          <small>{one.repeat.every === 'never' ? '' : `${said(one.repeat, start)} · `}{steps.length} {t.steps}</small>
        </button>
      ) })}
    </div>
  )
}
