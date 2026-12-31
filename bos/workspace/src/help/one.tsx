// origin: siso build. One answer: where it hangs and what its address is as a sentence, what it says in each language, what is still missing, and whether it helped.
import { useState } from 'react'
import { ExternalLink, PencilLine, Trash2 } from 'lucide-react'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { fill } from '../base/money-say.ts'
import type { Lang } from '../base/model.ts'
import { gapsIn, type Block } from '../docs/door.ts'
import { Keep, Says } from '../base/says.tsx'
import { TypedText } from '../base/type-over.tsx'
import { go, to } from '../base/words.ts'
import { Sheet } from '../docs/sheet.tsx'
import { addLang } from './begin.ts'
import type { HelpPage } from './kinds.ts'
import { docFor, HELP, howOf, isSlug, LANGS, shelfName, shelvesOf, wrongPage, type NotReady } from './pages.ts'
import { useHelpT, type HelpT } from './words.ts'

const whySays = (t: HelpT, why: NotReady) => ({ slug: t.whySlug, taken: t.whyTaken, none: t.whyNone, only: t.whyOnly, empty: t.whyEmpty, gap: t.whyGap })[why]
const NONE = 'none'

export function Answer({ one, live }: { one: HelpPage; /** It can be read on the web from here. */ live: boolean }) {
  const box = useBox(), t = useHelpT(), { lang } = useHouse(), { toast } = useToast(), docs = useAll('doc'), shelves = shelvesOf(box), now = Date.now(), { yes, no, reads } = howOf([one], now)
  const [shown, setShown] = useState<Lang>(() => docFor(box, one, lang)?.lang ?? lang), id = one.docs[shown], doc = docs.find((each) => each.id === id && !each.bin), gaps = doc ? gapsIn(doc) : [], why = wrongPage(box, { ...one, on: true }), shelf = shelves.find((each) => each.id === one.shelf), other = docFor(box, one, shown)?.doc
  const put = (part: Partial<HelpPage>) => box.patch('helppage', one.id, { ...part, at: Date.now() })
  const slug = (typed: string) => { const next = typed.trim().toLowerCase(); if (!isSlug(next)) return toast({ type: 'error', title: t.whySlug }); if (box.all('helppage').some((each) => each.id !== one.id && each.slug === next)) return toast({ type: 'error', title: t.whyTaken }); put({ slug: next }) }
  const write = () => { const at = doc?.id ?? addLang(box, one, shown, other?.title ?? ''); go('docs', at) }
  const drop = () => { box.drop('helppage', one.id); go('help'); toast({ type: 'success', title: t.dropped, action: { label: t.back, onClick: () => { box.undo() } } }) }
  return (
    <div className="hc-one">
      <Says>{t.hangs}{' '}
        <Fill label={t.pickShelf} said={shelf ? shelfName(shelf, lang) : t.pickShelf} items={[...shelves.map((each) => ({ id: each.id, label: shelfName(each, lang) })), { id: NONE, label: t.noShelf }]} chosen={[one.shelf ?? NONE]} onPick={(next) => put({ shelf: next === NONE ? undefined : next })} />{' '}
        {t.at} {HELP}/<Keep><TypedText label={t.slug} value={one.slug} onSave={slug} />.</Keep>
      </Says>
      <div className="hc-langs" role="tablist" aria-label={t.text}>{LANGS.map((each) => <button key={each} type="button" role="tab" aria-selected={each === shown} data-none={box.one('doc', one.docs[each]) ? undefined : ''} onClick={() => setShown(each)}>{t[each]}</button>)}</div>
      {doc ? <article className="hc-text"><h2>{doc.title || '…'}</h2><Sheet blocks={doc.body as Block[]} /></article> : <p className="hc-quiet">{fill(t.notIn, { lang: t[shown] })}</p>}
      {gaps.length ? <div className="hc-gaps"><b>{t.lacks}</b><ul>{gaps.slice(0, 6).map((each) => <li key={each}>{each.slice(1, -1)}</li>)}</ul></div> : one.on && why ? <p className="hc-why" role="alert">{whySays(t, why)}</p> : null}
      <p className="hc-quiet">{reads || yes || no ? [fill(t.readN, { n: reads }), ...(yes ? [fill(t.yes, { n: yes })] : []), ...(no ? [fill(t.no, { n: no })] : [])].join(' · ') : t.saidNone}</p>
      <footer className="hc-acts">
        {one.on ? <Button variant="outline" onClick={() => { put({ on: false }); toast({ type: 'success', title: t.closed }) }}>{t.shutIt}</Button> : <Button disabled={!!why} title={why ? whySays(t, why) : undefined} onClick={() => { put({ on: true }); toast({ type: 'success', title: t.opened }) }}>{t.toAll}</Button>}
        <Button {...(gaps.length || !doc ? {} : { variant: 'outline' as const })} onClick={write}><PencilLine aria-hidden="true" />{doc ? t.inDocs : fill(t.writeIn, { lang: t[shown] })}</Button>
        {one.on && !why && live ? <a className="ws-quiet hc-see" href={`${HELP}/${one.slug}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t.see}</a> : null}
        <MoreMenu label={t.title} items={[{ id: 'drop', label: t.dropIt, icon: <Trash2 />, onSelect: drop }]} />
      </footer>
    </div>
  )
}
export const answerHref = (id: string) => to('help', id)
