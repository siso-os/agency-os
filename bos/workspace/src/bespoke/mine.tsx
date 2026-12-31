// origin: siso build. What somebody makes next, day by day, for the phone beside the work: the picture large, the words on it, and one button under it. The finished
// piece goes up straight from the camera.
import { Camera, Play } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { Commission } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { numbered } from '../till/said.ts'
import { daysOf, isLate } from './board.ts'
import { nextOf, step, toChange } from './piece.ts'
import { Letters, Look } from './parts.tsx'
import { noSays, useT } from './say.ts'
import { usePutUp, type Pieces } from './use.ts'

export function Mine({ who, pieces }: { who: string; pieces: Pieces }) {
  const t = useT(), days = daysOf(pieces.all, who, pieces.today), all = days.flatMap((one) => one.all), n = all.filter((one) => one.state !== 'check').length, late = all.filter((one) => isLate(one, pieces.today)).length
  if (!all.length) return <Nothing under scene="workshop-bench" title={t.noMine} line={t.noMineLine}><Button variant="outline" onClick={() => go('bespoke')}>{t.board}</Button></Nothing>
  return (
    <div className="ws-bsp-page">
      <Top apart figure={numbered(n)} says={n === 1 ? t.nextOne : t.next} parts={late ? [{ id: 'late', sum: late, shown: numbered(late), says: t.late, tone: 'crit' }] : []} />
      {days.map((one) => <section key={one.day} className="ws-bsp-day"><h2>{!one.day ? t.noDayYet : one.day === pieces.today ? t.dueToday : day(one.day)}</h2>{one.all.map((each) => <Work key={each.id} one={each} today={pieces.today} />)}</section>)}
    </div>
  )
}
function Work({ one, today }: { one: Commission; today: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), putUp = usePutUp(one), next = nextOf(box, one), left = toChange(one)
  const put = async (files: FileList | null) => { const got = await putUp.put(files); if (got && got !== 'done') toast({ type: 'error', title: got === 'big' ? t.tooBig : got === 'off' ? t.notKept : t.notRead }) }
  const start = () => { const stop = step(box, one.id, 'making'); if (stop) toast({ type: 'error', title: noSays(lang, stop) }) }
  return (
    <article className="ws-bsp-work">
      <a href={to('bespoke', one.id)}><Look one={one} className="ws-bsp-big" /><h3>{one.title}<small>{one.who}{isLate(one, today) ? <em>{fill(t.dueLate, { d: day(one.day!) })}</em> : null}</small></h3></a>
      <p>{one.words}</p>
      {one.exact ? <Letters words={one.exact} /> : null}
      {one.avoid ? <p className="ws-bsp-not"><b>{t.not}:</b> {one.avoid}</p> : null}
      {left.length ? <ul>{left.map((each) => <li key={each.id}>{each.words}</li>)}</ul> : null}
      {next === 'start' ? <Button onClick={start}><Play aria-hidden="true" />{t.start}</Button>
        : next === 'show' ? <><Button disabled={putUp.busy} onClick={putUp.ask}><Camera aria-hidden="true" />{putUp.busy ? t.sending : one.tries.length ? t.showAgain : t.show}</Button><input ref={putUp.input} type="file" className="sr-only" accept="image/*,video/*" tabIndex={-1} aria-label={t.show} onChange={(event) => { void put(event.target.files); event.target.value = '' }} /></>
        : <p className="ws-bsp-hint">{next === 'pay' ? t.waitsPay : t.waitsLook}</p>}
    </article>
  )
}
