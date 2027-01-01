// origin: siso build. Two small things many pages say: whose yes it waits for, and who somebody answers to, with the way to change it.
import { ArrowLeftRight, ChevronDown, UserRound } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Person } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { PickPerson } from '../tables/fields.tsx'
import { lineOf, stops, works } from '../base/line.ts'
import './people.css'

const useT = words(
  { waits: 'Waits for', or: 'or', to: 'Answers to', nobody: 'Nobody', now: 'now answers to', undo: 'Undo', free: 'now answers to nobody', cover: 'Who covers?', covered: 'Covered by' },
  { waits: 'Chờ', or: 'hoặc', to: 'Cấp trên', nobody: 'Không ai', now: 'từ giờ có cấp trên là', undo: 'Hoàn tác', free: 'từ giờ không có cấp trên', cover: 'Ai thay?', covered: 'Người thay' },
)
/** Who says yes to things while somebody is away. */
export function CoverPick({ who, value, onPick }: { who: string; value: string | undefined; onPick: (id: string | undefined) => void }) {
  const t = useT(), one = usePeople().get(value ?? '')
  return <Pop label={t.cover} trigger={<button type="button" className="ws-boss-line">{one ? <Face name={one.name} src={one.photo} size={26} /> : <UserRound aria-hidden="true" />}<span>{one ? <>{t.covered} <b>{one.name}</b></> : t.cover}</span><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickPerson label={t.cover} chosen={value ? [value] : []} only={(person) => works(person) && person.id !== who} onPick={(id) => { onPick(id === value ? undefined : id); close() }} />}</Pop>
}
/** What they are called: as they asked, else out of their name (`base/called.ts`). */
export const firstName = (one: Person | undefined, lang?: Parameters<typeof called>[1]) => called(one, lang) || '?'
export function WaitsFor({ who, size = 22 }: { who: string[]; size?: number }) {
  const t = useT(), { lang } = useHouse(), people = usePeople(), found = who.map((id) => people.get(id)).filter((one) => !!one).slice(0, 3)
  return <span className="ws-waits-for">{found.map((one) => <Face key={one.id} name={one.name} src={one.photo} size={size} />)}<span>{t.waits} {found.map((one) => firstName(one, lang)).join(` ${t.or} `)}</span></span>
}
/** Puts somebody under somebody else, and says so with a way back. */
export function useSetBoss() {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast()
  return (who: string, boss: string | undefined) => {
    if (box.one('person', who)?.boss === boss) return
    box.patch('person', who, { boss })
    const one = box.one('person', who), to = box.one('person', boss)
    toast({ type: 'success', title: to ? `${firstName(one, lang)} ${t.now} ${firstName(to, lang)}` : `${firstName(one, lang)} ${t.free}`, action: { label: t.undo, onClick: () => { box.undo() } } })
  }
}
/** Everybody this one may be put under by whoever is looking. */
export function PickBoss({ person, onDone }: { person: Person; onDone: () => void }) {
  const box = useBox(), t = useT(), set = useSetBoss(), people = useAll('person').filter((one) => !one.agent && !stops(box, box.me, person.id, one.id)), free = person.boss && !stops(box, box.me, person.id, undefined)
  return <PickList label={t.to} chosen={person.boss ? [person.boss] : []} onPick={(id) => { set(person.id, id || undefined); onDone() }} items={[...people.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Face name={one.name} src={one.photo} size={26} /> })), ...(free ? [{ id: '', label: t.nobody, mark: <UserRound aria-hidden="true" /> }] : [])]} />
}
export function mayMove(box: Parameters<typeof stops>[0] & { me: string }, who: string) { return stops(box, box.me, who, undefined) !== 'rights' || box.all('person').some((one) => !stops(box, box.me, who, one.id)) }
/** "Answers to" with a face; a button when it may be changed. */
export function BossLine({ person, size = 26 }: { person: Person; size?: number }) {
  const box = useBox(), t = useT(), people = usePeople(), boss = people.get(lineOf(useAll('person')).boss.get(person.id) ?? ''), inside = <>{boss ? <Face name={boss.name} src={boss.photo} size={size} /> : null}<span>{t.to} <b>{boss?.name ?? t.nobody}</b></span></>
  return mayMove(box, person.id) ? <Pop label={t.to} trigger={<button type="button" className="ws-boss-line">{inside}<ChevronDown aria-hidden="true" /></button>}>{(close) => <PickBoss person={person} onDone={close} />}</Pop> : <span className="ws-boss-line">{inside}</span>
}
/** Whoever is above, as a face to press: to go there, or to put somebody else there. */
export function BossFace({ person }: { person: Person }) {
  const box = useBox(), t = useT(), boss = usePeople().get(lineOf(useAll('person')).boss.get(person.id) ?? ''), free = mayMove(box, person.id)
  return <span className="ws-boss-of">{boss ? <a href={to('people', boss.id)}><Face name={boss.name} src={boss.photo} size={28} /><span>{boss.name}</span></a> : <span><UserRound aria-hidden="true" />{t.nobody}</span>}{free ? <Pop label={t.to} trigger={<button type="button" className="ws-quiet" aria-label={t.to}><ArrowLeftRight aria-hidden="true" /></button>}>{(close) => <PickBoss person={person} onDone={close} />}</Pop> : null}</span>
}
