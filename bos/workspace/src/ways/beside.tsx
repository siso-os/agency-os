// origin: a partner's rule, on the page itself: whoever only reads it may propose a change, and one that waits is said to everybody who reads it.
import { GraduationCap, PencilLine } from 'lucide-react'
import { useAll, usePeople } from '../base/box.ts'
import type { Doc } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { AskSet } from './ask-set.tsx'
import { useLearn } from './learn-say.ts'
import { useT } from './say.ts'
import { isDraft, openOn } from './ways.ts'

export function Beside({ doc, may }: { doc: Doc; may: boolean }) {
  const t = useT(), l = useLearn(), people = usePeople(), open = openOn(useAll('amend'), doc.id); if (doc.bin || doc.shelf || doc.way === undefined) return null; if (doc.course) return <a className="ws-do" href={to('ways', 'course', doc.id)}><GraduationCap aria-hidden="true" /><span>{l.open}</span></a>; if (may && !open) return <AskSet doc={doc} />; if (isDraft(doc)) return null
  return open ? <p className="ws-band" data-calm=""><PencilLine aria-hidden="true" /><span>{fill(t.waitsBy, { who: people.get(open.by)?.name ?? '?' })}</span><a href={to('ways', 'see', open.id)}>{t.look}</a></p> : <button type="button" className="ws-quiet" onClick={() => go('ways', 'change', doc.id)}><PencilLine aria-hidden="true" />{t.suggest}</button>
}
