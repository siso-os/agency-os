// origin: a partner's screen, taken over as code and set on the box. A supplier's line beside our thing, fact by fact, in one small table: what it is called,
// their side, ours, and a mark where the two agree. Where they differ the row is red. What neither side says is named in one line under it, so what
// stands on the page is what there is to compare.
import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { formatCount, getLocale } from '@siso-blocks/bos/ui'
import { Two } from '../base/list.tsx'
import { pictureOf } from '../buying/find.ts'
import { useBox, useHouse } from '../base/box.ts'
import { Make } from '../base/make.tsx'
import { sum } from '../base/money-say.ts'
import { gtin } from './match/codes.ts'
import { colourName, kindName } from './match/known.ts'
import type { Fact, Point } from './match/score.ts'
import { fill, leftWords, useT, type T } from './say.ts'
import { pointsFor, sellOf, type Their, type Work } from './work.ts'
import { Amount } from './parts.tsx'

export const nameOf = (t: T, point: Pick<Point, 'of' | 'fact'>): string => (point.of === 'fact' ? t[point.fact!] : t[point.of as 'brand' | 'model' | 'barcode' | 'kind' | 'name'])
export const off = (points: readonly Point[]) => points.filter((one) => one.is === 'differs')
const big = (n: number, at: number, small: string, large: string) => (n >= at ? `${formatCount(n / at, 2)} ${large}` : `${formatCount(n, 1)} ${small}`)
const MEASURE: Partial<Record<Fact, (n: number) => string>> = { length: (n) => big(n, 10, 'mm', 'cm'), volume: (n) => big(n, 1000, 'ml', 'L'), weight: (n) => big(n, 1000, 'g', 'kg'), power: (n) => big(n, 1000, 'W', 'kW'), storage: (n) => big(n, 1024, 'GB', 'TB'), charge: (n) => `${formatCount(n)} mAh` }
/** What one side says of it, as a person writes it. */
export function saidOf(t: T, point: Point, all: readonly string[]): string {
  const at = getLocale() === 'vi' ? 1 : 0, how = point.fact && MEASURE[point.fact]
  if (point.fact === 'box') return all.length ? `${all.map((one) => formatCount(Number(one) / 10, 1)).join(' × ')} cm` : ''
  if (point.fact === 'set') return all.map((one) => (one === 'set' ? t.oneSet : t.oneSingle)).join()
  return all.map((one) => (how ? how(Number(one)) : point.of === 'kind' && point.why !== 'group' ? kindName(one)[at] : point.fact === 'colour' ? colourName(one)[at] : one)).join(', ')
}
/** Only what the row does not say by itself. */
const note = (t: T, { of, fact, why, lone, theirs }: Point): string | undefined => (why === 'brand-other' ? t.whyBrandOther : why === 'brand-seller' ? t.whySeller : why === 'model-near' ? t.whyNear : why === 'model-words' ? t.whyWords : why === 'apart' ? t.whyApart : fact === 'number' ? t.whyNumber : of === 'kind' && why === 'group' ? t.whyGroup : lone && (fact === 'tail' || !theirs.length) ? t.whyLone : undefined)

interface Side { id: string; name: string; theirs: ReactNode; ours: ReactNode; is?: Point['is']; note?: string; code?: true }
export interface Beside { one: Their; /** Ours. Without it there is one side to read. */ row?: string; work: Work; money: boolean; /** What it costs and how many there are stands above it already. */ short?: boolean }
export const pointsOf = ({ one, row, work }: Pick<Beside, 'one' | 'row' | 'work'>): Point[] => (!row ? [] : row === (one.held?.row ?? one.found?.row) ? one.points : pointsFor(work, one, row))

export function Sides({ one, row, work, money, short }: Beside) {
  const box = useBox(), house = useHouse(), t = useT(), { line } = one, ours = row ? work.index.things.get(row) : undefined, points = pointsOf({ one, row, work }), like = points.find((each) => each.of === 'name')?.score, silent: string[] = [], rows: Side[] = []
  const small = (words: string) => <span className="block font-sans text-xs text-muted-foreground">{words}</span>, real = (code: string | undefined) => (code ? <>{code}{small(gtin(code) ? t.isGtin : t.noGtin)}</> : undefined)
  if (!ours) for (const [id, name, value] of [['barcode', t.barcode, line.bars], ['brand', t.brand, line.brand], ['model', t.model, line.model], ['group', t.group, line.group], ['colour', t.colour, line.colour], ['size', t.length, line.size]] as const) if (value) rows.push({ id, name, theirs: value, ours: undefined })
  for (const point of points) {
    if (point.of === 'name') continue
    const bars = point.of === 'barcode', name = nameOf(t, point), theirs = bars ? real(line.bars) : point.of === 'brand' && line.brand ? line.brand : saidOf(t, point, point.theirs), mine = bars ? real(ours?.barcode) : point.of === 'brand' && ours?.brand ? ours.brand : saidOf(t, point, point.ours)
    if (!theirs && !mine && point.is !== 'differs') { silent.push(name); continue }
    rows.push({ id: point.fact ?? point.of, name, theirs, ours: mine, is: point.is, note: note(t, point), ...(bars || point.of === 'model' ? { code: true } : {}) })
  }
  const sells = sellOf(box, row)
  if (!short) rows.push({ id: 'left', name: t.left, theirs: leftWords(t, line), ours: undefined })
  if (!short && money && line.price !== undefined) rows.push({ id: 'buy', name: t.buy, theirs: <Amount cents={line.price} currency={one.currency} />, ours: undefined })
  if (line.sell || (row && sells)) rows.push({ id: 'retail', name: t.retail, theirs: line.sell ? <Amount cents={line.sell} currency={one.currency} /> : undefined, ours: sells ? sum(sells, house.currency, true) : undefined })
  return (
    <div className="grid gap-3">
      <div className="ws-sup-pair">
        {short ? null : <div><small>{t.theirs}</small><Two who={one.who} top={line.name || line.code} under={`${line.code} · ${one.who}`} /></div>}
        {ours && !short ? <div><small>{t.mine}{like ? <span> · {fill(t.alike, { n: like })}</span> : null}</small><Two picture={pictureOf(box, ours.id)} top={ours.name} under={<Make name={ours.brand} after={ours.codes[0]} />} /></div> : null}
        {short ? <p>{line.name}{like ? <small> · {fill(t.alike, { n: like })}</small> : null}</p> : null}
      </div>
      {rows.length ? <table className="ws-sides" aria-label={t.twoSides}>
        {ours ? <thead><tr><th><span className="sr-only">{t.twoSides}</span></th><th scope="col">{t.theirs}</th>{ours ? <><th scope="col">{t.mine}</th><th className="ws-sides-mark" /></> : null}</tr></thead> : null}
        {rows.map((each) => (
          <tbody key={each.id} data-is={each.is === 'differs' ? 'off' : undefined}>
            <tr>
              <th scope="row">{each.name}</th><td className={each.code ? 'font-mono' : undefined}>{each.theirs || '—'}</td>
              {ours ? <><td className={each.code ? 'font-mono' : undefined}>{each.ours || '—'}</td>
                <td className="ws-sides-mark">{each.is === 'same' ? <Check size={14} aria-hidden="true" className="inline text-ok" /> : each.is === 'differs' ? <X size={14} aria-hidden="true" className="inline" /> : null}{each.is === 'same' || each.is === 'differs' ? <span className="sr-only">{each.is === 'same' ? t.agrees : t.disagrees}</span> : null}</td></> : null}
            </tr>
            {each.note ? <tr className="ws-sides-note"><td /><td colSpan={ours ? 3 : 1}>{each.note}</td></tr> : null}
          </tbody>
        ))}
      </table> : null}
      {silent.length && !short ? <p className="text-xs text-muted-foreground">{fill(t.neither, { list: silent.join(', ') })}</p> : null}
    </div>
  )
}
/** What differs, in one red line, and what only their side says. */
export function Differs({ points, quiet }: { points: readonly Point[]; quiet?: boolean }) {
  const t = useT(), list = off(points), lone = quiet ? [] : points.filter((one) => one.is === 'missing' && one.lone && one.theirs.length && !one.ours.length)
  return <>{list.length ? <p className="text-sm font-medium text-crit">{fill(t.differs, { list: list.map((one) => nameOf(t, one)).join(', ') })}</p> : null}{lone.length ? <p className="text-sm text-muted-foreground">{fill(t.oursSilent, { list: lone.map((one) => nameOf(t, one)).join(', ') })}</p> : null}</>
}
