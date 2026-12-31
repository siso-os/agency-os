// origin: siso build. What hiring asks of whoever looks after a job: somebody applied and waits for a word.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import { isOwner } from '../base/line.ts'
import type { Ask } from '../modules.tsx'
import { hiringNow } from './jobs.ts'

export function asksOf(box: Box, lang: Lang): Ask[] {
  const me = box.one('person', box.me), now = Date.now(), vi = lang === 'vi'; if (!me || me.agent) return []
  // An owner may read of everybody; asked is whoever looks after the job.
  const jobs = box.all('opening').filter((one) => !one.shut && (one.lead === me.id || !!one.team?.includes(me.id))).flatMap((one): Ask[] => {
    const own = box.all('hopeful').filter((each) => each.opening === one.id), { waits: n, late, going } = hiringNow([one], own, now); if (!n) return []
    const at = Math.min(...going.map((each) => each.at))
    return [{ id: `hiring ${one.id}`, at, title: vi ? `${n} người ứng tuyển ${one.title} đang chờ` : n === 1 ? `Somebody who applied as ${one.title} waits for a word` : `${n} people who applied as ${one.title} wait for a word`, line: late ? (vi ? `${late} người chờ hơn 5 ngày` : `${late} for more than 5 days`) : vi ? 'Hồ sơ mới' : 'New', href: to('hiring', one.id) }]
  })  // A yes of somebody who may not let anybody in themselves waits for an owner.
  return isOwner(me) ? [...jobs, ...box.all('hopeful').flatMap((one): Ask[] => (one.end?.is === 'yes' && !one.person ? [{ id: `hire ${one.id}`, at: one.end.at, title: vi ? `Nhận ${one.name} vào làm ${box.one('opening', one.opening)?.title ?? ''}` : `Let ${one.name} in as ${box.one('opening', one.opening)?.title ?? ''}`, line: vi ? `${box.one('person', one.end.by)?.name ?? ''} đã đồng ý` : `${box.one('person', one.end.by)?.name ?? ''} said yes`, href: to('hiring', 'who', one.id) }] : []))] : jobs
}
