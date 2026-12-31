// origin: siso build. Everyone who works here, and one person's own page: their cover, their hours, what they are on, their badges.
import { Backdrop, Directory, ProfilePage, badgesOf, autoBackdrop, type PersonRef, type ProfilePerson } from '@siso-blocks/bos'
import { dayAt, hoursAgo, type Person } from '../business.ts'
import { useDesk, type Desk } from '../desk.tsx'

const ref = (desk: Desk, one: Person, i: number): PersonRef => ({
  id: one.id, name: one.name, role: one.role, team: one.team, place: one.place, timeZone: desk.b.zone, avatar: desk.photo(one.id), hours: { start: one.hours?.[0] ?? 9, end: one.hours?.[1] ?? 18, days: [1, 2, 3, 4, 5] },
  presence: (['online', 'online', 'away', 'online', 'off'] as const)[i % 5], now: desk.recs.find((r) => r.by === one.id)?.title, onOpen: () => desk.go(`team/${one.id}`), onMessage: () => desk.say(one.name),
})
export function Team({ id }: { id?: string }) {
  const desk = useDesk(), { b, t } = desk, one = b.people.find((who) => who.id === id)
  if (!one) return <Directory title={t.team} people={b.people.map((who, i) => ref(desk, who, i))} onOpen={(who) => desk.go(`team/${who.id}`)} />
  const today = new Date().toISOString().slice(0, 10), theirs = desk.recs.filter((r) => r.by === one.id), boss = b.people[0]!
  const person: ProfilePerson = {
    ...ref(desk, one, b.people.indexOf(one)), team: one.team, about: one.about, skills: one.skills, joinedAt: one.since ?? dayAt(-420), email: `${one.id}@${b.id}.example`,
    now: theirs[0] ? { title: theirs[0].title, progress: b.stages.find((s) => s.id === theirs[0]!.stage)?.share ?? .4, note: theirs[0].who } : undefined,
    badges: badgesOf(desk.game.lines, desk.game.plan, one.id, today).slice(0, 8).map((badge) => ({ id: badge.id, name: badge.name, shape: badge.shape, mark: badge.mark, tone: badge.tone, tier: badge.tier, locked: !badge.at, progress: Math.min(1, badge.have / badge.need) })) as ProfilePerson['badges'],
    manager: one.id === boss.id ? undefined : ref(desk, boss, 0), reports: one.id === boss.id ? b.people.slice(1).map((who, i) => ref(desk, who, i + 1)) : undefined,
    activity: theirs.slice(0, 5).map((r, i) => ({ id: r.id, title: r.title, detail: r.who, at: hoursAgo(2 + i * 7), tone: 'ok' as const })),
  }
  return <ProfilePage person={person} cover={<Backdrop preview value={one.id === boss.id ? desk.ground : autoBackdrop({ trade: b.trade, person: one.id, from: 'both' })} />} onEdit={one.id === boss.id ? () => desk.go('settings') : undefined} onMessage={one.id === boss.id ? undefined : () => desk.say(one.name)} />
}
