// origin: siso build. What a question goes by, before a word of it is read: the picture of the product it changes, the letters of whoever the paper is for,
// the face of whoever asks; and where there is nobody, the mark of the place it comes from.
import { TriangleAlert } from 'lucide-react'
import { ContactFace } from '../base/bust.tsx'
import { Who } from '../agents/face.tsx'
import { MarkOf } from '../base/marked.tsx'
import { useBox, usePeople } from '../base/box.ts'
import type { Bill, Order, Row } from '../base/model.ts'
import { Picture } from '../base/picture.tsx'
import '../goods/goods.css'
import './face.css'

export function AskFace({ id, href, by, warns, size = 40 }: { id: string; href: string; by?: string; /** Nobody asks: what they have is at stake. */ warns?: boolean; size?: number }) {
  const box = useBox(), people = usePeople(), deed = box.one('deed', id), { changes = [] } = deed ?? {}, one = changes.length === 1 ? changes[0]! : undefined, thing = one?.now ?? one?.was
  const good = (box.one('pitch', id) ?? box.one('copy', id))?.good, row = one?.of === 'row' ? (thing as Row) : good ? box.one('row', good) : undefined, face = row && box.one('table', row.table)?.sell?.picture, shown = face ? row!.values[face] : undefined, picture = Array.isArray(shown) ? shown[0] : shown
  const paper = box.one('bill', id) ?? (one?.of === 'bill' || one?.of === 'order' ? (thing as Bill | Order) : undefined), asks = by && by !== box.me ? people.get(by) : undefined
  if (warns) return <span className="ws-ask-face" data-warns="" aria-hidden="true" style={{ '--s': `${size}px` } as Record<string, string>}><TriangleAlert size={Math.round(size * .56)} /></span>
  return <span className="ws-ask-face" aria-hidden="true" style={{ '--s': `${size}px` } as Record<string, string>}>{typeof picture === 'string' && picture ? <Picture src={picture} soon /> : asks ? <Who person={asks} size={size} state={deed?.state === 'asks' ? 'asking' : undefined} /> : paper?.who ? <ContactFace name={paper.who} size={size} /> : <MarkOf href={href} size={Math.round(size * .62)} />}</span>
}
