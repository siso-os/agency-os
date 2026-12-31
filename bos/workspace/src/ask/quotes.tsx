// origin: siso build. What the handbook says about it, in its own words (`quoted.ts`): the lines themselves, and under each page one quiet line with its name and
// when somebody last looked at it.
import { BookOpenText } from 'lucide-react'
import { useAll, useBox, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { to } from '../base/kind.ts'
import { when } from '../base/words.ts'
import { isDue, lookEvery, stillRight } from '../docs/keeper.ts'
import { quotesOf } from './quoted.ts'
import { ShowGuide } from '../ways/index.ts'
import { useAskWords } from './say.ts'

export function Quotes({ all }: { all: readonly { doc: string; block: string }[] }) {
  const box = useBox(), t = useAskWords(), me = useMe(); useAll('doc'); useAll('role')
  const pages = quotesOf(box, all)
  if (!pages.length) return <p className="ask-quiet">{t.pageGone}</p>
  return <div className="ask-quotes">{pages.map(({ doc, quotes }) => <article key={doc.id}>
    {quotes.map(({ is: List, lines }) => { const link = (one: { id?: string; text: string }) => <a href={to('docs', doc.id, 'block', one.id!)}>{one.text}</a>; return <blockquote key={lines[0]!.id}>{List === 'p' ? <q>{link(lines[0]!)}</q> : <List>{lines.map((one) => <li key={one.id}>{link(one)}</li>)}</List>}</blockquote> })}
    <ShowGuide doc={doc} />
    <p><BookOpenText aria-hidden="true" /><a href={to('docs', doc.id)}>{doc.title}</a><small data-due={isDue(doc) || undefined}>{isDue(doc) ? `${t.due} · ` : ''}{doc.look ? t.checked.replace('{when}', when(doc.look.at)) : t.unchecked}</small>
      {isOwner(me) && !box.still && (!doc.look || isDue(doc)) ? <button type="button" onClick={() => (doc.look ? stillRight(box, doc) : lookEvery(box, doc, 3))}>{t.check}</button> : null}</p>
  </article>)}</div>
}
