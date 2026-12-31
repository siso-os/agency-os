// uihub: siso:bos-plan-timeline
// origin: siso build. Calendar holds and civil days shared by any list of scheduled work.
import { useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { ArrowRight, CalendarPlus, CircleAlert, Link2, Lock, X } from 'lucide-react'
import { BottomSheet, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useSized } from '../hooks/page.ts'
import { DAY_MS, delayFor, shiftSpan, ticks, travel, wouldLoop, zoomScroll, type PlanMilestone, type PlanZoom, type DateAction, type PlanNode, type PlanSpan } from './plan-days.ts'
import { Diamond, Diamonds, Milestones, Undated } from './plan-tools.tsx'
import { grip, useArrival, usePlanWheel, type Held } from './use-plan-grip.ts'
import { useBosT } from './say.ts'
import './plan-timeline.css'

export interface PlanItem extends PlanNode {
  name: string
  span?: PlanSpan
  href?: string
  milestones?: readonly PlanMilestone[]
  face?: ReactNode
  tone?: CSSProperties
  progress?: number
  late?: boolean
  locked?: boolean
}
interface Actions {
  /** Include sources filtered out of the current view so their dates and chains still count. */
  items: PlanItem[]
  onMilestones?: (id: string, points: PlanMilestone[]) => void
  onDates?: (id: string, span: PlanSpan) => void
  onLink?: (id: string, source: string, remove: boolean) => void
  readOnly?: boolean
}
export interface PlanTimelineProps extends Actions, BosCommon {
  today: number
  groups?: { label?: ReactNode; ids: string[] }[]
  singleDate?: boolean
}
type Dated = PlanItem & { span: PlanSpan }
const dated = (item?: PlanItem): item is Dated => !!item?.span
const indexOf = (items: PlanItem[]) => new Map(items.map(item => [item.id, item]))
type Index = ReturnType<typeof indexOf>
const sources = (item: PlanItem, index: Index) => (item.waitsFor ?? []).flatMap(id => index.get(id) ?? [])

function useLinks({ items, onLink, readOnly }: Actions) {
  const t = useBosT(), index = indexOf(items), [error, say] = useState('')
  function connect(id: string, source: string, remove = false) {
    const item = index.get(id)
    if (!onLink || readOnly || !item || item.locked) return say(t('plan.locked'))
    if (!remove && wouldLoop(id, source, key => index.get(key))) return say(t('plan.loop'))
    if (!remove && item.waitsFor?.includes(source)) return say(t('plan.duplicate'))
    say('')
    onLink(id, source, remove)
  }
  return { index, connect, error, say }
}

function Conflict({ item, index, onDates }: { item: PlanItem; index: Index; onDates?: Actions['onDates'] }) {
  const t = useBosT(), span = item.span, delay = span && delayFor(span, sources(item, index))
  if (!delay || !span) return null
  return <div className="bos-timeline-conflict">
    <CircleAlert size={16} aria-hidden="true" />
    <span><strong>{item.name}</strong> · {t('plan.early', { name: delay.name })}</span>
    {!item.locked && onDates && <button type="button" onClick={() => onDates(item.id, shiftSpan(span, 'move', delay.days))}>
      {t('plan.fix', { count: delay.days })}<ArrowRight size={14} aria-hidden="true" />
    </button>}
  </div>
}

/** The same dependency editor, usable without a chart or a drag. */
export function PlanLinks(props: Actions & { id: string }) {
  const t = useBosT(), { index, connect, error } = useLinks(props), item = index.get(props.id)
  if (!item) return null
  const before = sources(item, index), edit = props.onLink && !props.readOnly && !item.locked
  if (!edit && !before.length && !item.milestones?.length) return null
  return <div className="bos-timeline-links">
    <div><Link2 size={16} aria-hidden="true" />{t('plan.wait')}
      {before.map(source => <span key={source.id}><a href={source.href}>{source.name}</a>
        {edit && <button type="button" aria-label={t('plan.remove') + ' · ' + source.name} onClick={() => connect(item.id, source.id, true)}><X size={15} /></button>}</span>)}
      {edit && <select aria-label={t('plan.wait')} value="" onChange={e => connect(item.id, e.target.value)}>
        <option disabled value="">{t('plan.add')}</option>
        {props.items.filter(one => one.id !== item.id && !item.waitsFor?.includes(one.id)).map(one => <option value={one.id} key={one.id}>{one.name}</option>)}
      </select>}
    </div>
    {error && <div role="alert">{error}</div>}
    <Conflict item={item} index={index} onDates={props.readOnly ? undefined : props.onDates} />
    {item.span && <Milestones item={item} before={before} onChange={item.locked || props.readOnly ? undefined : props.onMilestones} />}
  </div>
}

const ROW = 72, HEAD = 54
const scales: PlanZoom[] = ['weeks', 'months', 'quarters']
type Track = { item: Dated } | { label: ReactNode }
type Drag = { id: string; span: PlanSpan; x: number; y: number; line?: { x: number; y: number; target?: string } }
export function PlanTimeline(props: PlanTimelineProps) {
  const { status, why, onRetry } = props, t = useBosT()
  const shown = props.groups && new Set(props.groups.flatMap(group => group.ids))
  const hasItems = props.items.some(item => !shown || shown.has(item.id))
  const effective = (!status || status === 'ready') && !hasItems ? 'empty' : status
  return <BosFrame status={effective} why={why} onRetry={onRetry} label={t('plan.title')} height={260}>
    {() => <Chart {...props} />}
  </BosFrame>
}

function Chart(props: PlanTimelineProps) {
  const { items, groups, today, singleDate, readOnly } = props, t = useBosT(), help = useId()
  const { index, connect, error, say } = useLinks(props)
  const pane = useRef<HTMLDivElement>(null), [width, resize] = useState(900)
  const [drag, setDrag] = useState<Drag>(), [link, setLink] = useState<string>(), [said, announce] = useState('')
  const [details, show] = useState<string>(), detail = details ? index.get(details) : undefined
  const [zoom, setZoom] = useState<PlanZoom>('weeks'), [drawer, setDrawer] = useState(false)
  const [placing, place] = useState<{ name: string; day?: number; x: number; y: number }>()
  const tracks: Track[] = [], waiting = new Set<PlanItem>()
  for (const group of groups ?? [{ ids: items.map(item => item.id) }]) {
    const members = group.ids.map(id => index.get(id))
    members.forEach(item => { if (item && !item.span) waiting.add(item) })
    const rows = members.filter(dated)
    if (rows.length && group.label) tracks.push({ label: group.label })
    for (const item of rows) tracks.push({ item })
  }
  const visible = tracks.flatMap(track => 'item' in track ? [track.item] : [])
  const compact = width < 640, side = compact ? 116 : 232, unit = zoom === 'weeks' ? (compact ? 9 : 15) : zoom === 'months' ? (compact ? 4 : 6) : 2
  const points = visible.flatMap(item => item.milestones?.map(point => Date.parse(point.day) / DAY_MS).filter(Number.isFinite) ?? [])
  const margin = Math.ceil(width / 2)
  const earliest = Math.min(today, ...visible.map(item => item.span.from), ...points) - margin
  const first = earliest - ((earliest + 3) % 7 + 7) % 7
  const last = Math.max(today, ...visible.map(item => item.span.until), ...points) + margin
  const x = (day: number) => side + (day - first) * unit
  const [scroll, setScroll] = useState(0)
  const anchor = useRef<{ left: number; pointer: number } | null>(null)
  function changeZoom(next: PlanZoom | undefined, clientX?: number) {
    if (!next || zoom === next || !pane.current || drag || placing) return
    const area = pane.current.getBoundingClientRect()
    const pointer = clientX && clientX >= area.left + side ? clientX - area.left - side : (width - side) / 2
    // Capture scroll before a shorter sheet makes the browser clamp its old value.
    anchor.current = { left: pane.current.scrollLeft, pointer }
    setZoom(next)
  }
  usePlanWheel(pane, (step, point) => changeZoom(scales[scales.indexOf(zoom) + step], point))
  const placed = useRef<{ width: number; first: number; unit: number } | null>(null)
  useSized(pane, box => {
    const measured = box.clientWidth || 900
    if (measured !== width) { resize(measured); return }
    // A warning may change the chart's height. Keep the week the person scrolled to.
    const before = placed.current
    if (before?.width !== width) box.scrollLeft = x(today) - side - (width - side) * .37
    else if (before.unit !== unit) {
      box.scrollLeft = zoomScroll(anchor.current?.left ?? box.scrollLeft, anchor.current?.pointer ?? (width - side) / 2, before.unit, unit)
      anchor.current = null
    } else if (before.first !== first) box.scrollLeft += (before.first - first) * unit
    placed.current = { width, first, unit }
    setScroll(box.scrollLeft)
  }, width + '/' + first + '/' + unit)
  const locale = intlLocale(getLocale())
  const fmt = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' })
  const day = (n: number) => fmt.format(n * DAY_MS)
  const range = (span: PlanSpan) => span.from === span.until ? day(span.from) : day(span.from) + ' – ' + day(span.until)
  const short = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'numeric' })
  const label = (span: PlanSpan) => !compact || span.from === span.until ? range(span)
    : short.format(span.from * DAY_MS) + '–' + short.format(span.until * DAY_MS)
  const month = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', year: 'numeric' })
  const tick = (n: number) => {
    const date = new Date(n * DAY_MS)
    if (zoom === 'quarters') return t('plan.quarter', { n: 1 + date.getUTCMonth() / 3 }) + ' ' + date.getUTCFullYear()
    return zoom === 'months' ? month.format(date) : day(n)
  }
  const marks = ticks(zoom, first + Math.floor(scroll / unit), first + Math.ceil((scroll + width - side) / unit))
  const todayX = x(today) + unit / 2, away = todayX - scroll < side || todayX - scroll > width
  const goTo = (n: number) => { if (pane.current) pane.current.scrollLeft = x(n) - side - (width - side) * .37 }
  const start = (item: Dated) => drag?.id === item.id ? drag.span : item.span
  const center = (i: number) => HEAD + (i + .5) * ROW
  const positions = new Map<string, number>()
  tracks.forEach((row, i) => { if ('item' in row) positions.set(row.item.id, center(i)) })
  const onDates = readOnly ? undefined : props.onDates
  const linkable = !readOnly && !!props.onLink
  const choose = (id: string) => {
    if (link) connect(id, link)
    else say('')
    setLink(link ? undefined : id)
  }
  function begin(event: PointerEvent<HTMLElement>, item: Dated, action: DateAction | 'line') {
    if (link) return
    const chart = pane.current!, rect = chart.getBoundingClientRect()
    const update = (at: Held): Drag => {
      const span = action === 'line' ? item.span : shiftSpan(item.span, action, Math.round(at.dx / unit))
      const target = action === 'line' ? document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('[data-plan-row]') : null
      const line = action === 'line' ? { x: at.x - rect.left + chart.scrollLeft, y: at.y - rect.top + chart.scrollTop,
        target: target && chart.contains(target) ? target.dataset.planRow : undefined } : undefined
      return { id: item.id, span, x: at.x, y: at.y, line }
    }
    const origin = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 }
    grip(event, {
      onHold: () => { say(''); setDrag(update(origin)) },
      onMove: at => setDrag(update(at)), onStop: () => setDrag(undefined),
      onDrop: at => {
        const { span, line } = update(at)
        setDrag(undefined)
        if (line) { if (line.target) connect(line.target, item.id); return }
        if (item.span.from !== span.from || item.span.until !== span.until) onDates?.(item.id, span)
      },
    })
  }
  const arrive = useArrival(pane, x, side, HEAD)
  function schedule(id: string, n: number) {
    if (!onDates || index.get(id)?.locked) return
    arrive(id, n)
    onDates(id, { from: n, until: n })
    setDrawer(false)
  }
  function bring(event: PointerEvent<HTMLElement>, id: string) {
    const chart = pane.current!, name = index.get(id)!.name
    const over = ({ x, y }: Held) => {
      const rect = chart.getBoundingClientRect()
      return x >= rect.left + side && x < rect.right && y >= rect.top && y < rect.bottom
        ? first + Math.floor((chart.scrollLeft + x - rect.left - side) / unit) : undefined
    }
    grip(event, {
      onMove: at => place({ name, day: over(at), x: at.x, y: at.y }),
      onDrop: at => { place(undefined); const n = over(at); if (n !== undefined) schedule(id, n) },
      onStop: () => place(undefined),
    })
  }
  const style = { '--side': side + 'px', '--week': unit * 7 + 'px', '--row': ROW + 'px', '--head': HEAD + 'px' } as CSSProperties
  return <div className={['bos-timeline-chart', props.className].filter(Boolean).join(' ')} style={style} data-small={compact || undefined} data-joining={!!link || undefined}
    onKeyDown={event => { if (event.key === 'Escape' && (link || error || drawer)) { event.stopPropagation(); setDrawer(false); setLink(undefined); say('') } }}>
    <span className="sr-only" id={help}>{t('plan.help')}</span>
    <span className="sr-only" role="status">{said}</span>
    <div className="bos-timeline-toolbar">
      {waiting.size > 0 && <button type="button" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
        <CalendarPlus size={15} aria-hidden="true" />{t('plan.undated')}<b>{waiting.size}</b></button>}
      {away && <button type="button" onClick={() => goTo(today)}>{t('plan.today')}</button>}
      <div role="group" aria-label={t('plan.title')}>
        {scales.map(scale => <button key={scale} type="button" data-zoom={scale} aria-pressed={scale === zoom}
          onClick={event => changeZoom(scale, event.detail ? event.clientX : undefined)}>{t(`plan.${scale}`)}</button>)}
      </div>
    </div>
    {drawer && waiting.size > 0 && <Undated items={[...waiting]} today={today} close={() => setDrawer(false)} plan={onDates && schedule} drag={bring} dragging={!!placing} />}
    <div className="bos-timeline-notes" aria-live="polite">
      {error && <div role="alert">{error}<button type="button" aria-label={t('plan.cancel')} onClick={() => say('')}><X size={15} /></button></div>}
      {link && <div>{t('plan.pick', { name: index.get(link)?.name ?? '' })}<button type="button" onClick={() => setLink(undefined)}>{t('plan.cancel')}</button></div>}
      {Array.from(positions.keys()).map(id => <Conflict key={id} item={index.get(id)!} index={index} onDates={onDates} />)}
    </div>
    <div ref={pane} className="bos-timeline-scroll" data-scroll="" onScroll={e => setScroll(e.currentTarget.scrollLeft)}>
      <div className="bos-timeline-sheet" style={{ width: Math.max(width, x(last + 1)) }}>
        <div className="bos-timeline-head">
          <strong>{t('plan.work')}<small>{positions.size}</small></strong>
          {marks.filter(n => x(n) >= side + scroll - 1 && x(n) + (compact ? 59 : 74) <= width + scroll).map(n => <span key={n} style={{ left: x(n) }}>{tick(n)}</span>)}
        </div>
        {marks.map(n => <i key={n} className="bos-timeline-tick" style={{ left: x(n) }} />)}
        {placing?.day !== undefined && <i className="bos-timeline-drop" style={{ left: x(placing.day), width: Math.max(unit, 3) }} />}
        <i className="bos-timeline-now" style={{ left: x(today) + unit / 2 }} />
        <svg className="bos-timeline-lines" width="100%" height={HEAD + tracks.length * ROW} aria-hidden="true">
          {tracks.map((track, i) => 'item' in track && sources(track.item, index).map(source => {
            const y = positions.get(source.id)
            if (!dated(source) || !y) return null
            const a = x(start(source).until + 1), b = x(start(track.item).from), z = center(i), mid = z - Math.sign(z - y) * ROW / 2
            return <path key={i + source.id} d={`M${a} ${y}h18V${mid}H${b - 12}V${z}H${b - 2}m-5 -4l5 4 -5 4`} />
          }))}
          {drag?.line && <path data-drawing="" d={`M${x(drag.span.until + 1)} ${positions.get(drag.id)} L${drag.line.x} ${drag.line.y}`} />}
        </svg>
        {tracks.map((track, i) => {
          if ('label' in track) return <div className="bos-timeline-group" key={i}><strong>{track.label}</strong></div>
          const { item } = track, span = start(item), name = item.name, editing = !item.locked && !!onDates
          const active = drag?.id === item.id, long = (span.until - span.from + 1) * unit
          const control = (action: DateAction) => ({
            'aria-label': [t(`plan.${action}`), name, range(span)].join(' · '), 'aria-describedby': help,
            'data-grip': action,
            onPointerDown: (e: PointerEvent<HTMLElement>) => begin(e, item, action),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              const next = shiftSpan(span, action, e.key === 'ArrowRight' ? 1 : -1)
              announce(name + ' · ' + range(next))
              if (next.from !== span.from || next.until !== span.until) onDates?.(item.id, next)
            },
          })
          const body = <span>{item.progress !== undefined ? item.progress + '%' : name}</span>
          const previous = sources(item, index).map(one => one.name).join(', ')
          return <div key={i + ':' + item.id} className="bos-timeline-row" data-plan-row={item.id} data-target={drag?.line?.target === item.id || undefined}>
            <div className="bos-timeline-name">
              {!compact && <span className="bos-timeline-face">{item.face}</span>}
              <div className="bos-timeline-title">
                <a href={item.href} title={name}><b>{name}</b></a>
                <small title={range(span)}>{label(span)}
                  {previous && <button type="button" className="bos-timeline-before" aria-label={t('plan.wait') + ' ' + previous}
                    onClick={() => show(item.id)}><Link2 size={14} aria-hidden="true" />
                    <span role="tooltip">{t('plan.wait')} {previous}</span></button>}
                </small>
              </div>
              {editing && props.onMilestones && <button type="button" className="bos-timeline-add-mark" title={t('plan.milestones')} aria-label={t('plan.milestones') + ' · ' + name}
                onClick={() => show(item.id)}><Diamond size={15} /></button>}
              {item.late && <CircleAlert size={15} aria-label={t('plan.late')} />}
              {item.locked && <Lock size={13} aria-label={t('plan.locked')} />}
            </div>
            <Diamonds item={item} before={sources(item, index)} unit={unit} x={x} shift={travel(item.span, span)} open={() => show(item.id)} />
            <div className="bos-timeline-bar" style={{ ...item.tone, left: x(span.from), width: long }} data-short={long < 78 || undefined} data-tiny={long < 24 || undefined}
              data-active={active || undefined} title={name + ' · ' + range(span)}>
              <i style={{ width: Math.max(0, Math.min(100, item.progress ?? 0)) + '%' }} />
              {editing && !singleDate && <button type="button" {...control('start')} />}
              {editing ? <button type="button" {...control('move')} onClick={() => { if (link) choose(item.id); else if (compact || !item.href) show(item.id); else if (item.href) location.href = item.href }}>{body}</button>
                : <a href={item.href} draggable={false}>{body}</a>}
              {editing && !singleDate && <button type="button" {...control('end')} />}
              {linkable && !item.locked && <button type="button" data-grip="line" title={t('plan.link')} aria-label={t('plan.link') + ' · ' + name}
                aria-pressed={link === item.id} onPointerDown={e => begin(e, item, 'line')} onClick={() => choose(item.id)}><Link2 size={14} aria-hidden="true" /></button>}
            </div>
          </div>
        })}
      </div>
    </div>
    {detail && <BottomSheet open onOpenChange={open => { if (!open) show(undefined) }} title={detail.name}
      description={detail.span && range(detail.span)} detents={[.45, .9]}>
      <PlanLinks {...props} id={detail.id} />
      <div className="bos-timeline-actions">
        {linkable && !detail.locked && <button type="button" onClick={() => { show(undefined); choose(detail.id) }}><Link2 size={16} />{t('plan.choose')}</button>}
        {detail.href && <a href={detail.href} onClick={() => show(undefined)}>{t('plan.open')}<ArrowRight size={16} /></a>}
      </div>
    </BottomSheet>}
    {placing && <output className="bos-timeline-tip" style={{ left: Math.min(innerWidth - 104, Math.max(104, placing.x)), top: Math.max(8, placing.y - 70) }}>
      {placing.name}{placing.day !== undefined && ' · ' + day(placing.day)}
    </output>}
    {drag && <output className="bos-timeline-tip" style={{ left: Math.min(innerWidth - 104, Math.max(104, drag.x)), top: drag.y < 85 ? drag.y + 44 : drag.y - 72 }}>
      {drag.line ? t('plan.wait') + ' · ' + index.get(drag.id)?.name : range(drag.span)}
    </output>}
  </div>
}
