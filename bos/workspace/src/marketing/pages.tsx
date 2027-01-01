// origin: a partner's screen, taken over as code and set on the box. The pages of ours that posts go to: each says plainly whether something sends to it
// or somebody puts posts up by hand, and can be switched off without losing what stood on it.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Field, Input, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { EmptyLine, MoreMenu, PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import type { Net } from '../base/model.ts'
import { addOutlet } from './acts.ts'
import { hourOf } from './dates.ts'
import { Mark } from './mark.tsx'
import { NETS, SPEC, stamp } from './post.ts'
import { Rules } from './rules.tsx'
import { usePostWords } from './said.ts'
import { useWires } from './use-wires.ts'

export function Pages() {
  const box = useBox(), t = usePostWords(), { toast } = useToast(), outlets = useAll('outlet'), pitches = useAll('pitch'), [net, setNet] = useState<Net>('facebook'), [name, setName] = useState(''), wires = useWires()
  const wired = (one: { net: Net; wire?: string }) => Boolean(one.wire) || (one.net === 'facebook' && wires.facebook) || (one.net === 'instagram' && wires.instagram)
  const last = (id: string) => Math.max(0, ...pitches.flatMap((one) => one.to.filter((each) => each.outlet === id && each.state === 'out').map((each) => each.at ?? 0))), used = (id: string) => pitches.some((one) => one.to.some((each) => each.outlet === id))
  return (
    <div className="ws-mk-pages">
      {outlets.length ? (
        <ul className="ws-mk-rows">{outlets.map((one) => (
          <li key={one.id}><div className="ws-mk-went"><Mark net={one.net} /><span><b>{one.name}</b><small>{SPEC[one.net].name} · {t.lastOne}: {last(one.id) ? hourOf(stamp(new Date(last(one.id)))) : t.never}</small></span>
            <StatusBadge tone={one.off ? 'quiet' : wired(one) ? 'ok' : 'warn'}>{one.off ? t.off : wired(one) ? (one.wire ? t.wired : t.metaReady) : t.notWired}</StatusBadge>
            <MoreMenu items={[{ id: 'off', label: one.off ? t.turnOn : t.turnOff, onSelect: () => { const { off, ...rest } = one; box.put('outlet', off ? rest : { ...rest, off: true }) } }, !used(one.id) && { id: 'gone', label: t.takeAway, separated: true, onSelect: () => { box.drop('outlet', one.id); toast({ type: 'success', title: t.pageGone, action: { label: t.undo, onClick: () => { box.undo() } } }) } }]} /></div></li>
        ))}</ul>
      ) : <EmptyLine>{t.noPagesWhy}</EmptyLine>}
      <form className="ws-mk-add" onSubmit={(event) => { event.preventDefault(); if (!name.trim()) return; addOutlet(box, net, name); setName('') }}>
        <PickOne plain showLabel label={t.network} value={net} onChange={(value) => setNet(value as Net)} options={NETS.map((one) => ({ value: one, label: SPEC[one].name }))} />
        <Field label={t.pageName}>{(p) => <Input {...p} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder={t.pageLike} />}</Field>
        <Button type="submit" variant="outline" disabled={!name.trim()}><Plus aria-hidden="true" />{t.addPage}</Button>
      </form>
      {outlets.some((one) => !wired(one)) ? <p className="ws-mk-small">{t.noWire}</p> : null}
      <Rules />
    </div>
  )
}
