// origin: a partner's screen, taken over as code and set on the box. Is a supplier's line the same product as one of ours? How sure it is and why, what differs in
// one line, the two sides beside each other, and at the foot the answers: yes, another one, a new one, or no with what was wrong.
import { useState } from 'react'
import { Unlink, UsersRound, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, MoreMenu } from '@siso-blocks/bos/desk'
import { go } from '../base/words.ts'
import { CHIPS, chipOf, type Chip, type How } from './match/score.ts'
import { Pick } from './pick.tsx'
import { fill, useT, type T } from './say.ts'
import { Differs, Sides, pointsOf } from './sides.tsx'
import { MoreDoubts, doubled, useWhyT } from './why.tsx'
import { useAnswers } from './use-take.tsx'
import type { May } from './use.ts'
import type { Heap, Their, Work } from './work.ts'

export const howWords = (t: T, how: How): string => ({ barcode: t.byBarcode, model: t.byModel, code: t.byCode, name: t.byName, hand: t.byHand })[how]
export const heapWords = (t: T, heap: Heap): string => ({ sure: t.sure, look: t.look, none: t.none1, doubt: t.doubt, held: t.held })[heap]
const TONES = { sure: 'ok', look: 'warn', doubt: 'crit', none: 'quiet', held: 'ok' } as const

export function Same({ one, work, may, onDone, picking }: { one: Their; work: Work; may: May; onDone: () => void; /** Straight to the search for another one. */ picking?: boolean }) {
  const t = useT(), found = one.held && !one.gone ? one.held.row : one.found?.row, [pick, setPick] = useState(!!picking || !found), [no, setNo] = useState(false), [wrong, setWrong] = useState<Chip[]>([]), answers = useAnswers(work, onDone), w = useWhyT()
  if (may.write && (pick || !found)) return (
    <div className="flex min-w-0 flex-col gap-3">
      <Sides one={one} work={work} money={may.money} />
      {one.gone ? <p className="text-sm text-crit">{t.goneRow}</p> : null}
      <Pick one={one} work={work} onPick={(row) => answers.yes([one], row)} onNew={() => answers.create([one])} {...(found ? { onBack: () => setPick(false) } : {})} />{answers.asks}
    </div>
  )
  if (!found) return <Sides one={one} work={work} money={may.money} />
  const points = pointsOf({ one, row: found, work }), match = one.held ? { how: one.held.how, score: one.held.score } : one.found!, reason = one.found?.reason, doubt = !!one.doubts
  const says = one.heap === 'look' ? (reason?.why === 'rivals' ? fill(t.rivals, { list: [one.code, ...reason.codes ?? []].join(', ') }) : t.lookNote) : doubt && one.doubts?.some((each) => each.of === 'differs') ? t.doubtNote : ''
  // What the two sides say themselves is ticked already.
  const refuse = () => { setWrong([...new Set(points.flatMap((each) => (each.is === 'differs' ? chipOf(each) ?? [] : [])))]); setNo(true) }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="grid gap-1">
        <span className="ws-sup-sure"><b data-tone={TONES[one.heap]}>{heapWords(t, one.heap)}</b><span>{match.score === undefined || match.how !== 'name' ? howWords(t, match.how) : fill(t.byScore, { how: howWords(t, match.how), n: match.score })}</span></span>
        {says ? <p className="text-sm text-muted-foreground">{says}</p> : null}
        {doubt ? <MoreDoubts one={one} /> : null}
        <Differs points={points} />
      </div>
      <Sides one={one} row={found} work={work} money={may.money} />
      {!may.write ? null : no ? (
        <section className="ws-sup-no" aria-label={t.wrongWhat}>
          <h3 className="text-sm font-medium">{t.wrongWhat}</h3>
          <Chips label={t.wrongWhat} multi value={wrong} onValueChange={(to) => setWrong(to as Chip[])} options={CHIPS.map((value) => ({ value, label: { colour: t.chipColour, size: t.chipSize, kind: t.chipKind, model: t.chipModel, brand: t.chipBrand }[value] }))} />
          <p className="text-xs text-muted-foreground">{t.wrongHint}</p>
          <ActionFoot stick><Button variant="ghost" onClick={() => setNo(false)}>{t.cancel}</Button><Button onClick={() => answers.no(one, found, wrong)}>{t.refuseDo}</Button></ActionFoot>
        </section>
      ) : (
        <ActionFoot stick>
          <MoreMenu label={fill(t.moreFor, { n: one.code })} items={[{ id: 'who', label: t.seeAll, icon: <UsersRound aria-hidden="true" />, onSelect: () => go('supply', 'at', one.held ? one.held.row : one.key) }, one.held && doubt ? null : one.held ? { id: 'no', label: t.undo, icon: <Unlink aria-hidden="true" />, separated: true, onSelect: () => answers.no(one, found) } : { id: 'no', label: t.refuse, icon: <X aria-hidden="true" />, separated: true, onSelect: refuse }]} />
          <Button variant="outline" onClick={() => setPick(true)}>{t.other}</Button>
          {one.held ? doubt ? <><Button variant={doubled(one) ? 'default' : 'outline'} onClick={() => answers.part([one])}>{w.part}</Button>{doubled(one) ? null : <Button onClick={() => answers.right([one])}>{t.isRight}</Button>}</> : null : <><Button variant="outline" onClick={() => answers.create([one])}>{t.make}</Button><Button onClick={() => answers.yes([one])}>{t.take}</Button></>}
        </ActionFoot>
      )}
      {answers.asks}
    </div>
  )
}
