// origin: siso build. A page through time: a line to drag along, the page as it stood then, what came and what went, and who did it.
import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Bot, Eye, EyeOff, Undo2 } from 'lucide-react'
import { SkeletonText, StateNotice, getLocale, intlLocale, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useBox, useMe, useOne, usePeople } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { pennedBy } from '../base/seen.ts'
import { Do } from '../base/do.tsx'
import { clock, count, dayStart, go, to, when, words } from '../base/words.ts'
import { compare, weight } from './compare.ts'
import { putBack, stagesOf } from './past.ts'
import { Sheet } from './sheet.tsx'
import { useFirstChange, usePast } from './use-sheet.ts'
import './versions.css'

const useT = words(
  { gone: 'This page is not here', goneLine: 'It was deleted, or the address is wrong.', all: 'All pages', untitled: 'Untitled', now: 'Now', first: 'The first version', back: 'Put it back', isBack: 'The page is as it was', show: 'Show what changed', plain: 'Hide what changed', line: 'Versions', words: 'word|words', deed: 'What the agent did', put: 'Put back to', only: 'Nothing has changed on this page yet', away: 'The versions could not be fetched', awayLine: 'Check the connection and open them again.', and: 'and' },
  { gone: 'Không có trang này', goneLine: 'Trang đã bị xoá hoặc địa chỉ sai.', all: 'Tất cả trang', untitled: 'Chưa đặt tên', now: 'Hiện tại', first: 'Phiên bản đầu tiên', back: 'Khôi phục bản này', isBack: 'Trang đã trở lại như trước', show: 'Hiện phần thay đổi', plain: 'Ẩn phần thay đổi', line: 'Các phiên bản', words: 'từ', deed: 'Việc trợ lý đã làm', put: 'Khôi phục về', only: 'Trang này chưa có thay đổi nào', away: 'Chưa tải được các phiên bản', awayLine: 'Kiểm tra kết nối rồi mở lại.', and: 'và' },
)
const dayOf = (at: number) => new Intl.DateTimeFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(at)
const longDay = (at: number) => new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(at)

export default function Versions({ id }: { id: string }) {
  const box = useBox(), t = useT(), { toast } = useToast(), doc = useOne('doc', id), me = useMe(), people = usePeople(), past = usePast(doc), scroll = useRef<HTMLDivElement>(null), [picked, setPicked] = useState<string | null>(null), [marks, setMarks] = useState(true)
  const stages = useMemo(() => (doc && Array.isArray(past) ? stagesOf(doc, past) : []), [doc, past]), all = useMemo(() => stages.map((one, n) => (n ? compare(stages[n - 1]!.body, one.body) : one.body)), [stages]), sizes = useMemo(() => all.map((one, n) => (n ? weight(one) : { came: 0, gone: 0 })), [all])
  const last = stages.length - 1, found = stages.findIndex((one) => one.id === picked), at = found < 0 ? last : found, stage = stages[at]
  useFirstChange(scroll, `${stage?.id} ${marks}`)
  if (!doc) return <NotHere title={t.gone} line={t.goneLine} back={['docs']} backLabel={t.all} />
  if (past === 'away') return <div className="ws-sheet"><StateNotice kind="error" title={t.away} why={t.awayLine} /></div>
  if (!stage) return <div className="ws-sheet"><SkeletonText lines={8} /></div>
  const size = sizes[at]!, before = stages[at - 1], renamed = marks && before && before.title !== stage.title, may = !doc.bin && !doc.locked && pennedBy((of, one) => box.one(of, one), me, doc), who = stage.who.map((one) => people.get(one)), names = who.map((one) => one?.name ?? '?').join(` ${t.and} `), most = Math.max(24, ...sizes.map((one) => one.came + one.gone)), step = Math.ceil(stages.length / 7)
  let said = -99
  const labels = stages.map((one, n) => { if (n === last) return t.now; const fresh = !n || dayStart(stages[n - 1]!.at) !== dayStart(one.at); if (!fresh || n - said < step || last - n < step * .6) return ''; said = n; return dayOf(one.at) })
  const back = () => { putBack(box, id, stage); toast({ type: 'success', title: t.isBack }); go('docs', id) }
  return (
    <div className="ws-past">
      <header>
        <a data-up="" href={to('docs', id)}><ArrowLeft aria-hidden="true" />{doc.title || t.untitled}</a>
        <div className="ws-past-top"><h1>{at === last && !last ? t.first : longDay(stage.at)}<time>{clock(stage.at)}</time></h1>{may && at < last ? <Do icon={<Undo2 aria-hidden="true" />} label={t.back} onClick={back} /> : null}</div>
        <p>
          <span className="ws-past-who">{who.map((one, n) => <Who key={one?.id ?? n} person={one} size={30} />)}<b>{names}</b></span>
          {size.came ? <ins>+{count(size.came, t.words)}</ins> : null}{size.gone ? <del>−{count(size.gone, t.words)}</del> : null}
          {stage.back ? <span><Undo2 aria-hidden="true" />{t.put} {when(stage.back)}</span> : null}
          {stage.deeds.map((one) => (box.one('deed', one) ? <a key={one} href={to('agents', one)}><Bot aria-hidden="true" />{t.deed}</a> : null))}
          {last ? <button type="button" className="ws-quiet" onClick={() => setMarks(!marks)}>{marks ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}{marks ? t.plain : t.show}</button> : <span>{t.only}</span>}
        </p>
      </header>
      <div className="ws-past-page" ref={scroll}>
        <article key={stage.id}><h2>{renamed ? <><del>{before.title || t.untitled}</del> <ins>{stage.title || t.untitled}</ins></> : stage.title || t.untitled}</h2><Sheet blocks={marks ? all[at]! : stage.body} /></article>
      </div>
      {last ? <footer className="ws-past-line" data-many={stages.length > 14 || undefined} style={{ '--at': at / last } as object}>
        <ol aria-hidden="true">{stages.map((one, n) => <li key={one.id} data-on={n === at || undefined} data-after={n > at || undefined} style={{ '--x': n / last, '--came': Math.sqrt(sizes[n]!.came / most), '--gone': Math.sqrt(sizes[n]!.gone / most) } as object}><i /><i /><Who person={people.get(one.who.at(-1)!)} size={n === at ? 38 : 24} />{labels[n] ? <small>{labels[n]}</small> : null}</li>)}</ol>
        <input type="range" autoFocus min={0} max={last} step={1} value={at} aria-label={t.line} aria-valuetext={`${longDay(stage.at)} ${clock(stage.at)}, ${names}`} onChange={(event) => setPicked(stages[Number(event.target.value)]!.id)} />
      </footer> : null}
    </div>
  )
}
