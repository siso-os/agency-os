// uihub: siso:bos-light-sheet
// Every shared control in the light it stands in, on one sheet: what stands up, what is cut in, what is chosen, what lies over
// the page, and a button that says what it waits for. Lay a look or a client's colour under it and one glance judges it.
import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Checkbox, Field, Input, SegmentedControl, StatusBadge, Tabs, toMissing } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { Switch } from '../parts/switch.tsx'
import { useBosT } from './say.ts'
import './lively.css'

export interface LightSheetProps extends BosCommon {
  /** Whose look this is: the name over the sheet. */
  title?: string
}
export function LightSheet({ title, status, why, onRetry, readOnly, className }: LightSheetProps) {
  const t = useBosT(), sheet = useRef<HTMLDivElement>(null), [name, setName] = useState(''), [ticked, setTicked] = useState([true, false]), [on, setOn] = useState(true), [size, setSize] = useState('m'), [saved, setSaved] = useState(false)
  const held = { 'data-down': '' }, off = !name.trim()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('light.label')} height={420}>{() => (
      <div ref={sheet} className={['bos bos-light', className].filter(Boolean).join(' ')} role="group" aria-label={title ?? t('light.label')}>
        {title ? <h2>{title}</h2> : null}
        <section aria-label={t('light.up')}><h3>{t('light.up')}</h3>
          <div><Button disabled={readOnly}><Plus aria-hidden="true" />{t('light.add')}</Button><Button variant="outline" disabled={readOnly}>{t('light.edit')}</Button><Button variant="secondary" disabled={readOnly}>{t('light.copy')}</Button><Button variant="ghost" disabled={readOnly}>{t('light.more')}</Button><Button variant="destructive" disabled={readOnly}>{t('light.remove')}</Button></div>
          <div aria-hidden="true" inert><Button {...held}>{t('light.held')}</Button><Button variant="outline" {...held}>{t('light.held')}</Button><Button disabled>{t('light.off')}</Button><Button variant="outline" disabled>{t('light.off')}</Button></div>
        </section>
        <section aria-label={t('light.in')}><h3>{t('light.in')}</h3>
          <Field label={t('light.phone')}>{(control) => <Input {...control} type="tel" defaultValue="020 7946 0018" readOnly={readOnly} />}</Field>
          <Field label={t('light.mail')} error={t('light.mailWrong')}>{(control) => <Input {...control} type="email" defaultValue="ines@common" readOnly={readOnly} />}</Field>
        </section>
        <section aria-label={t('light.pick')}><h3>{t('light.pick')}</h3>
          <Checkbox label={t('light.some')} some={ticked[0] !== ticked[1]} checked={ticked[0]! && ticked[1]!} disabled={readOnly} onCheckedChange={(now) => setTicked([now, now])} />
          {(['light.receipt', 'light.news'] as const).map((key, n) => <Checkbox key={key} className="bos-light-in" label={t(key)} checked={ticked[n]} disabled={readOnly} onCheckedChange={(now) => setTicked(ticked.map((was, at) => (at === n ? now : was)))} />)}
          <div className="bos-light-switch"><span>{t('light.open')}</span><Switch checked={on} onCheckedChange={setOn} label={t('light.open')} disabled={readOnly} /></div>
          <SegmentedControl label={t('light.size')} value={size} onValueChange={setSize} options={[{ value: 's', label: 'S' }, { value: 'm', label: 'M' }, { value: 'l', label: 'L' }]} />
        </section>
        <section data-raised="" className="bos-light-over" aria-label={t('light.over')}><h3>{t('light.over')}</h3>
          <Tabs label={t('light.over')} defaultValue="open" items={[{ value: 'open', label: t('light.tabOpen'), count: 3 }, { value: 'done', label: t('light.tabDone') }]} />
          <p><StatusBadge tone="ok">{t('light.paid')}</StatusBadge><StatusBadge tone="warn">{t('light.waits')}</StatusBadge><StatusBadge tone="crit">{t('light.late')}</StatusBadge></p>
        </section>
        {readOnly ? null : <form data-need="name" aria-label={t('light.wait')} onSubmit={(event) => { event.preventDefault(); if (off) toMissing('name', sheet.current ?? undefined); else setSaved(true) }}><h3>{t('light.wait')}</h3>
          <Field label={t('light.name')}>{(control) => <Input {...control} value={name} autoComplete="off" onChange={(event) => { setName(event.target.value); setSaved(false) }} />}</Field>
          <p role="status">{off ? t('light.why') : saved ? t('light.saved') : ''}</p>
          <Button type="submit" {...(off ? { 'aria-disabled': true, 'data-off': '' } : {})}>{t('light.save')}</Button>
        </form>}
      </div>
    )}</BosFrame>
  )
}
