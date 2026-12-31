// origin: siso build. A page of words from its first title to its place in the shop: what it is, its address, its day, whose name stands there and its text in each language.
import { useState, type FormEvent } from 'react'
import { FileText, Trash2 } from 'lucide-react'
import { ActionFoot, ConfirmDialog, PickOne } from '@siso-blocks/bos/desk'
import { Button, DateBox, Field, Input, SegmentedControl, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { newId, type Lang, type Leaf, type LeafKind } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { makeDoc } from '../docs/pages.ts'
import { useToday } from '../marketing/use.ts'
import { freeSlug, LEAVES, leafPath, type LeafStop } from './leaf.ts'
import { setLeaf } from './mend.ts'
import { BASE, type Stand } from './pages.ts'
import { langSays, leafSays, leafStop, useT } from './say.ts'

/** The text of one language, still empty: with it the page has somewhere to be written. */
export function NewLeaf() {
  const box = useBox(), t = useT(), me = useMe(), { lang } = useHouse(), today = useToday(), [title, setTitle] = useState(''), [kind, setKind] = useState<LeafKind>('guide'), [none, setNone] = useState(false)
  const make = (event: FormEvent) => {
    event.preventDefault(); if (!title.trim()) return setNone(true); const id = newId()
    box.together(() => { const doc = makeDoc(box, { title: title.trim() }); box.put('leaf', { id, kind, slug: freeSlug(title, box.all('leaf')), docs: { [lang]: doc.id }, sign: me.id, day: today, on: false, by: me.id, at: Date.now() }) })
    go('found', 'page', `r:${id}`)
  }
  return (
    <form className="ws-fd-form" onSubmit={make}>
      <Field label={t.heading} {...(none ? { error: t.needTitle } : {})}>{(part) => <Input {...part} value={title} placeholder={t.newLeafHint} autoFocus autoComplete="off" onChange={(event) => { setTitle(event.target.value); setNone(false) }} />}</Field>
      <div className="ws-fd-kinds"><SegmentedControl label={t.kind} value={kind} onValueChange={(to) => setKind(to as LeafKind)} options={LEAVES.map((one) => ({ value: one, label: leafSays(lang === 'vi', one) }))} /></div>
      <ActionFoot stick><Button type="submit">{t.write}</Button></ActionFoot>
    </form>
  )
}
export function LeafPart({ leaf, stand, may }: { leaf: Leaf; stand: Stand; may: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), vi = lang === 'vi', { toast } = useToast(), people = useAll('person').filter((one) => !one.agent && !one.left), docs = useAll('doc'), [slug, setSlug] = useState(leaf.slug), [stop, setStop] = useState<LeafStop>(), [sure, setSure] = useState(false), undo = { label: t.undo, onClick: () => { box.undo() } }
  const set = (part: Partial<Leaf>) => { const wrong = setLeaf(box, leaf.id, part); setStop(wrong); return !wrong }, langs = [...new Set<Lang>([...stand.langs, ...(Object.keys(leaf.docs) as Lang[])])]
  const write = (of: Lang) => { const from = Object.values(leaf.docs).flatMap((id) => box.one('doc', id) ?? [])[0]; let id = ''; box.together(() => { id = makeDoc(box, { title: from?.title ?? '' }).id; box.patch('leaf', leaf.id, { docs: { ...leaf.docs, [of]: id }, at: Date.now() }) }); go('docs', id) }
  const put = () => { if (set({ on: !leaf.on })) toast({ type: 'success', title: leaf.on ? t.took : t.isPut, action: undo }) }
  const move = () => { const next = slug.trim(); if (next !== leaf.slug && set({ slug: next })) toast({ type: 'success', title: t.saved, action: undo }) }
  return (
    <>
      <section className="ws-fd-sect">
        <h2>{t.text}</h2>
        <ul className="ws-fd-rows">{langs.map((one) => { const doc = docs.find((each) => each.id === leaf.docs[one] && !each.bin); return <li key={one}>{doc ? <a href={to('docs', doc.id)}><FileText aria-hidden="true" /><span className="ws-fd-two"><b>{doc.title || t.openDoc}</b><small>{langSays(vi, one)}</small></span></a> : may ? <button type="button" onClick={() => write(one)}><FileText aria-hidden="true" /><span className="ws-fd-two"><b>{fill(t.writeIn, { lang: langSays(vi, one) })}</b></span></button> : null}</li> })}</ul>
        {leaf.on ? <p className="ws-fd-soft">{t.live}</p> : null}
        {may ? <p className="ws-fd-acts"><Button variant={leaf.on ? 'outline' : 'default'} onClick={put}>{leaf.on ? t.takeOut : t.put}</Button></p> : null}
        {stop && stop !== 'slug' && stop !== 'taken' ? <p className="ws-fd-wrong" role="alert">{leafStop(vi, stop)}</p> : null}
      </section>
      <section className="ws-fd-form" aria-label={t.page}>
        <Field label={t.kind}>{(part) => <PickOne id={part.id} label={t.kind} value={leaf.kind} disabled={!may} onChange={(to) => set({ kind: to as LeafKind })} options={LEAVES.map((one) => ({ value: one, label: leafSays(vi, one) }))} />}</Field>
        <Field label={t.address} help={leaf.on ? t.addressNote : `${BASE}/${leafPath(slug || '…')}`} {...(stop === 'slug' || stop === 'taken' ? { error: leafStop(vi, stop) } : {})}>{(part) => <Input {...part} value={slug} disabled={!may} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(event) => { setSlug(event.target.value); setStop(undefined) }} onBlur={move} onKeyDown={(event) => { if (event.key === 'Enter') move() }} />}</Field>
        <div className="ws-fd-pair">
          <Field label={t.day}>{(part) => <DateBox {...part} value={leaf.day} disabled={!may} onChange={(event) => { if (event.target.value) set({ day: event.target.value }) }} />}</Field>
          <Field label={t.sign}>{(part) => <PickOne id={part.id} label={t.sign} value={leaf.sign ?? ''} disabled={!may} onChange={(to) => set({ sign: to || undefined })} options={[{ value: '', label: t.nobody }, ...people.map((one) => ({ value: one.id, label: one.name }))]} />}</Field>
        </div>
        <Switch label={t.foot} checked={!!leaf.foot} disabled={!may} onCheckedChange={(on) => set({ foot: on || undefined })} />
      </section>
      {may ? <p><button type="button" className="ws-quiet" onClick={() => setSure(true)}><Trash2 aria-hidden="true" />{t.deleteLeaf}</button></p> : null}
      <ConfirmDialog open={sure} onOpenChange={setSure} title={t.deleteLeaf} confirmLabel={t.remove} cancelLabel={t.cancel} onConfirm={() => { setSure(false); go('found'); box.drop('leaf', leaf.id); toast({ type: 'success', title: t.deletedLeaf, action: undo }) }} />
    </>
  )
}
