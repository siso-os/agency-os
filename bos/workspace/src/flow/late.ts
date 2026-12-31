// A reminder is an event on this attempt. The clock and a person's press share the same server turn.
import type { Box } from '../base/box.ts'
import { works } from '../base/line.ts'
import { newId, type Case, type CaseDeed } from '../base/model.ts'
import { peopleFor, standOf, waitsFor, whoseMove } from './run.ts'

export function lateSteps(box: Box, now: number, sees: (id: string, one: Case) => boolean) {
  const vi = box.one('house','house')?.lang === 'vi'
  let count = 0
  for (const one of box.all('case')) {
    if (!one.steps.some(step=>step.late)) continue
    const changes: CaseDeed[] = []
    box.quietly(() => {
      for (const turn of standOf(one).open) {
        const { step, due, stage, n:attempt } = turn, rule = step.late
        if (!rule || due === undefined || now < due + rule.after * 60_000) continue
        if (one.trail.some(d=>d.did==='late' && d.step===step.id && d.attempt===attempt)) continue
        const active = (id?:string): id is string => {
          const person = box.one('person',id)
          return !!id && !!person && works(person) && sees(id,one)
        }
        const waits = waitsFor(box,one,turn)
        const move = whoseMove(box,one,turn)
        const holder = turn.holds && waits.includes(turn.holds) ? turn.holds : move
        const notify = rule.tell === 'holder' ? (step.yes ? waits : [holder])
          : peopleFor(box,one,{...step,who:[rule.tell]})
        // A reminder never confers approval rights or assigns work to somebody who cannot open it.
        const to = !step.yes && active(rule.takeover) && rule.takeover !== turn.holds ? rule.takeover : undefined
        const recipients = new Set([...notify, to, ...(to ? [holder] : [])].filter(active))
        if (!recipients.size) continue
        const event: CaseDeed = { id:newId(), did:'late', by:'clock', at:now, step:step.id, stage, attempt, ...(to && {to,from:turn.holds}) }
        changes.push(event)
        for (const id of recipients) {
          const words = id === to
            ? vi ? 'Đã đến lượt bạn tiếp nhận bước quá hạn.' : 'A late step has been handed to you.'
            : vi ? 'Một bước trong hồ sơ đã quá hạn.' : 'A case step is overdue.'
          box.put('notice',{ id:newId(), by:event.by, to:id, at:now, words, on:{of:'case',id:one.id} })
        }
      }
      if (changes.length) box.patch('case',one.id,{ trail:[...one.trail,...changes], at:now })
    })
    count += changes.length
  }
  return count
}
