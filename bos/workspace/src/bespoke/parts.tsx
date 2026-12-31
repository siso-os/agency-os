// origin: siso build. What more than one page of things made to order shows: how far one is, its picture, the thin bar of what is paid, and the words on it letter by letter.
import { useState } from 'react'
import { Clapperboard } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import type { Commission, CommissionState } from '../base/model.ts'
import { Picture } from '../base/picture.tsx'
import { fill } from '../base/money-say.ts'
import { minor } from '../money/sums.ts'
import { lastTry, type Money } from './piece.ts'
import { stateSays, useT } from './say.ts'
import { paidPart } from './use.ts'

export function State({ state }: { state: CommissionState }) { const { lang } = useHouse(), said = stateSays(lang, state); return <span className="ws-bsp-state" style={TONE[said.tone]}>{said.label}</span> }
export function useSum() { const { currency } = useHouse(); return (cents: number, of = currency) => minor(cents, of, of === currency, minorDigits(of) > 0 && cents % 100 !== 0) }
/** The newest version, else what they sent; a film by its mark. Nothing: there is no picture of it. */
export const faceOf = (one: Commission): { film: true } | { src: string } | undefined => { const last = lastTry(one); return last ? (last.film ? { film: true } : { src: `kept:${last.file}` }) : one.pics?.[0] ? { src: one.pics[0] } : undefined }
export function Look({ one, className }: { one: Commission; className?: string }) {
  const face = faceOf(one)
  return !face ? null : 'film' in face ? <span className={['ws-bsp-film', className].filter(Boolean).join(' ')}><Clapperboard aria-hidden="true" /></span> : <Picture src={face.src} {...(className ? { className } : {})} />
}
/** Thin, and only where there is a sum: a piece without one says so in words on its own page. */
export function Paid({ money }: { money: Money | undefined }) {
  const t = useT(), sum = useSum(), part = paidPart(money); if (part === undefined || money?.is !== 'known') return null
  const says = part >= 1 ? fill(t.paidAll, { b: sum(money.worth, money.pot.currency) }) : fill(t.paidOf, { a: sum(money.paid, money.pot.currency), b: sum(money.worth, money.pot.currency) })
  return <span className="ws-bsp-paid" role="img" aria-label={says} title={says} data-all={part >= 1 || undefined}><i style={{ inlineSize: `${part * 100}%` }} /></span>
}
/** A name is read as one expects it to be. Letter by letter, and from the end, one sees what is written. */
export function Letters({ words }: { words: string }) {
  const t = useT(), [back, setBack] = useState(false), all = words.normalize('NFC').split(/\s+/).filter(Boolean).map((word) => [...word]), shown = back ? [...all].reverse().map((word) => [...word].reverse()) : all
  return (
    <div className="ws-bsp-letters">
      <p role="img" aria-label={words}>{shown.map((word, n) => <span key={`${back}${n}`}>{word.map((letter, at) => <b key={at}>{letter}</b>)}</span>)}</p>
      <button type="button" className="ws-quiet" aria-pressed={back} title={t.backHint} onClick={() => setBack(!back)}>{back ? t.forwards : t.backwards}</button>
    </div>
  )
}
export const useNames = () => { const box = useBox(); return (id: string | undefined) => box.one('person', id)?.name ?? '' }
