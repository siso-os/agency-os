// origin: siso build. The road: what everybody gets for the time they are here, drawn as a way with everyone on it where they are
// today. Whoever looks sees their own part of it walked. An owner presses a step and says what it gives; who comes to one next stands below.
import { useState, type CSSProperties } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { shortDay } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { newId, type Rung } from '../base/model.ts'
import { Ground } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { Who } from '../agents/face.tsx'
import { count, to, words } from '../base/words.ts'
import { useSize } from '../people/use-map.ts'
import { isAbove, isOwner } from '../base/line.ts'
import { ideasFor } from './ideas.ts'
import { comingOn, longOf, roadOf, stepName, todayOf, walkersOf, type Coming } from './road.ts'
import { Tree } from './tree.tsx'
import { together, wayFor } from './way.ts'

const useT = words(
  { line: 'Every day here counts. This is what it gives.', you: 'You', days: 'day here|days here', none: 'What do they get?', gives: 'What everybody gets here', ideas: 'Others give', after: 'After', of: 'How long', weeks: 'weeks', months: 'months', years: 'years', done: 'Done', add: 'Add a step', away: 'Take this step away', soon: 'Next on the road', nobody: 'Nobody reaches a step in the next two months.', today: 'today', in: 'in', ago: 'ago', day: 'day|days', arranged: 'Arranged', begin: 'Give people a first day on their page, and they stand on the road.', here: 'here', still: 'Not promised yet' },
  { line: 'Mỗi ngày ở đây đều được tính. Đây là những gì bạn nhận.', you: 'Bạn', days: 'ngày ở đây', none: 'Mọi người nhận được gì?', gives: 'Ai đến đây cũng nhận', ideas: 'Nơi khác tặng', after: 'Sau', of: 'Bao lâu', weeks: 'tuần', months: 'tháng', years: 'năm', done: 'Xong', add: 'Thêm một mốc', away: 'Bỏ mốc này', soon: 'Sắp tới', nobody: 'Hai tháng tới chưa ai tới mốc nào.', today: 'hôm nay', in: 'còn', ago: 'trước', day: 'ngày', arranged: 'Đã chuẩn bị', begin: 'Ghi ngày vào làm ở trang của từng người, họ sẽ đứng trên con đường này.', here: 'ở đây', still: 'Chưa hứa gì' },
)
export function Road() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), owner = isOwner(me), [ref, size] = useSize(), [open, setOpen] = useState<string>(); useAll('person')
  const road = roadOf(box), walkers = walkersOf(box), mine = walkers.find((one) => one.person.id === me.id), way = wayFor(road.length, size?.w ?? 0), today = todayOf(box)
  const placed = walkers.map((one) => { const done = one.ladder.steps.filter((step) => step.state === 'reached').length; return { ...one, part: way.along(done, one.ladder.next ? one.ladder.share : Math.min(1, (one.ladder.days - longOf(road.at(-1) ?? {})) / 730)) } })
  const groups = together(placed, way.long), own = placed.find((one) => one.person.id === me.id), save = (next: Rung[]) => { box.patch('house', 'house', { road: next }) }
  return <div className="ws-road">
    <Ground cover="drawn:contour" className="ws-road-ground" />
    <div className="ws-road-in" ref={ref} style={{ blockSize: size ? way.high : 720 }} data-down={way.down || undefined}>{size ? <>
      <svg aria-hidden="true" width={size.w} height={way.high}><path d={way.d} className="ws-road-bed" /><path d={way.d} className="ws-road-line" />{own ? <path d={way.d} className="ws-road-mine" pathLength={1} style={{ '--to': own.part } as CSSProperties} /> : null}</svg>
      <ol>{road.map((one, n) => { const spot = way.steps[n]!, reached = !!mine?.ladder.steps.find((step) => step.id === one.id && step.state === 'reached'), next = mine?.ladder.next?.id === one.id, name = stepName(one, house.lang), inside = <>
        <Tree step={one} ahead={!!mine && !reached} share={next ? mine!.ladder.share : undefined} size={way.down ? 92 : 124} /><span><b>{name}</b>{one.gives ? <span>{one.gives}</span> : <em>{owner ? t.none : t.still}</em>}{next ? <small>{t.in} {count(mine!.ladder.next!.daysLeft, t.day)}</small> : null}</span></>
        return <li key={one.id} style={{ insetInlineStart: spot.x, insetBlockStart: spot.y, '--n': n } as CSSProperties} data-reached={reached || undefined}>{owner ? <Pop label={name} className="ws-road-pop" align="center" open={open === one.id} onOpen={(on) => setOpen(on ? one.id : undefined)} trigger={<button type="button">{inside}</button>}>{(close) => <EditStep one={one} close={close} onSave={(next) => save(road.map((each) => (each.id === one.id ? next : each)))} onDrop={() => { close(); save(road.filter((each) => each.id !== one.id)) }} />}</Pop> : <div>{inside}</div>}</li> })}</ol>
      <ul>{groups.map(({ part, those }) => <li key={those[0]!.person.id} data-me={those.some((one) => one.person.id === me.id) || undefined} style={{ offsetPath: `path('${way.d}')`, '--to': `${(part * 100).toFixed(2)}%`, '--far': part } as CSSProperties}>
        <Pop label={those.map((one) => one.person.name).join(', ')} className="ws-road-who" align="center" trigger={<button type="button">{those.slice(0, 3).map((one) => <Who key={one.person.id} person={one.person} size={own?.person.id === one.person.id ? 58 : 46} />)}{those.length > 3 ? <i>+{those.length - 3}</i> : null}{those.some((one) => one.person.id === me.id) ? <span>{t.you}</span> : null}</button>}>
          <ul>{those.map((one) => <li key={one.person.id}><a href={to('people', one.person.id)}><Who person={one.person} size={34} /><span><b>{one.person.name}</b><small>{count(one.ladder.days, t.days)}{one.ladder.next ? ` · ${one.ladder.next.name}: ${shortDay(one.ladder.next.on, today)}` : ''}</small></span></a></li>)}</ul></Pop></li>)}</ul>
    </> : null}</div>
    {owner ? <div className="ws-road-more"><button type="button" className="ws-quiet" onClick={() => { const last = road.at(-1), one: Rung = { id: newId(), months: Math.max(12, (last?.months ?? 0) + 12) }; save([...road, one]); setOpen(one.id) }}><Plus aria-hidden="true" />{t.add}</button></div> : null}
    <Soon />
  </div>
}
function EditStep({ one, close, onSave, onDrop }: { one: Rung; close: () => void; onSave: (next: Rung) => void; onDrop: () => void }) {
  const t = useT(), { lang } = useHouse(), [gives, setGives] = useState(one.gives ?? ''), start = one.months ? (one.months % 12 ? { n: one.months, by: 'months' as const } : { n: one.months / 12, by: 'years' as const }) : { n: Math.max(1, Math.round((one.days ?? 7) / 7)), by: 'weeks' as const }, [long, setLong] = useState<{ n: number; by: 'weeks' | 'months' | 'years' }>(start)
  const keep = (words = gives) => { const n = Math.max(1, Math.min(600, Math.round(long.n) || 1)); onSave({ id: one.id, gives: words.trim() || undefined, ...(long.by === 'weeks' ? { days: n * 7 } : { months: long.by === 'years' ? n * 12 : n }) }); close() }
  return <form className="ws-road-edit" onSubmit={(event) => { event.preventDefault(); keep() }}>
    <label><span>{t.after}</span><span className="ws-road-long"><input type="number" inputMode="numeric" min={1} max={600} className="ws-box" value={long.n || ''} aria-label={t.of} onChange={(event) => setLong({ ...long, n: Number(event.target.value) })} /><span className="ws-two" role="group" aria-label={t.of}>{(['weeks', 'months', 'years'] as const).map((by) => <button key={by} type="button" aria-pressed={long.by === by} onClick={() => setLong({ ...long, by })}>{t[by]}</button>)}</span></span></label>
    <label><span>{t.gives}</span><input autoFocus className="ws-box" value={gives} maxLength={80} placeholder={t.none} onChange={(event) => setGives(event.target.value)} /></label>
    <div className="ws-road-ideas"><span>{t.ideas}</span>{ideasFor(one, lang).map((idea) => <button key={idea} type="button" className="ws-chip" aria-pressed={gives === idea} onClick={() => setGives(idea)}>{idea}</button>)}</div>
    <footer><Button size="sm" type="submit">{t.done}</Button><button type="button" className="ws-quiet" onClick={onDrop}><Trash2 aria-hidden="true" />{t.away}</button></footer>
  </form>
}
const far = (one: Coming, t: ReturnType<typeof useT>) => (one.in === 0 ? t.today : one.in > 0 ? `${t.in} ${count(one.in, t.day)}` : `${count(-one.in, t.day)} ${t.ago}`)
/** Who comes to a step in the next two months, and whether what they get has been arranged. */
function Soon() {
  const box = useBox(), t = useT(), me = useMe(), soon = comingOn(box, 7, 60), walk = walkersOf(box).length
  return <section className="ws-soon"><h2>{t.soon}</h2>{soon.length ? <ol>{soon.map((one) => { const may = isOwner(me) || isAbove(box, me.id, one.person.id); return <li key={`${one.person.id} ${one.step.id}`} data-on={one.in === 0 || undefined}>
    <Who person={one.person} size={44} /><span><b>{one.person.name}</b><small>{one.step.name} {t.here}</small></span><Tree step={one.step.after} size={44} /><p>{one.step.gives || t.still}</p><time>{far(one, t)}</time>
    {may && one.step.gives && one.person.id !== me.id ? <button type="button" className="ws-quiet" aria-pressed={!!one.done} onClick={() => { const gifts = { ...one.person.gifts }; if (one.done) delete gifts[one.step.id]; else gifts[one.step.id] = Date.now(); box.patch('person', one.person.id, { gifts }) }}><i className="ws-tick" aria-hidden="true"><Check /></i>{t.arranged}</button> : null}</li> })}</ol> : <p>{walk ? t.nobody : t.begin}</p>}</section>
}
