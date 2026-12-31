// origin: siso build. A table or a screen of a ready-made business, to look through before any of it is yours.
import { use, type ReactNode } from 'react'
import { worn } from '@siso-blocks/bos'
import { BoxContext, useBox } from '../base/box.ts'
import { to } from '../base/words.ts'
import { foresee } from '../hands/foresee.ts'
import { standing } from './open.ts'
import { ReadyBar } from './ready.tsx'

export default function ReadyLook({ id, children }: { id: string; children: ReactNode }) {
  const box = useBox(), on = foresee(box, use(standing(box, id)))
  return <div className="ws-try" {...worn(on.one('house', 'house')!.look)}><BoxContext value={on}>{children}</BoxContext><ReadyBar id={id} back={to('begin', id)} /></div>
}
