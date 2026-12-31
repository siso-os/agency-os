// origin: siso build, on a partner's rules. A post being written, on a page of its own: the words large, then the product, where it goes and when, and
// beside them the post as each network will draw it. A price is put in as a tag and never typed, so what goes out is what the product costs on the day
// of its yes.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { GroundName } from '@siso-blocks/bos/grounds'
import { Check, X } from 'lucide-react'
import { Button, Field, Input, SegmentedControl, useToast, WhenBox } from '@siso-blocks/bos/ui'
import { Fold, PickOne, SearchPick } from '@siso-blocks/bos/desk'
import { Ground } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import type { Net, PitchForm, PitchTheme } from '../base/model.ts'
import { usePicture } from '../files/use-kept.ts'
import { Picture } from '../base/picture.tsx'
import { minor } from '../money/sums.ts'
import type { Good } from '../till/goods.ts'
import { savePitch, type Form } from './acts.ts'
import { PICK_GROUNDS } from './ground.ts'
import { useLeadWords } from './lead-said.ts'
import { Look } from './look.tsx'
import { Mark } from './mark.tsx'
import { NETS, SPEC, THEMES, formsFor, priceTag, swapPrice, typedPrice } from './post.ts'
import { whyWords } from './push.tsx'
import { fill, usePostWords } from './said.ts'
import { findGood, usePushes, type Writing } from './use.ts'

export function Write({ writing: { form, set, stop }, goods, today, onSaved }: { writing: Writing; goods: Good[]; today: string; onSaved: (id: string) => void }) {
  const box = useBox(), t = usePostWords(), house = useHouse(), area = useRef<HTMLTextAreaElement>(null), outlets = useAll('outlet').filter((one) => !one.off), { toast } = useToast(), [ground, setGround] = useState<GroundName | ''>('')
  const good = goods.find((one) => one.id === form.good), goodPic = usePicture(good?.picture) ?? undefined, price = good?.price === undefined ? '' : minor(good.price, house.currency, true), picked = form.to.filter((id) => outlets.some((one) => one.id === id)), on = outlets.filter((one) => picked.includes(one.id))
  const lacks = !form.words.trim() || (outlets.length ? !picked.length : !form.page.trim()), typed = typedPrice(form.words, house.currency), forms = formsFor(outlets.length ? on.map((one) => one.net) : [form.net]), kind = forms.includes(form.form as PitchForm) ? form.form : ''
  const putPrice = () => {
    const at = area.current, from = at?.selectionStart ?? form.words.length, until = at?.selectionEnd ?? from, tag = priceTag(house.lang)
    set({ words: typed ? swapPrice(form.words, typed, tag) : `${form.words.slice(0, from)}${tag}${form.words.slice(until)}` }); at?.focus()
  }
  const save = () => { const made = savePitch(box, { ...form, to: picked, form: kind }); stop(); toast({ type: 'success', title: t.saved, action: { label: t.undo, onClick: () => { box.undo() } } }); onSaved(made.id) }
  const more = [form.title, form.theme, form.link, form.hidden].filter(Boolean).length
  return <>
    <Head title={form.id ? t.editing : t.write}><Do icon={<Check aria-hidden="true" />} label={form.id ? t.saveChange : t.save} disabled={lacks} onClick={save} /></Head>
    <div className="ws-mk-both">
      <div className="ws-mk-write">
        <textarea ref={area} aria-label={t.words} rows={6} className="ws-mk-words" value={form.words} onChange={(event) => set({ words: event.target.value })} placeholder={t.here} name="words" autoFocus />
        {typed ? <p className="ws-mk-line ws-mk-warn" role="status"><span>{fill(t.typed, { typed })}</span>{good?.price === undefined ? null : <Button variant="outline" size="sm" onClick={putPrice}>{t.swap}</Button>}</p> : null}
        <About goods={goods} good={good} id={form.good} today={today} price={price} onPick={(id) => set({ good: id })} onPrice={putPrice} />
        <Line name={t.where}>{outlets.length ? (
          <div className="ws-mk-chips" role="group" aria-label={t.where}>{outlets.map((one) => { const is = picked.includes(one.id); return <button key={one.id} type="button" aria-pressed={is} title={`${SPEC[one.net].name} · ${one.name}`} onClick={() => set({ to: is ? picked.filter((id) => id !== one.id) : [...picked, one.id] })}><Mark net={one.net} /><span>{one.name}</span>{is ? <Check aria-hidden="true" /> : null}</button> })}</div>
        ) : (
          <div className="ws-mk-first">
            <PickOne plain showLabel label={t.network} value={form.net} onChange={(net) => set({ net: net as Net })} options={NETS.map((net) => ({ value: net, label: SPEC[net].name }))} />
            <Field label={t.pageName}>{(p) => <Input {...p} value={form.page} maxLength={120} onChange={(event) => set({ page: event.target.value })} placeholder={t.pageLike} name="page" />}</Field>
          </div>
        )}</Line>
        {form.hidden ? null : <Line name={t.when}><WhenBox aria-label={t.when} value={form.when} onChange={(event) => set({ when: event.target.value })} name="when" /></Line>}
        <Line name={t.form}><PickOne plain label={t.form} value={kind} onChange={(value) => set({ form: value as Form['form'] })} empty={t.none} options={forms.map((value) => ({ value, label: t[`f_${value}`] }))} /></Line>
        <Line name={t.groundPick}>
          <div className="ws-mk-grounds" role="group" aria-label={t.groundPick}>
            <button type="button" aria-pressed={ground === ''} onClick={() => setGround('')}>{goodPic ? <img src={goodPic} alt={t.groundPhoto} /> : t.groundAuto}</button>
            {PICK_GROUNDS.map((one) => {
              const label = house.lang === 'vi' ? one.vi : one.en
              return <button key={one.name} type="button" title={label} aria-label={label} aria-pressed={ground === one.name} onClick={() => setGround(one.name)}><Ground name={one.name} quiet still /></button>
            })}
          </div>
          <p className="ws-mk-small ws-mk-ground-note">{t.groundPreview}</p>
        </Line>
        <PostOptions form={form} set={set} filled={more} />
      </div>
      <aside><Look id={form.id || form.good || form.title} words={form.words} price={price || priceTag(house.lang)} picture={good?.picture} ground={ground || undefined} name={good?.name} outlets={on} /></aside>
    </div>
  </>
}
/** What it is at the left, how it is set at the right. */
function PostOptions({ form, set, filled }: Pick<Writing, 'form' | 'set'> & { filled: number }) {
  const t = usePostWords()
  const themes = THEMES.map(value => ({ label: t[`t_${value}`], value }))
  const visibility = [{ label: t.open, value: 'all' }, { label: t.hidden, value: 'us' }]
  const summary = filled ? fill(t.filled, { n: filled }) : t.moreSays
  return <Fold title={t.more} says={summary}>
    <div className="ws-mk-more">
      {(['title', 'link'] as const).map(key => <Field key={key} label={key === 'link' ? t.link : t.name}>
        {props => <Input {...props} name={key} value={form[key]} onChange={event => set({ [key]: event.currentTarget.value })}
          {...(key === 'link' ? { placeholder: 'https://', inputMode: 'url' as const } : {})} />}
      </Field>)}
      <PickOne label={t.theme} showLabel plain options={themes} empty={t.none} value={form.theme} onChange={value => set({ theme: value as PitchTheme | '' })} />
      <Field label={t.who}>{() => <SegmentedControl label={t.who} options={visibility} value={form.hidden ? 'us' : 'all'} onValueChange={value => set({ hidden: value === 'us' })} />}</Field>
    </div>
  </Fold>
}
const Line = ({ name, children }: { name: string; children: ReactNode }) => <div className="ws-mk-set1"><span>{name}</span><div>{children}</div></div>
/** The product: found by name or code, then its picture, why it is worth a post, and a button that puts its price in. */
function About({ goods, good, id, today, price, onPick, onPrice }: { goods: Good[]; good: Good | undefined; id: string; today: string; price: string; onPick: (id: string) => void; onPrice: () => void }) {
  const t = usePostWords(), lead = useLeadWords(), { list } = usePushes(goods, today), push = useMemo(() => list.find((one) => one.id === id), [list, id])
  if (!id) return <SearchPick label={t.find} hideLabel placeholder={t.find} find={findGood(goods)} remember="post-product" onPick={(one) => onPick(one.value)} name="product" />
  if (!good) return null
  return (
    <div className="ws-mk-about">
      <Picture src={good.picture} soon />
      <span><b>{good.name}</b><small>{push ? push.why.map((why) => whyWords(lead, why)).join(' · ') : good.codes[0]}</small>{push ? <small>{lead[`a_${push.angle}`]}</small> : null}{good.picture ? null : <small className="ws-mk-warn" role="status">{t.noPicture}</small>}</span>
      {price ? <Button variant="outline" onClick={onPrice}>{t.putPrice}</Button> : null}
      <Button variant="ghost" size="icon" aria-label={t.takeOff} title={t.takeOff} onClick={() => onPick('')}><X aria-hidden="true" /></Button>
    </div>
  )
}
