// origin: siso build. The questions of "Find yours": what is asked, the answers, and what each of them looks for. How many things fit stands beside each answer, so
// nobody offers one that leads nowhere.
import { useMemo } from 'react'
import { ArrowUp, Plus } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import type { Lang } from '../base/model.ts'
import { firstAsk, isOpen, weigh, type Answer, type Question } from '../shop-brand/finder.ts'
import { reword, sayOf, type Front } from '../shop-brand/front.ts'
import { dressed } from '../shop-brand/good.ts'
import { Text } from '../shop-brand/sections.tsx'
import type { Goods } from '../shop/goods.ts'
import { money } from '../shop/lib/i18n.ts'
import { Away, Price } from './parts.tsx'
import { put, type Says } from './say.ts'

/** More than this nobody answers. */
const MOST = 4, WIDE = 6
/** What somebody would start with, out of the goods as they are now. */
export const asksOf = (goods: Goods, lang: Lang, currency: string): Question[] => firstAsk(dressed(goods), (cents) => money(lang, cents, currency))

const nextId = (some: readonly { id: string }[]) => { let n = some.length; while (some.some((one) => one.id === `a${n}`)) n += 1; return `a${n}` }
export function AskOf({ front, lang, goods, currency, t, write }: { front: Front; lang: Lang; goods: Goods; currency: string; t: Says; write: (front: Front) => void }) {
  const all = front.ask ?? [], here = useMemo(() => dressed(goods).filter((one) => !one.gone && !one.soon), [goods]), keep = (ask: Question[]) => write({ ...front, ask: ask.length ? ask : undefined }), set = (at: number, part: Partial<Question>) => keep(all.map((one, n) => (n === at ? { ...one, ...part } : one)))
  const answer = (at: number, k: number, part: Partial<Answer>) => set(at, { answers: all[at]!.answers.map((one, n) => (n === k ? { ...one, ...part } : one)) })
  return <div className="ws-shopd-field"><span>{t.asks}</span><ol className="ws-shopd-items">{all.map((one, n) => <li key={one.id}>
    <label><span>{put(t.askNo, { n: n + 1 })}</span><Text value={sayOf(one.ask, lang)} onKeep={(text) => { if (text.trim()) set(n, { ask: reword(one.ask, lang, text.trim()) }) }} /></label>
    <ul className="ws-shopd-answers">{one.answers.map((each, k) => { const fits = isOpen(each) ? here.length : here.filter((good) => weigh(good, each) > 0).length, name = sayOf(each.say, lang); return <li key={each.id}>
      <label><span>{t.answer}</span><Text value={name} onKeep={(text) => { if (text.trim()) answer(n, k, { say: reword(each.say, lang, text.trim()) }) }} /></label>
      <small data-none={!fits || undefined}>{fits ? put(t.fitsN, { n: formatNumber(fits) }) : t.fitsNone}{each.group || each.fact ? ` · ${each.group ?? each.fact!.join(': ')}` : ''}</small>
      {each.group || each.fact ? null : <><label><span>{t.looks}</span><Text value={(each.wants ?? []).join(', ')} onKeep={(text) => { const wants = text.split(',').map((word) => word.trim()).filter(Boolean).slice(0, 12); answer(n, k, { wants: wants.length ? wants : undefined }) }} /></label><Price label={t.upTo} currency={currency} value={each.under} onKeep={(under) => answer(n, k, { under })} /></>}
      {one.answers.length > 2 ? <Away label={`${t.out}: ${name}`} onClick={() => set(n, { answers: one.answers.toSpliced(k, 1) })} /> : null}</li> })}</ul>
    {one.answers.length < WIDE ? <button type="button" className="ws-quiet" onClick={() => set(n, { answers: [...one.answers, { id: nextId(one.answers), say: { [lang]: t.answer } }] })}><Plus aria-hidden="true" />{t.addAnswer}</button> : null}
    <span className="ws-shopd-order">{n ? <button type="button" className="ws-quiet" aria-label={`↑ ${sayOf(one.ask, lang)}`} onClick={() => keep(all.toSpliced(n, 1).toSpliced(n - 1, 0, one))}><ArrowUp aria-hidden="true" /></button> : null}<Away label={`${t.out}: ${sayOf(one.ask, lang)}`} onClick={() => keep(all.toSpliced(n, 1))} /></span></li>)}</ol>
    {all.length < MOST ? <button type="button" className="ws-quiet" onClick={() => keep(all.length ? [...all, { id: nextId(all), ask: { [lang]: t.askNew }, answers: ['a0', 'a1'].map((id) => ({ id, say: { [lang]: t.answer } })) }] : asksOf(goods, lang, currency))}><Plus aria-hidden="true" />{all.length ? t.addAsk : t.askFrom}</button> : null}</div>
}
