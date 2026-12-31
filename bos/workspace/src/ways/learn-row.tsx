// origin: siso build. A course in the list of guides: how far you are.
import { Check } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import type { Doc } from '../base/model.ts'
import { fill } from '../profit/say.ts'
import { farOf } from './course.ts'
import { useLearn } from './learn-say.ts'
import { Mark, Row } from './rows.tsx'
import { isDraft } from './ways.ts'

export function CourseRow({ doc }: { doc: Doc }) {
  const box = useBox(), l = useLearn(); useAll('stay'); const far = farOf(box, box.me, doc), asks = doc.course?.asks.length ?? 0
  return <Row href={['ways', 'course', doc.id]} mark={<Mark doc={doc} />} top={doc.title} under={isDraft(doc) ? l.draft : far.is === 'new' ? asks ? fill(l.q.split('|')[asks === 1 ? 0 : 1]!, { n: asks }) : l.isNew : fill(l.of, { n: far.n, m: far.of })}
    end={isDraft(doc) ? null : far.is === 'done' ? <span className="wy-read" title={l.done}><Check aria-label={l.done} /></span> : far.is === 'on' ? <span className="ws-tag" style={TONE.info}>{l.goOn}</span> : null} />
}
