// origin: siso build. An answer drawn. Bars, lines, rows, tables and crosswise pivots are drawn here; the rest are the kit's own plots.
// Whatever it is, pressing a part or cell of it opens the exact records behind that part.
import { useId, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { formatNumber, getLocale } from '@siso-blocks/bos/ui'
import { Field, HundredPlot, RidgePlot, SlopePlot, SpreadPlot, StreamPlot, YearPlot, type FieldProps } from '@siso-blocks/bos'
import { Faces } from '../base/parts.tsx'
import { hrefOf } from '../base/links.ts'
import { useBox, useHouse } from '../base/box.ts'
import type { Drawn } from '../base/model.ts'
import { dayAfter, zoneOf } from '../calendar/times.ts'
import { dayOf, fully, gap, inStretch, sayDay, shortly } from './days.ts'
import { averages, begun, type Answer, type Dot, type Fact, type Line } from './facts.ts'

type Mark = ReturnType<FieldProps['children']>['marks'][number]
const vi = () => getLocale() === 'vi', others = 'var(--sys-line-strong)'
export const colourOf = (n: number, key = '') => (key === '…' ? others : `var(--sys-series-${(n % 5) + 1})`)
export const partOf = (line: string, dot: string) => (line ? `${line}~${dot}` : dot)
interface Common { answer: Answer; height: number; width: number; label: string; /** Little room: no scale at the side. */ small?: boolean; onOpen?: (key: string) => void; before?: (number | null)[]; aim?: number }

const Tip = ({ title, rows }: { title: string; rows: [label: string, value: string, colour?: string][] }) => <><b>{title}</b>{rows.map(([label, value, colour]) => <span key={label}>{colour ? <u style={{ background: colour }} /> : null}{label}<i>{value}</i></span>)}</>
const round = (x: number, w: number, y: number, h: number, r: number, up: boolean) => { const k = Math.min(r, w / 2, h); return up ? `M${x} ${y + h}V${y + k}q0 ${-k} ${k} ${-k}h${w - 2 * k}q${k} 0 ${k} ${k}V${y + h}Z` : `M${x} ${y}v${h - k}q0 ${k} ${k} ${k}h${w - 2 * k}q${k} 0 ${k} ${-k}V${y}Z` }
const nowKey = (answer: Answer, today: string) => (answer.step ? inStretch(today, answer.step) : '')
const useToday = () => dayOf(Date.now(), zoneOf(useBox()))
const seriesOf = (answer: Answer): Line[] => (answer.lines.length ? answer.lines : [{ key: '', label: '', dots: answer.dots }])
const named = (answer: Answer, dot: Dot) => (answer.step ? fully(dot.key, answer.step) : dot.label)
const span = (values: (number | null | undefined)[]): [number, number] => { const some = values.filter((one): one is number => one !== null && one !== undefined), high = Math.max(0, ...some), low = Math.min(0, ...some); return high === low ? [0, 1] : [low, high] }

function Bars({ answer, height, width, label, small, onOpen, before, aim, stack }: Common & { stack?: boolean }) {
  const today = useToday(), now = nowKey(answer, today), hatch = useId(), lines = seriesOf(answer), { dots, unit } = answer, sums = (sign: 1 | -1) => dots.map((_, n) => lines.reduce((sum, one) => { const v = one.dots[n]!.value ?? 0; return v * sign > 0 ? sum + v : sum }, 0)), range = span([...(stack ? [...sums(1), ...sums(-1)] : lines.flatMap((one) => one.dots.map((dot) => dot.value))), ...(before ?? []), aim])
  return <Field label={label} height={height} y={range} bare={small} names={dots.map((one) => (answer.step ? shortly(one.key) : one.label))} format={unit.say} short={unit.short} onOpen={onOpen && ((id) => onOpen(id))}>{({ x, y, slot, on }) => {
    const wide = Math.min(stack || lines.length === 1 ? 56 : 72, slot * (dots.length > 20 ? .78 : .66)), each = stack ? wide : (wide - (lines.length - 1) * 2) / lines.length, nought = y(0)
    const marks: Mark[] = dots.map((dot, n) => { const all = lines.map((one, i): [string, string, string] => [one.label || dotWord(answer), one.dots[n]!.value === null ? '–' : unit.say(one.dots[n]!.value!), colourOf(i, one.key)]).filter((_, i) => lines.length === 1 || lines[i]!.dots[n]!.value), title = named(answer, dot); return { id: dot.key, x: x(n), y: Math.min(...(stack ? [sums(1)[n]!] : lines.map((one) => one.dots[n]!.value ?? 0)).map(y), nought), said: `${title}: ${all.map((one) => (lines.length > 1 ? `${one[0]} ${one[1]}` : one[1])).join(', ')}`, tip: <Tip title={title} rows={[...(lines.length > 1 && stack && !answer.overlap ? [[vi() ? 'Tất cả' : 'All', unit.say(dot.value ?? 0)] as [string, string]] : []), ...(lines.length > 1 ? all : all.map(([a, b]): [string, string] => [a, b]))]} /> } })
    const topAt = dots.reduce((best, one, n) => ((one.value ?? 0) > (dots[best]?.value ?? 0) ? n : best), 0), nowAt = dots.findIndex((one) => one.key === now)
    return { marks, drawing: <g className="ws-num-bars" data-on={on === null ? undefined : ''}>
      <defs><pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.5" height="6" fill="var(--sys-surface)" opacity=".55" /></pattern></defs>
      {dots.map((dot, n) => { let up = 0, under = 0; const real = lines.flatMap((line, i) => (line.dots[n]!.value ? [i] : [])); return <g key={dot.key} data-on={on === n || undefined} style={{ '--i': n } as CSSProperties}>
        {real.length ? real.map((i) => { const line = lines[i]!, v = line.dots[n]!.value!, from = stack ? (v > 0 ? up : under) : 0; if (stack) { if (v > 0) up += v; else under += v } const a = y(from), b = y(from + v), left = x(n) - wide / 2 + (stack ? 0 : i * (each + 2)), h = Math.max(2, Math.abs(a - b) - (stack && from ? 1.5 : 0)), top = Math.min(a, b) - (stack && from ? 0 : Math.max(0, 2 - Math.abs(a - b))), last = !stack || i === real.at(-1), path = round(left, each, top, h, last ? 6 : 1.5, v > 0); return <g key={line.key}><path d={path} fill={colourOf(i, line.key)} />{dot.key === now && !answer.stands ? <path d={path} fill={`url(#${hatch})`} /> : null}</g> }) : <rect x={x(n) - wide / 2} y={nought - 2} width={wide} height={2} rx={1} fill="var(--sys-line-strong)" />}
        {before?.[n] !== null && before?.[n] !== undefined ? <line x1={x(n) - wide / 2 - 3} x2={x(n) + wide / 2 + 3} y1={y(before[n]!)} y2={y(before[n]!)} className="ws-num-ghost" /> : null}
      </g> })}
      {lines.length === 1 && on === null ? [...new Set([topAt, nowAt])].map((n) => { const dot = dots[n]; return dot?.value && dot.value > 0 && y(dot.value) > 20 && width > 160 && height > 120 && (n === topAt || Math.abs(n - topAt) * slot > 64) ? <text key={n} x={Math.max(20, Math.min(width - 22, x(n)))} y={y(dot.value) - 7} textAnchor="middle" className="ws-num-said">{unit.short(dot.value)}</text> : null }) : null}
      {aim === undefined ? null : <line x1={0} x2={width} y1={y(aim)} y2={y(aim)} className="ws-num-aim" />}
    </g> }
  }}</Field>
}
/** What one of them is called where there is only one. */
const dotWord = (answer: Answer) => (averages(answer.ask) ? (vi() ? 'Trung bình' : 'Average') : answer.stands ? (vi() ? 'Cuối ngày' : 'At the end') : (vi() ? 'Tổng' : 'Total'))

/** Smooth, but never above or below what was measured: the slope at a peak is flat. */
function curve(points: [number, number][]): string {
  if (points.length < 2) return ''
  const d = points.slice(1).map(([x, y], n) => (y - points[n]![1]) / (x - points[n]![0] || 1)), m = points.map((_, n) => { const a = d[n - 1], b = d[n]; return a === undefined ? b! : b === undefined ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b) })
  return `M${points[0]!.join(' ')}${points.slice(1).map(([x, y], n) => { const [px, py] = points[n]!, k = (x - px) / 3; return `C${px + k} ${py + m[n]! * k} ${x - k} ${y - m[n + 1]! * k} ${x} ${y}` }).join('')}`
}
const runs = <T,>(list: (T | null)[]) => { const out: T[][] = []; let open: T[] | null = null; for (const one of list) { if (one === null) open = null; else if (open) open.push(one); else out.push(open = [one]) } return out }
function Lines({ answer, height, width, label, small, onOpen, before, aim }: Common) {
  const today = useToday(), now = nowKey(answer, today), lines = seriesOf(answer), { dots, unit } = answer, one = lines.length === 1, range = span([...lines.flatMap((line) => line.dots.map((dot) => dot.value)), ...(before ?? []), aim]), ends = dots.findIndex((dot) => dot.key === now)
  return <Field label={label} height={height} y={range} bare={small} names={dots.map((dot) => shortly(dot.key))} format={unit.say} short={unit.short} onOpen={onOpen}>{({ x, y, on, bottom, left, right }) => {
    const drawn = lines.map((line) => line.dots.map((dot, n): [number, number] | null => (dot.value === null || (ends >= 0 && n > ends && !dot.value) ? null : [x(n), y(dot.value)])))
    const marks: Mark[] = dots.map((dot, n) => { const title = named(answer, dot), rows = lines.map((line, i): [string, string, string?] => [line.label || dotWord(answer), line.dots[n]!.value === null ? '–' : unit.say(line.dots[n]!.value!), one ? undefined : colourOf(i, line.key)]); if (before) rows.push([vi() ? 'Kỳ trước' : 'The time before', before[n] === null || before[n] === undefined ? '–' : unit.say(before[n]!)]); return { id: dot.key, x: x(n), y: Math.min(...drawn.map((line) => line[n]?.[1] ?? bottom)), said: `${title}: ${rows.map((row) => (one && rows.length === 1 ? row[1] : `${row[0]} ${row[1]}`)).join(', ')}`, tip: <Tip title={title} rows={rows} /> } })
    const old = before ? runs(before.map((value, n): [number, number] | null => (value === null ? null : [x(n), y(value)]))) : [], tails = drawn.map((line) => line.findLast((dot) => dot)), marksEnd = !one && !small
    return { marks, drawing: <g className="ws-num-lines">
      {old.map((run, n) => <path key={n} d={curve(run)} className="ws-num-ghost" />)}
      {aim === undefined ? null : <line x1={left} x2={right} y1={y(aim)} y2={y(aim)} className="ws-num-aim" />}
      {drawn.map((line, i) => <g key={lines[i]!.key} style={{ color: colourOf(i, lines[i]!.key), '--i': i } as CSSProperties}>{runs(line).map((run, n) => <g key={n}>{one && run.length > 1 ? <path d={`${curve(run)}L${run.at(-1)![0]} ${y(0)}L${run[0]![0]} ${y(0)}Z`} className="ws-num-under" /> : null}{run.length > 1 ? <path d={curve(run)} pathLength={1} className="ws-num-line" /> : <circle cx={run[0]![0]} cy={run[0]![1]} r={4} fill="currentColor" />}</g>)}{tails[i] ? <circle cx={tails[i]![0]} cy={tails[i]![1]} r={4.5} className="ws-num-end" /> : null}{on !== null && line[on] ? <circle cx={line[on]![0]} cy={line[on]![1]} r={5} className="ws-num-end" data-on="" /> : null}</g>)}
      {on === null || !marks[on] ? null : <line x1={marks[on]!.x} x2={marks[on]!.x} y1={8} y2={bottom} className="ws-num-cross" />}
      {marksEnd ? null : one && on === null && tails[0] && width > 160 && dots[ends]?.value !== null && dots[ends] ? <text x={Math.min(width - 4, tails[0][0] + 6)} y={Math.max(12, tails[0][1] - 12)} textAnchor="end" className="ws-num-said">{unit.short(dots[ends].value!)}</text> : null}
    </g> }
  }}</Field>
}

/** One part of a drawing: a button where pressing it opens something. A small picture that stands on a button itself has none in it. */
function Part({ onOpen, at, onPointerEnter, onFocus, onBlur, 'aria-label': label, ...rest }: Omit<ComponentProps<'button'>, 'onClick' | 'ref'> & { onOpen?: (key: string) => void; at: string }) {
  return onOpen ? <button type="button" onPointerEnter={onPointerEnter} onFocus={onFocus} onBlur={onBlur} aria-label={label} onClick={() => { onOpen(at) }} {...rest} /> : <div className={rest.className} title={rest.title}>{rest.children}</div>
}
/** Names with a bar each. HTML, not a drawing: every row is a button with its own words. */
function Lying({ answer, height, onOpen, small }: Common) {
  const { dots, unit } = answer, most = Math.max(...dots.map((one) => Math.abs(one.value ?? 0)), 0), fitsIn = small ? Math.max(1, Math.floor((height + 6) / 40)) : dots.length, cut = dots.length > fitsIn ? Math.max(1, fitsIn - 1) : dots.length, more = dots.length - cut
  return <ul className="ws-num-lying">{dots.slice(0, cut).map((one, n) => <li key={one.key} style={{ '--i': n, '--c': 'var(--sys-series-1)', '--s': most ? Math.abs(one.value ?? 0) / most : 0 } as CSSProperties}><Part onOpen={onOpen} at={one.key}><span>{one.person ? <Faces ids={[one.person]} size={20} /> : null}<em>{one.label}</em></span><b>{one.value === null ? '–' : unit.is === 'money' ? unit.whole(one.value) : unit.say(one.value)}</b><i aria-hidden="true" data-under={(one.value ?? 0) < 0 || undefined} /></Part></li>)}{more > 0 ? <li><Part className="ws-num-more" onOpen={onOpen} at="">{vi() ? `${more} mục nữa` : `${more} more`}</Part></li> : null}</ul>
}
export function FactRows({ facts, answer, most = 8, links }: { facts: Fact[]; answer: Answer; most?: number; links?: boolean }) {
  const box = useBox(), sorted = [...facts].sort((a, z) => Math.abs(z.n) - Math.abs(a.n) || (z.day ?? '').localeCompare(a.day ?? '')), { unit } = answer, only = unit.is === 'plain' && unit.scale === 1
  const inside = (one: Fact): ReactNode => <><span>{one.name || (vi() ? 'Chưa có tên' : 'No name')}</span><small>{one.day ? sayDay(one.day) : ''}</small>{links ? <Faces ids={one.who} size={22} most={3} /> : null}{only ? null : <b>{unit.say(one.n / unit.scale)}</b>}</>
  return <ul className="ws-num-facts" data-links={links || undefined}>{sorted.slice(0, most).map((one, n) => <li key={`${one.on.of}${one.on.id}${one.day}${n}`}>{links && one.on.id ? <a href={hrefOf(box, one.on)}>{inside(one)}</a> : <p>{inside(one)}</p>}</li>)}</ul>
}
interface Slice { id: string; label: string; value: number; colour: string; person?: string }
const percent = (part: number, all: number) => `${formatNumber(Math.round((part / (all || 1)) * 100))}%`
/** A ring and the names of its parts, each of them pressed the same. */
function Ring({ parts, answer, width, height, small, onOpen, label }: Common & { parts: Slice[] }) {
  const [on, setOn] = useState<string | null>(null), beside = width > height * 1.25 && width > 330, all = parts.reduce((n, one) => n + one.value, 0), row = small ? 27 : Math.max(24, Math.min(40, Math.floor((beside ? height : height - 112) / Math.max(1, parts.length)))), size = Math.max(96, Math.min(beside ? Math.min(height, width * .46) : Math.min(width, height - parts.length * row - 16), small ? 230 : 330)), thick = size > 250 ? 34 : size > 150 ? 24 : 17, r = (size - thick) / 2, gap = parts.length > 1 ? 3 / r : 0, seen = parts.find((one) => one.id === on)
  let turn = -Math.PI / 2; const at = (angle: number) => `${size / 2 + r * Math.cos(angle)} ${size / 2 + r * Math.sin(angle)}`
  return <div className="ws-num-ring" data-beside={beside || undefined} data-on={on !== null || undefined} style={{ '--row': `${row}px` } as CSSProperties} onPointerLeave={() => { setOn(null) }}>
    <div style={{ inlineSize: size, blockSize: size }}><svg width={size} height={size} role="img" aria-label={`${label}: ${parts.map((one) => `${one.label} ${answer.unit.say(one.value)}`).join(', ')}`}>{parts.map((one, n) => { const sweep = (one.value / all) * Math.PI * 2, from = turn + gap / 2, to = Math.max(from + .012, turn + sweep - gap / 2); turn += sweep; return <path key={one.id} d={parts.length === 1 ? `M${at(0)}A${r} ${r} 0 1 1 ${at(Math.PI)}A${r} ${r} 0 1 1 ${at(0)}` : `M${at(from)}A${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to)}`} pathLength={1} stroke={one.colour} strokeWidth={thick} data-on={on === one.id || undefined} style={{ '--i': n } as CSSProperties} onPointerEnter={() => { setOn(one.id) }} onClick={() => onOpen?.(one.id)} /> })}</svg><p aria-hidden="true"><b style={{ fontSize: Math.min(size * .2, 54, ((size - thick * 2) * 1.3) / Math.max(3, (seen ? percent(seen.value, all) : answer.unit.short(all)).length)) }}>{seen ? percent(seen.value, all) : answer.unit.short(all)}</b>{size > 130 && seen ? <span>{seen.label}</span> : null}</p></div>
    <ul>{parts.map((one) => <li key={one.id}><Part onOpen={onOpen} at={one.id} onPointerEnter={() => { setOn(one.id) }} onFocus={() => { setOn(one.id) }} onBlur={() => { setOn(null) }}><i style={{ background: one.colour }} /><span>{one.label}</span><em>{small ? '' : answer.unit.say(one.value)}</em><b>{percent(one.value, all)}</b></Part></li>)}</ul>
  </div>
}
/** Boxes whose size is the figure, as near to squares as they go. */
function Nest({ parts, answer, width, height, onOpen }: Common & { parts: Slice[] }) {
  const all = parts.reduce((n, one) => n + one.value, 0) || 1, list = [...parts].sort((a, z) => z.value - a.value), out: (Slice & { x: number; y: number; w: number; h: number })[] = []; let x = 0, y = 0, w = width, h = height, rest = [...list]
  const worst = (some: Slice[], side: number) => { const area = some.reduce((n, one) => n + (one.value / all) * width * height, 0), deep = area / side; return Math.max(...some.map((one) => { const long = ((one.value / all) * width * height) / deep; return Math.max(long / deep, deep / long) })) }
  while (rest.length) { const side = Math.min(w, h); let n = 1; while (n < rest.length && worst(rest.slice(0, n + 1), side) <= worst(rest.slice(0, n), side)) n += 1; const some = rest.slice(0, n), deep = some.reduce((sum, one) => sum + (one.value / all) * width * height, 0) / side; let along = 0; for (const one of some) { const long = ((one.value / all) * width * height) / deep; out.push(w >= h ? { ...one, x, y: y + along, w: deep, h: long } : { ...one, x: x + along, y, w: long, h: deep }); along += long } if (w >= h) { x += deep; w -= deep } else { y += deep; h -= deep } rest = rest.slice(n) }
  return <ul className="ws-num-nest" style={{ blockSize: height }}>{out.map((one, n) => <li key={one.id} style={{ insetInlineStart: one.x, insetBlockStart: one.y, inlineSize: Math.max(4, one.w - 4), blockSize: Math.max(4, one.h - 4), '--c': colourOf(n), '--i': n } as CSSProperties}><Part onOpen={onOpen} at={one.id} title={`${one.label}: ${answer.unit.say(one.value)}`} aria-label={`${one.label}: ${answer.unit.say(one.value)}, ${percent(one.value, all)}`}>{one.w > 58 && one.h > 54 ? <><span>{one.person && one.w > 110 ? <Faces ids={[one.person]} size={20} /> : null}<em>{one.label}</em></span><b style={{ fontSize: Math.max(13, Math.min(34, one.w / 5.4, one.h / 3.4)) }}>{answer.unit.short(one.value)}</b></> : null}</Part></li>)}</ul>
}
const Legend = ({ lines, wrap }: { lines: { key: string; label: string }[]; wrap?: boolean }) => <ul className="ws-num-legend" data-wrap={wrap}>{lines.map((one, n) => <li key={one.key}><i style={{ background: colourOf(n, one.key) }} />{one.label}</li>)}</ul>

/** Crosswise pivot table with subtle shading and cell drill-through (`row~col`). */
export function Pivot({ answer, small, onOpen }: { answer: Answer; small?: boolean; onOpen?: (key: string) => void }) {
  const pv = answer.pivot
  if (!pv || !pv.rows.length || !pv.cols.length) return <Figures answer={answer} onOpen={onOpen} small={small} />
  const rows = small ? pv.rows.slice(0, 6) : pv.rows
  const cols = small ? pv.cols.slice(0, 5) : pv.cols
  const maxAbs = Math.max(1, ...Object.values(pv.cells).map((c) => Math.abs(c.value ?? 0)))
  const say = (v: number | null) => (v === null ? '–' : small ? answer.unit.short(v) : answer.unit.whole(v))
  const moreRows = pv.rows.length - rows.length
  return (
    <div className="ws-num-pivot" data-small={small || undefined}>
      <table>
        <thead>
          <tr>
            <th scope="col" />
            {cols.map((c) => <th key={c.key} scope="col">{c.label}</th>)}
            <th scope="col" className="ws-num-ptot">{vi() ? 'Tổng' : 'Total'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                {onOpen ? <button type="button" onClick={() => onOpen(r.key)}>{r.label}</button> : r.label}
              </th>
              {cols.map((c) => {
                const ck = `${r.key}~${c.key}`, cell = pv.cells[ck], val = cell?.value ?? null
                const heat = val !== null && val !== 0 ? Math.max(4, Math.min(26, Math.round((Math.abs(val) / maxAbs) * 26))) : 0
                return (
                  <td key={c.key} style={heat ? ({ '--h': `${heat}%` } as CSSProperties) : undefined} data-lit={heat ? '' : undefined}>
                    {onOpen && cell?.facts.length
                      ? <button type="button" onClick={() => onOpen(ck)}>{say(val)}</button>
                      : <span>{say(val)}</span>}
                  </td>
                )
              })}
              <td className="ws-num-ptot">{say(pv.rowTotals[r.key] ?? null)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{vi() ? 'Tổng' : 'Total'}</th>
            {cols.map((c) => <td key={c.key}>{say(pv.colTotals[c.key] ?? null)}</td>)}
            <td className="ws-num-ptot">{say(pv.grandTotal)}</td>
          </tr>
        </tfoot>
      </table>
      {moreRows > 0 && onOpen ? <button type="button" className="ws-num-more" onClick={() => onOpen('')}>{vi() ? `${moreRows} hàng nữa` : `${moreRows} more rows`}</button> : null}
    </div>
  )
}

/** So small that it only shows which drawing it is. */
const THUMB = 100
export function Draw({ as, ...given }: Common & { as: Drawn }) {
  const rest = as === 'year' ? given : { ...given, answer: begun(given.answer), before: given.before?.slice(given.answer.quiet) }
  const { answer, height, width, small, onOpen, label } = rest, { dots, lines, unit, step } = answer, today = useToday(), { lang } = useHouse(), key = lines.length > 1 && !['list', 'slope', 'pivot', 'table'].includes(as) ? <Legend lines={lines} /> : null, room = height - (key ? 30 : 0), common = { label, format: unit.say, short: unit.short }
  const parts = dots.filter((one) => one.value).map((one, n) => ({ id: one.key, label: one.label, value: one.value!, colour: n > 4 ? others : colourOf(n), person: one.person }))
  if (as === 'pivot') return small && height > 0 && height < THUMB ? <div className="ws-num-pthumb" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div> : <Pivot answer={answer} small={small} onOpen={onOpen} />
  if (as === 'table') return small && height > 0 && height < THUMB ? <div className="ws-num-pthumb" aria-hidden="true"><i /><i /><i /><i /></div> : <Figures answer={answer} onOpen={onOpen} small={small} />
  if (as === 'bars' || as === 'stack') return <>{key}<Bars {...rest} height={room} stack={as === 'stack'} /></>
  if (as === 'line' || as === 'lines') return <>{key}<Lines {...rest} height={room} /></>
  if (as === 'lying') return <Lying {...rest} />
  if (as === 'list') return small ? <FactRows facts={answer.facts} answer={answer} most={Math.max(1, Math.floor(height / 36))} /> : <FactRows facts={answer.facts} answer={answer} most={12} />
  if (as === 'ring') return <Ring {...rest} parts={parts} />
  if (as === 'hundred') return <>{height < THUMB ? null : <Legend lines={parts.map((one) => ({ key: one.id, label: `${one.label} ${percent(one.value, parts.reduce((n, each) => n + each.value, 0))}` }))} wrap />}<div className="ws-num-hundred" style={{ inlineSize: Math.min(width, height - (height < THUMB ? 0 : small ? 58 : 40)) }}><HundredPlot {...common} parts={parts} names={false} /></div></>
  if (as === 'nest') return <Nest {...rest} parts={parts} />
  if (as === 'stream') return <><StreamPlot {...common} height={height - 44} names x="day" sayX={(day) => shortly(String(day))} rows={dots.map((dot, n) => ({ day: dot.key, ...Object.fromEntries(lines.map((one, i) => [`s${i}`, one.dots[n]!.value ?? 0])) }))} series={lines.map((one, i) => ({ key: `s${i}`, label: one.label, colour: colourOf(i, one.key) }))} /></>
  if (as === 'spread') return <SpreadPlot {...common} height={height} groups={(dots.length ? dots : [{ label, facts: answer.facts }]).map((one) => ({ label: one.label, values: one.facts.map((fact) => fact.n / unit.scale) }))} />
  if (as === 'ridge') return <RidgePlot {...common} rowHeight={Math.max(28, Math.min(56, (height - 40) / Math.max(1, dots.length)))} groups={dots.filter((one) => one.facts.length > 2).map((one) => ({ id: one.key, label: one.label, values: one.facts.map((fact) => fact.n / unit.scale) }))} onPick={onOpen && ((id) => { if (id) onOpen(id) })} />
  if (as === 'slope' && step) { const last = dots.findIndex((one) => one.key === inStretch(today, step)), n = last < 1 ? dots.length - 1 : last, pair = <T,>(list: T[]) => [list[n - 1]!, list[n]!]; if (small && height < THUMB) return <Lines {...rest} answer={{ ...answer, dots: pair(dots), lines: lines.map((one) => ({ ...one, dots: pair(one.dots) })) }} />; return <SlopePlot {...common} height={height} fromLabel={fully(dots[n - 1]!.key, step)} toLabel={fully(dots[n]!.key, step)} lines={lines.filter((one) => one.key !== '…').map((one) => ({ id: one.key, label: one.label, from: one.dots[n - 1]!.value ?? 0, to: one.dots[n]!.value ?? 0 }))} /> }
  if (as === 'year' && small && height < THUMB) { if (height < 20) return null; const had = new Map(dots.map((one) => [one.key, one.value ?? 0])), most = Math.max(1, ...had.values()), size = (height - 12) / 7, weeks = Math.max(1, Math.floor((width + 2) / (size + 2))), start = dayAfter(inStretch(today, 'week'), (1 - weeks) * 7); return <svg width={width} height={height} aria-hidden="true" className="ws-num-weeks">{Array.from({ length: gap(start, today) + 1 }, (_, n) => { const value = had.get(dayAfter(start, n)) ?? 0; return <rect key={n} x={Math.floor(n / 7) * (size + 2)} y={(n % 7) * (size + 2)} width={size} height={size} rx={3} data-any={!!value || undefined} style={{ opacity: value ? .35 + (value / most) * .65 : 1 }} /> })}</svg> }
  if (as === 'year') { const from = dots[0]?.key ?? today, many = Math.max(gap(from, today) + 1, 1), had = new Map(dots.map((one) => [one.key, one.value ?? 0])), start = many < 364 ? dayAfter(today, -363) : from; return <YearPlot label={label} span={lang === 'vi' ? 'một năm qua' : 'the last year'} unit={lang === 'vi' ? { one: 'lần', other: 'lần' } : { one: 'time', other: 'times' }} days={Array.from({ length: gap(start, today) + 1 }, (_, n) => { const date = dayAfter(start, n); return { date, count: Math.round(had.get(date) ?? 0) } })} onPick={onOpen && ((date) => { onOpen(date) })} /> }
  return <Lines {...rest} />
}
/** The line behind a big figure: no scale, no words, edge to edge. */
export function Spark({ answer }: { answer: Answer }) {
  const all = begun(answer).dots.map((one) => one.value), values = all.slice(all.findIndex((one) => one !== null)), [low, high] = span(values), points = values.flatMap((value, n): [number, number][] => (value === null ? [] : [[(n / Math.max(1, values.length - 1)) * 100, 96 - ((value - low) / (high - low)) * 88]])), last = points.at(-1)
  if (points.length < 2 || !values.some(Boolean)) return null
  return <div className="ws-num-spark" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={`${curve(points)}L${last![0]} 100L${points[0]![0]} 100Z`} className="ws-num-under" /><path d={curve(points)} pathLength={1} className="ws-num-line" vectorEffect="non-scaling-stroke" /></svg></div>
}
/** The same figures in rows: read by eye, by keyboard and copied into a sheet. Multi-currency stays separate. */
export function Figures({ answer, onOpen, small }: { answer: Answer; onOpen?: (key: string) => void; small?: boolean }) {
  if (answer.currencies.length > 1) {
    return (
      <div className="ws-num-table" data-small={small || undefined}>
        <table>
          <thead>
            <tr>
              <th scope="col">{vi() ? 'Tiền tệ' : 'Currency'}</th>
              <th scope="col">{dotWord(answer)}</th>
              <th scope="col">{vi() ? 'Số mục' : 'Count'}</th>
            </tr>
          </thead>
          <tbody>
            {answer.currencies.map((c) => (
              <tr key={c.currency}>
                <th scope="row">{c.currency}</th>
                <td>{c.all === null ? '–' : c.unit.say(c.all)}</td>
                <td>{c.facts.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  const { dots, lines, unit } = answer, say = (value: number | null) => (value === null ? '–' : unit.say(value))
  const shown = small ? dots.slice(0, 6) : dots, more = dots.length - shown.length
  return <div className="ws-num-table" data-small={small || undefined}><table><thead><tr><th scope="col" />{lines.length ? lines.map((one) => <th key={one.key} scope="col">{one.label}</th>) : null}<th scope="col">{dotWord(answer)}</th></tr></thead><tbody>{shown.map((dot, n) => <tr key={dot.key}><th scope="row">{onOpen ? <button type="button" onClick={() => onOpen(dot.key)}>{named(answer, dot)}</button> : named(answer, dot)}</th>{lines.map((one) => <td key={one.key}>{say(one.dots[n]!.value)}</td>)}<td>{say(dot.value)}</td></tr>)}</tbody>{!small && answer.all !== null && !answer.stands ? <tfoot><tr><th scope="row">{averages(answer.ask) ? (vi() ? 'Trung bình' : 'Average') : (vi() ? 'Tất cả' : 'All')}</th>{lines.map((one) => <td key={one.key}>{averages(answer.ask) ? '' : say(one.dots.reduce((sum, dot) => sum + dot.facts.reduce((n, fact) => n + fact.n, 0), 0) / unit.scale)}</td>)}<td>{say(answer.all)}</td></tr></tfoot> : null}</table>{more > 0 && onOpen ? <button type="button" className="ws-num-more" onClick={() => onOpen('')}>{vi() ? `${more} dòng nữa` : `${more} more`}</button> : null}</div>
}
