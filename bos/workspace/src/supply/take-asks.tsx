// origin: siso build. What the answers to a supplier's code still have to ask: whether another code takes the place of the one a thing has, and whether a line that
// lists several colours is one product or several.
import { useState } from 'react'
import { ConfirmDialog } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { Opened } from '../base/opened.tsx'
import { MakePage, useMakeT } from './making.tsx'
import type { Take } from './pairs.ts'
import { fill, useT } from './say.ts'
import type { Their, Work } from './work.ts'

export interface Held { take: Take; by: string }
/** What is being asked just now: a held code, and the lines that wait to be made. */
export const useAsking = () => {
  const [held, setHeld] = useState<Held | null>(null), [making, setMaking] = useState<readonly Their[] | null>(null)
  return { held, setHeld, making, setMaking }
}

/** `inside`: in a drawer, where it takes the place of what was there. On a page it opens as a page of its own. */
export function TakeAsks({ inside, held, onHeld, onReplace, making, work, onMaking, onMade }: { inside: boolean; held: Held | null; onHeld: (to: Held | null) => void; onReplace: (take: Take) => void; making: readonly Their[] | null; work: Work; onMaking: (to: readonly Their[] | null) => void; onMade: (made: readonly string[], matched: number) => void }) {
  const box = useBox(), t = useT(), m = useMakeT()
  const page = making ? <MakePage picked={making} work={work} onCancel={() => onMaking(null)} onDone={(made, matched) => { onMaking(null); onMade(made, matched) }} /> : null
  return <>
    <ConfirmDialog open={!!held} onOpenChange={(to) => { if (!to) onHeld(null) }} title={held ? fill(t.isHeld, { name: rowName(box, held.take.row), code: held.by }) : ''} description={held ? fill(t.heldWhy, { code: held.by }) : ''} cancelLabel={t.cancel} confirmLabel={t.replace} onConfirm={() => { if (!held) return; onHeld(null); onReplace(held.take) }} />
    {inside ? page : <Opened open={!!making} onClose={() => onMaking(null)} title={m.title}>{page}</Opened>}
  </>
}
