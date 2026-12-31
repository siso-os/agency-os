// origin: siso build. A new piece in three answers: what it is called, what it is, and its shape, picked from the shapes themselves.
import { useState } from 'react'
import { Button, DateField, Field, Input, SegmentedControl, toDateKey } from '@siso-blocks/bos/ui'
import type { Clip, ClipKind, ClipRatio } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { shapeOf } from './engine.ts'
import { useT } from './words.ts'

const KINDS: ClipKind[] = ['short', 'video', 'photo', 'poster', 'song', 'ad'], SHAPE: Record<ClipKind, ClipRatio> = { short: '9:16', video: '16:9', photo: '4:5', poster: '4:5', song: '1:1', ad: '9:16' }
export function NewPiece({ due: from, onClose, onMake }: { due: string; onClose: () => void; onMake: (one: Pick<Clip, 'title' | 'kind' | 'ratio' | 'due' | 'brief'>) => void }) {
  const t = useT(), [title, setTitle] = useState(''), [kind, setKind] = useState<ClipKind>('short'), [ratio, setRatio] = useState<ClipRatio>(), [due, setDue] = useState(from), [brief, setBrief] = useState(''), shape = ratio ?? SHAPE[kind]
  return (
    <Opened open onClose={onClose} title={t.newPiece}>
      <form className="ws-st-new" onSubmit={(event) => { event.preventDefault(); if (title.trim()) onMake({ title: title.trim(), kind, ratio: shape, due, ...(brief.trim() ? { brief: brief.trim() } : {}) }) }}>
        <div>
          <Field label={t.title}>{(control) => <Input {...control} autoFocus value={title} placeholder={t.titleLike} onChange={(event) => setTitle(event.target.value)} />}</Field>
          <div><small>{t.kind}</small><SegmentedControl label={t.kind} value={kind} onValueChange={(next) => setKind(next as ClipKind)} options={KINDS.map((one) => ({ value: one, label: t[`k_${one}`] }))} /></div>
          <Field label={t.brief}>{(control) => <Input {...control} value={brief} placeholder={t.briefLike} onChange={(event) => setBrief(event.target.value)} />}</Field>
          <DateField label={t.due} value={due ? new Date(`${due}T12:00:00`) : undefined} onChange={(date) => setDue(date ? toDateKey(date) : '')} />
          <Button type="submit" size="lg" disabled={!title.trim()}>{t.makeIt}</Button>
        </div>
        <fieldset><legend>{t.ratio}</legend>{(['9:16', '4:5', '1:1', '16:9'] as const).map((one) => <button key={one} type="button" aria-pressed={one === shape} onClick={() => setRatio(one)}><i style={{ aspectRatio: shapeOf(one) }} /><span>{t[`r_${one.replace(':', '')}` as 'r_916']}</span></button>)}</fieldset>
      </form>
    </Opened>
  )
}
