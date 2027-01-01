// origin: a partner's screen, taken over as code and set on the box.
// The words for a customer, ready to be sent: read them, change them for this once, copy them in one tap. The button keeps its width whatever it says.
import { isFar } from '../base/far.ts'
import { useState } from 'react'
import { Button, SegmentedControl, Textarea } from '@siso-blocks/bos/ui'
import { TurnIcon } from '../base/art.tsx'
import { useHouse } from '../base/box.ts'
import type { Thing } from './list.ts'
import { messageFor } from './say.ts'
import { useThingT } from './thing-words.ts'
import { useMoment } from './use.ts'
import { useT } from './words.ts'

export function CopyBox({ title, text, note, rows, children }: { title: string; text: string; note?: string; rows?: number; children?: React.ReactNode }) {
  const t = useT(), h = useThingT(), [mine, setMine] = useState<{ of: string; says: string }>(), [said, tell] = useMoment(), says = mine?.of === text ? mine.says : text
  const copy = async (box: HTMLTextAreaElement | null | undefined) => { try { await navigator.clipboard.writeText(says); tell('ok') } catch { box?.select(); tell('no') } }
  return (
    <section className="gd-send" aria-label={title}>
      <div><h3>{title}</h3><Button variant="outline" data-said={said || undefined} onClick={(event) => void copy(event.currentTarget.closest('section')?.querySelector('textarea'))}><TurnIcon from="copy" to="done" on={said === 'ok'} size={16} tone="plain" />{said === 'ok' ? t.copied : h.copy}</Button></div>
      {children}
      <Textarea aria-label={title} rows={rows ?? Math.min(8, Math.max(3, says.split('\n').length))} value={says} onChange={(event) => setMine({ of: text, says: event.target.value })} />
      <p role="status" data-wrong={said === 'no' || undefined}>{said === 'no' ? t.notCopied : note}</p>
    </section>
  )
}
export function Send({ one }: { one: Thing }) {
  const h = useThingT(), house = useHouse(), [channel, setChannel] = useState('price'), prices = one.prices.filter((each) => each.cents !== undefined)
  const text = messageFor(one, { facts: h.factsAre, brand: h.brand, ask: h.askUs, left: h.left, none: h.none }, { channel, own: one.currency === house.currency })
  return <CopyBox title={h.copyFor} text={text} note={one.price === undefined ? h.noPrice : one.words ? undefined : isFar(one.row, one.table.sell?.words) ? h.wordsNotRead : h.noWords}>{prices.length > 1 ? <SegmentedControl label={h.at} value={channel} onValueChange={setChannel} options={prices.map((each) => ({ value: each.id, label: each.name }))} /> : null}</CopyBox>
}
