// origin: a partner's screen, taken over as code and set on the box. What the three tabs share: what a check found (with sentence and reason), the fields to write in, and old beside new.
import { Check, CircleAlert } from 'lucide-react'
import { Field, formatNumber, Input, Select, Textarea } from '@siso-blocks/bos/ui'
import { fill } from '../said.ts'
import type { Place } from './batch.ts'
import { factText, type Draft, type Found, type SeoDraft } from './check.ts'
import { useCopyWords } from './said.ts'

export function Finds({ found }: { found: Found[] }) {
  const t = useCopyWords()
  if (!found.length) return <p className="ws-mk-finds"><span data-good=""><Check aria-hidden="true" />{t.clean}</span></p>
  return (
    <ul className="ws-mk-finds">
      {[...found].sort((a, b) => Number(b.stops) - Number(a.stops)).map((one, idx) => (
        <li key={`${one.is}-${one.said}-${one.at ?? idx}`} data-stops={one.stops || undefined}>
          <CircleAlert aria-hidden="true" />
          <span className="ws-mk-find-body">
            <span>{fill(t[`f_${one.is}`], { said: one.said, why: one.why ?? '' }).replace(/\s*\(\s*\)$/, '')}</span>
            {one.sentence ? <small className="ws-mk-at">{one.at ? fill(t.atSentence, { n: one.at }) : t.atMeta}: “{one.sentence.slice(0, 140)}”</small> : null}
          </span>
        </li>
      ))}
    </ul>
  )
}
export function Fields({ at, draft, set }: { at: Place; draft: Draft; set: (draft: Draft) => void }) {
  const t = useCopyWords(), facts = draft.facts ?? {}, seo = draft.seo ?? {}
  const put = (id: string, said: string) => set({ ...draft, facts: { ...facts, [id]: said } })
  const putSeo = (key: keyof SeoDraft, val: string) => {
    const next = { ...seo, [key]: val }
    set({ ...draft, seo: next.title || next.desc || next.slug ? next : undefined })
  }
  return (
    <div className="ws-mk-fields">
      {at.words ? <Field label={at.words.name} help={fill(t.letters, { n: formatNumber(draft.words.trim().length) })}>{(p) => <Textarea {...p} className="ws-mk-words max-h-none" rows={6} maxLength={4000} value={draft.words} onChange={(event) => set({ ...draft, words: event.target.value })} name="words" />}</Field> : null}
      {at.facts.length ? <div className="ws-mk-facts">{at.facts.map((field) => <Field key={field.id} label={field.name}>{(p) => (field.type === 'choice' ? <Select {...p} className="ws-box" value={facts[field.id] ?? ''} onChange={(event) => put(field.id, event.target.value)}><option value="">–</option>{field.options?.map((one) => <option key={one.id} value={one.label}>{one.label}</option>)}</Select> : <Input {...p} value={facts[field.id] ?? ''} maxLength={200} autoComplete="off" onChange={(event) => put(field.id, event.target.value)} />)}</Field>)}</div> : null}
      <details className="ws-mk-seo" open={!!(seo.title || seo.desc || seo.slug)}>
        <summary>{t.seoSection}</summary>
        <div className="ws-mk-facts">
          <Field label={t.seoTitle}>{(p) => <Input {...p} value={seo.title ?? ''} maxLength={120} autoComplete="off" onChange={(event) => putSeo('title', event.target.value)} />}</Field>
          <Field label={t.seoSlug}>{(p) => <Input {...p} value={seo.slug ?? ''} maxLength={120} autoComplete="off" onChange={(event) => putSeo('slug', event.target.value)} />}</Field>
        </div>
        <Field label={t.seoDesc}>{(p) => <Textarea {...p} rows={2} maxLength={300} value={seo.desc ?? ''} onChange={(event) => putSeo('desc', event.target.value)} />}</Field>
      </details>
    </div>
  )
}
/** The words as they stand on the product now. */
export const draftOf = (at: Place): Draft => ({ words: at.words ? factText(at.words, at.row.values[at.words.id]) : '', facts: Object.fromEntries(at.facts.map((field) => [field.id, factText(field, at.row.values[field.id])])) })
/** Old beside new. Where nothing stood, only the new. */
export function Beside({ at, draft }: { at: Place; draft: Draft }) {
  const t = useCopyWords(), was = draftOf(at), lines = [...(at.words && draft.words.trim() ? [{ id: at.words.id, name: at.words.name, was: was.words, now: draft.words, long: true }] : []), ...at.facts.flatMap((field) => { const now = draft.facts?.[field.id]?.trim(); return now ? [{ id: field.id, name: field.name, was: was.facts![field.id]!, now, long: false }] : [] })]
  return <div className="ws-mk-beside">{lines.map((one) => (one.long
    ? <section key={one.id} aria-label={one.name}><p>{one.now}</p>{one.was && one.was !== one.now ? <p data-was=""><small>{t.now}</small>{one.was}</p> : null}</section>
    : <p key={one.id} className="ws-mk-fact"><span>{one.name}</span>{one.was && one.was !== one.now ? <s>{one.was}</s> : null}<b>{one.now}</b></p>))}</div>
}
