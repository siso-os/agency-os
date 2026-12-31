// origin: siso build. The portrait carries its own background. The strip reads the same days as the hold.
import { Thing, type ThingSize } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { go, words } from '../base/words.ts'
import { usePicture } from '../files/use-kept.ts'
import type { Talent } from './kinds.ts'
import { matterOf, weekdayOf, type Span } from './dates.ts'
import { weekOf, type availability } from './availability.ts'
import { portfolio } from './portfolio.ts'
import { Portrait, useMatter } from './parts.tsx'
import { useClashWords } from './holding.tsx'
import { dayWords, put, spanWords, stateWords, useT } from './say.ts'

export const useRosterWords = words(
  { search: 'Search', hold: 'Hold {it}', holdToday: 'Hold today', undo: 'Undo', held: 'Days held for {it}', next: 'Free {it}', only: 'Show free only', everyone: 'Show everyone', dates: 'Choose dates', booked: 'Booked', heldFor: 'On hold', asked: 'Awaiting confirmation', starting: 'Joining the roster', more: 'More', select: 'Choose several', done: 'Done choosing', rows: 'Rows', cards: 'Cards', open: 'Open', work: 'Last work', tomorrow: 'Tomorrow', working: 'Working · {it}', by: 'Requested by {it}' },
  { search: 'Tìm kiếm', hold: 'Giữ {it}', holdToday: 'Giữ hôm nay', undo: 'Rút lại', held: 'Đã giữ lịch cho {it}', next: 'Rảnh {it}', only: 'Chỉ xem người rảnh', everyone: 'Xem tất cả', dates: 'Chọn ngày', booked: 'Đã đặt', heldFor: 'Đang giữ', asked: 'Đang chờ xác nhận', starting: 'Đang gia nhập', more: 'Thêm', select: 'Chọn nhiều', done: 'Chọn xong', rows: 'Dòng', cards: 'Thẻ', open: 'Mở', work: 'Việc gần nhất', tomorrow: 'Ngày mai', working: 'Đang làm · {it}', by: '{it} đã giữ lịch' },
)
export type Candidate = { id: string; one: Talent; info: ReturnType<typeof availability>; lacks?: string | undefined }
function Photo({ src }: { src: string }) {
  const url = usePicture(src)
  return url ? <img src={url} alt="" /> : null
}
export function RosterRecords({ rows, span, chosen, pick, hold, view, focus, resize, today, now, selecting }: {
  rows: Candidate[]; span: Span; chosen: string[]; pick: (id: string) => void; hold?: ((id: string) => void) | undefined
  view: ThingSize; focus: string; resize: (id: string, next: ThingSize) => void; today: string; now: number; selecting: boolean
}) {
  const t = useT(), w = useRosterWords(), { lang } = useHouse(), clash = useClashWords(), describe = useMatter(lang)
  const single = span.from === today && span.until === today
  const dates = (days: Span) => spanWords(days, lang).replace(' – ', lang === 'vi' ? ' đến ' : ' to ')
  const weekdays = lang === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  return <div className="kit-things tal-wall" role="group" aria-label={t.roster}>
    {rows.map(({ one, info, lacks }, index) => {
      const size = view === 'open' && focus !== one.id ? 'card' : view
      const craft = one.craft.join(', '), sure = info.clash.sure[0], pending = info.clash.held[0]
      const status = sure ? put(w.working, sure.title || sure.client) : pending ? put(w.by, pending.client || pending.title) : clash(info.clash) || (one.state === 'asked' ? w.asked : one.state === 'starting' ? w.starting : info.free ? t.free : stateWords(one.state, lang))
      const next = info.next ? put(w.next, dayWords(info.next, lang)) : ''
      const matter = matterOf(one, info.jobs, now, today)
      const warning = ['paper', 'signs', 'hold'].includes(matter.is) ? describe(matter) : undefined
      const photos = size === 'open' ? portfolio(one).other : []
      const week = weekOf(one, info.jobs, today, span)
      const strip = <div className="tal-week">{week.map(({ day, job, off, selected }) => {
        const title = dayWords(day, lang) + ' · ' + (job ? (job.state === 'hold' ? w.heldFor : w.booked) + ' · ' + (job.client || job.title) : off ? t.offDay : t.free)
        return <span key={day} title={title} data-busy={job?.state} data-off={off || undefined} data-chosen={selected || undefined}><span className="sr-only">{title} </span><span aria-hidden="true">{weekdays[weekdayOf(day) - 1]}{size === 'open' && <time dateTime={day}>{Number(day.slice(8))}</time>}</span></span>
      })}</div>
      return <Thing key={one.id} people name={one.stage} size={size} layout={view + focus} selected={chosen.includes(one.id)}
        onSize={nextSize => selecting ? pick(one.id) : resize(one.id, nextSize)} onVisit={() => selecting ? pick(one.id) : go('talent', one.id)}
        picture={<Portrait one={one} className={info.free ? 'tal-ready' : 'tal-away'} soon={index < 10} />}
        line={craft} compactLine={[craft, next || status].filter(Boolean).join(' · ')}
        state={<div className="tal-caption">{size !== 'row' && strip}
          {size !== 'card' || !info.free ? <span>{status}</span> : null}
          {lacks && <span>{lacks}</span>}
          {warning && (size === 'open' || info.free) ? <span data-tone={warning.tone}>{warning.words}</span> : null}
          {size === 'row' && next ? <span>{next}</span> : null}
        </div>}
        facts={<>
          {one.languages.length > 0 && <span>{one.languages.join(' · ')}</span>}
          {photos.length ? <div className="tal-portfolio">{photos.map(src => <Photo key={src} src={src} />)}</div> : null}
          {info.jobs.map(job => <span key={job.id}>{job.state === 'hold' ? w.heldFor : w.booked} {dates(job)} · {[job.client, job.title].filter(Boolean).join(', ')}</span>)}
          {one.works?.length ? <span>{w.work} · {one.works.reduce((a, b) => a.at >= b.at ? a : b).title}</span> : null}
        </>}
        menu={selecting ? <label className="tal-tick"><input type="checkbox" aria-label={put(t.pick, one.stage)} checked={chosen.includes(one.id)} onChange={() => pick(one.id)} /></label> : null}
        act={info.free && hold && !selecting ? { label: single && size !== 'open' ? w.holdToday : put(w.hold, dates(span)), run: () => hold(one.id) } : undefined}
      />
    })}
  </div>
}
