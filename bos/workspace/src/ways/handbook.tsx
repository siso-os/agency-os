// The same excerpt for Ask and for questions scoped to Docs. Re-evaluate on access and page changes.
import { useMemo } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { to, when, words } from '../base/words.ts'
import { isDue, lookEvery, stillRight } from '../docs/keeper.ts'
import { ShowGuide } from './asked.tsx'
import { missingQuestions } from './missing.ts'
import { searchHandbook } from './passages.ts'

const useT = words(
  { unknown: "I don't know", never: 'Never checked', due: 'Review overdue', checked: 'Last checked', check: 'Mark checked', missing: 'Unanswered questions', write: 'Write a page', untitled: 'Untitled' },
  { unknown: 'Tôi không biết', never: 'Chưa kiểm tra', due: 'Quá hạn kiểm tra', checked: 'Kiểm tra lần cuối', check: 'Đánh dấu đã kiểm tra', missing: 'Câu hỏi chưa có lời giải', write: 'Viết trang mới', untitled: 'Chưa đặt tên' },
)
export function HandbookAnswer({ question }: { question: string }) {
  const box = useBox(), t = useT(), me = useMe(), docs = useAll('doc'), roles = useAll('role'), people = useAll('person')
  const hits = useMemo(() => searchHandbook(box, question), [box, question, docs, roles, people, me])
  if (!hits.length) return <em>{t.unknown}</em>
  return <>{hits.map(({ doc, href, quote }) => <article className="wa-told" key={href}>
    <h3><a href={href}>{doc.title || t.untitled}</a></h3>
    <q>{quote}</q>
    <ShowGuide doc={doc} />
    <small>{doc.look ? <>{isDue(doc) && <strong>{t.due} · </strong>}{t.checked} {when(doc.look.at)}</> : t.never}</small>
    {isOwner(me) && !box.still && <Button size="sm" variant="outline" onClick={() => doc.look ? stillRight(box, doc) : lookEvery(box, doc, 3)}>{t.check}</Button>}
  </article>)}</>
}

export function MissingQuestions() {
  const box = useBox(), t = useT()
  useAll('notice')
  const missing = missingQuestions(box)
  if (!missing.length) return null
  return <><h3>{t.missing}</h3><ul>{missing.map(one => <li key={one.id}><a href={to('docs', 'new')}><span><b>{one.words}</b><small>{t.write}</small></span></a></li>)}</ul></>
}
