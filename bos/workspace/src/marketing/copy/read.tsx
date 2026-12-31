// origin: a partner's screen, taken over as code and set on the box. Words that wait for a yes, the oldest first: the product large, its new words beside it,
// what a machine found in them. A yes puts them on the product; a no says why and keeps the text.
import { ListEnd } from '../../base/work-ends.tsx'
import { useMemo, useState } from 'react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog, useSideBySide } from '@siso-blocks/bos/desk'
import { useBox, useMe, usePeople } from '../../base/box.ts'
import { hrefOf } from '../../base/links.ts'
import type { Copy } from '../../base/model.ts'
import { go } from '../../base/words.ts'
import { hourOf } from '../dates.ts'
import type { Good } from '../../till/goods.ts'
import { stamp } from '../post.ts'
import { fill } from '../said.ts'
import { useCopyWords } from './said.ts'
import { changeCopy, mayFill, noCopy, yesAll, yesCopy } from './acts.ts'
import { foundIn, placeOf, reviewedCopy } from './batch.ts'
import { passes, type Draft } from './check.ts'
import { Beside, Fields, Finds } from './parts.tsx'
import { Large, Side } from './side.tsx'

export function Read({ asks, goods, others, picked, may }: { picked?: string; asks: Copy[]; goods: Good[]; others: Parameters<typeof foundIn>[2]; may: boolean }) {
  const t = useCopyWords(), box = useBox(), me = useMe(), people = usePeople(), beside = useSideBySide(), { toast } = useToast(), [no, setNo] = useState(false), [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const rows = useMemo(() => asks.map((one) => ({ one, at: placeOf(box, one.good)!, found: foundIn(box, one, others), picture: goods.find((good) => good.id === one.good)?.picture })), [box, asks, others, goods]), open = rows.find(({ one }) => one.id === picked) ?? (beside ? rows[0] : undefined), clean = rows.filter(({ one, found }) => !found.length && mayFill(box, me, one.good)).map(({ one }) => one.id)
  if (!rows.length) return <ListEnd place="copy" state={may && reviewedCopy(box, me.id) ? 'done' : 'new'} line={t.noneCheck} action={<button type="button" onClick={() => go('words')}>{t.todo}</button>} />
  const pick = (id?: string) => go('words', 'check', id), drop = (id: string) => setDrafts(({ [id]: _, ...rest }) => rest), undo = { label: t.undo, onClick: () => { box.undo() } }, fits = !!open && may && mayFill(box, me, open.one.good), draft = open && drafts[open.one.id], ready = !!open && fits && !draft && passes(open.found)
  const next = () => { const n = rows.findIndex((one) => one === open), to = rows[n + 1] ?? rows[n - 1]; pick(beside ? to?.one.id : undefined) }
  const yes = () => { if (!open || !ready || yesCopy(box, open.one.id)) return; next(); toast({ type: 'success', title: fill(t.yesSaid, { name: open.at.name }), action: undo }) }
  return <>
    <Side label={t.check} open={open?.one.id} picked={!!picked && !!open} onPick={pick} keys={{ y: yes, n: () => { if (fits && !draft) setNo(true) } }}
      lines={rows.map(({ one, at, found, picture }) => ({ id: one.id, name: at.name, hint: passes(found) ? found.length ? t.minds : t.clean : t.stops, wrong: !passes(found), ...(picture ? { picture } : {}) }))}
      after={may && clean.length > 1 ? <Button variant="outline" onClick={() => { const n = yesAll(box, clean); pick(); toast({ type: 'success', title: fill(t.yesAllSaid, { n }), action: undo }) }}>{fill(t.yesAll, { n: clean.length })}</Button> : null}>
      {open ? <Large id={open.one.id} name={open.at.name} picture={open.picture} says={<>{fill(t.wroteBy, { who: people.get(open.one.by)?.name ?? '', when: hourOf(stamp(new Date(open.one.at))) })} <a href={hrefOf(box, { of: 'row', id: open.one.good })}>{t.open}</a></>}>
        {draft ? <Fields at={open.at} draft={draft} set={(next) => setDrafts((all) => ({ ...all, [open.one.id]: next }))} /> : <Beside at={open.at} draft={open.one} />}
        <Finds found={draft ? foundIn(box, { good: open.one.good, ...draft }, others) : open.found} />
        {!fits ? <p className="ws-mk-small">{t.mayNot}</p> : draft ? <div className="ws-mk-says1"><Button onClick={() => { changeCopy(box, open.one.id, draft); drop(open.one.id) }}>{t.keep}</Button><Button variant="outline" onClick={() => drop(open.one.id)}>{t.cancel}</Button></div>
          : <div className="ws-mk-says1"><Button disabled={!ready} onClick={yes}>{t.yes}</Button><Button variant="outline" onClick={() => setNo(true)}>{t.no}</Button><Button variant="ghost" onClick={() => setDrafts((all) => ({ ...all, [open.one.id]: { words: open.one.words, facts: open.one.facts ?? {}, ...(open.one.seo ? { seo: open.one.seo } : {}) } }))}>{t.change}</Button></div>}
      </Large> : null}
    </Side>
    {open ? <ConfirmDialog open={no} onOpenChange={setNo} variant="danger" reason="required" title={t.noTitle} confirmLabel={t.no} onConfirm={(why) => { noCopy(box, open.one.id, why ?? ''); next(); toast({ type: 'success', title: fill(t.noSaid, { name: open.at.name }), action: undo }) }} /> : null}
  </>
}
