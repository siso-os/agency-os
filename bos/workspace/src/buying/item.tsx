// origin: siso build. A line of a purchase as every page of buying draws it: the picture of the thing, its name, what tells it from the next, and at the
// right what it comes to. `children` is what is typed on it.
import type { ReactNode } from 'react'
import { useBox } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { BuyLine } from '../base/model.ts'
import { codeOf, pictureOf } from './find.ts'

export const Items = ({ label, children }: { label: string; children: ReactNode }) => <ul className="ws-buy-items" aria-label={label}>{children}</ul>
export function Item({ line, says, value, more, out, children }: { line: Pick<BuyLine, 'stock' | 'words' | 'colour' | 'supplierCode'>; /** After its code. */ says?: string; value?: ReactNode; /** One more quiet line. */ more?: string; /** It is not on it any more. */ out?: boolean; children?: ReactNode }) {
  const box = useBox()
  return <li data-out={out || undefined}><div><Two picture={pictureOf(box, line.stock)} top={line.words} under={<span translate="no" className="notranslate">{[codeOf(box, line.stock), line.supplierCode, line.colour, says].filter(Boolean).join(' · ')}</span>} />{value === undefined ? null : <b>{value}</b>}</div>{more ? <small>{more}</small> : null}{children ? <div className="ws-buy-typed">{children}</div> : null}</li>
}
