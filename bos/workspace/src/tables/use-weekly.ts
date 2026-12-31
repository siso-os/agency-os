// origin: siso build. Keep the snapshot the author opened stable while people work and the minute turns.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { PROJECT_HEALTH } from '../base/model.ts'
import { pageOn } from '../roles/api.ts'
import { weeklyFacts } from './weekly-facts.ts'
import { canShare, messageFor, sendWeek } from './weekly-share.ts'
import { labels, projects, staff, weeklyAsks, weeklyHref, type Project } from './weekly.ts'

export function useWeek(id?: string) {
  const box = useBox(), me = useMe(), { lang } = useHouse(), now = useNow(60_000)
  const rows = useAll('row'), remarks = useAll('remark'), roles = useAll('role'), tables = useAll('table')
  const all = useMemo(() => projects(box, now), [box, now, rows, remarks, roles, tables, me])
  return { lang, t: labels[lang], now, all, project: all.find(p => p.row.id === id), allowed: staff(me), owner: isOwner(me) && !box.still, share: !!all.length && !box.still && pageOn(box, 'talk') }
}
export function useDraft(project: Project, state?: string) {
  const box = useBox(), { lang } = useHouse()
  const [draft] = useState(() => {
    const now = Date.now()
    if (!weeklyAsks(box, lang, now).some(ask => ask.href === weeklyHref(project.row.id))) return
    return { health: PROJECT_HEALTH.find(value => value === state), facts: weeklyFacts(box, project, now, lang === 'vi'), since: project.latest?.at ?? project.row.made }
  })
  return project.lead ? draft : undefined
}
export function useDelivery(all: Project[]) {
  const box = useBox(), { lang } = useHouse(), people = useAll('person'), [id, pick] = useState(''), [failed, fail] = useState(false)
  const options = people.filter(p => canShare(box, p, all)), preview = messageFor(all, lang)
  const send = () => { const message = sendWeek(box, id, preview, lang); fail(!message); return message }
  return { options, preview, id, pick, send, failed }
}
