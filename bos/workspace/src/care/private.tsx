// origin: siso build. The sealed list: covered until it is pressed, read by the person and the one who keeps it. Beside it a place to try and get past it, which
// lights up every letter that gave it away.
import { useMemo, useState } from 'react'
import { AtSign, Car, ChevronDown, House, KeyRound, MapPin, Phone, GraduationCap, UserRound, UsersRound, X, type LucideIcon } from 'lucide-react'
import { Button, Input } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type Guard, type SealedSort } from '../base/model.ts'
import { count } from '../base/words.ts'
import { lastLook, nameOfSort } from './last.ts'
import { mayTake } from './may.ts'
import { slipped, SORTS } from './private.ts'
import { keepsHouse, keeperOf } from './who.ts'
import { listed, put, useT, type T } from './words.ts'

const ICON: Record<SealedSort, LucideIcon> = { street: MapPin, name: UserRound, family: UsersRound, school: GraduationCap, car: Car, number: Phone, account: AtSign, other: KeyRound }
export function Private() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), people = usePeople(), all = useAll('guard'), keeper = people.get(keeperOf(box) ?? ''), own = all.find((one) => one.id === me.id), rest = all.filter((one) => one.id !== me.id && one.id !== 'house'), keeps = keepsHouse(box, me)
  return (
    <div className="ca-cols">
      <div className="ca-main">
        <section><header className="ca-top"><h2>{t.yours}</h2><p>{keeper && keeper.id !== me.id ? put(t.yoursLine, { keeper: called(keeper) }) : t.yoursAlone}</p></header><Sealed id={me.id} list={own} first /></section>
        {keeps ? <Fold title={t.house} many={all.find((one) => one.id === 'house')?.things.length ?? 0} icon={<span className="ca-badge" aria-hidden="true"><House /></span>} line={house.name}><Sealed id="house" list={all.find((one) => one.id === 'house')} /></Fold> : null}
        {rest.length ? <section className="ca-others"><h3>{t.others}</h3>{rest.map((one) => <Fold key={one.id} title={people.get(one.id)?.name ?? '…'} many={one.things.length} icon={<Who person={people.get(one.id)} size={40} />}><Sealed id={one.id} list={one} /></Fold>)}</section> : null}
      </div>
      <aside className="ca-side"><Try /></aside>
    </div>
  )
}
function Fold({ title, line, many, icon, children }: { title: string; line?: string; many: number; icon: React.ReactNode; children: React.ReactNode }) {
  const t = useT()
  return <details className="ca-fold"><summary>{icon}<span><b>{title}</b><small>{[line, count(many, t.things)].filter(Boolean).join(', ')}</small></span><ChevronDown aria-hidden="true" /></summary>{children}</details>
}
function Sealed({ id, list, first }: { id: string; list: Guard | undefined; first?: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [open, setOpen] = useState<string>(), [sort, setSort] = useState<SealedSort>('street'), [text, setText] = useState(''), [said, setSaid] = useState<{ words: string; no?: boolean }>(), things = list?.things ?? []
  const take = (event: React.FormEvent) => {
    event.preventDefault(); if (!text.trim()) return
    const got = mayTake(box, sort, text, id); if ('no' in got) return setSaid({ words: put(t[`no_${got.no}` as keyof T], { with: got.with ?? '' }), no: true })
    box.quietly(() => box.put('guard', { ...(list ?? { id, by: box.me, at: Date.now() }), things: [...things, { id: newId(), ...got.thing, by: box.me, at: Date.now() }] })); setText(''); setSaid({ words: got.thing.whole ? `${t.isIn} ${t.whole}` : t.isIn })
  }
  return <div className="ca-sealed">
    {things.length ? <ul className="ca-rows">{things.map((one) => { const Icon = ICON[one.sort], shown = open === one.id, name = nameOfSort(one.sort, lang); return <li key={one.id}><button type="button" className="ca-thing" aria-expanded={shown} aria-label={`${name}: ${shown ? t.hide : t.look}`} onClick={() => setOpen(shown ? undefined : one.id)}><Icon aria-hidden="true" /><span><b>{name}</b>{shown ? <span>{one.text}</span> : <span className="ca-cover" aria-hidden="true" style={{ '--n': Math.min(18, 8 + (one.id.length % 9)) } as Record<string, number>} />}</span><small>{shown ? t.hide : t.look}</small></button><button type="button" className="ws-tool" aria-label={`${t.out}: ${name}`} title={t.out} onClick={() => box.patch('guard', id, { things: things.filter((each) => each.id !== one.id) })}><X aria-hidden="true" /></button></li> })}</ul> : <p className="ca-small">{t.none} {first ? t.noneLine : ''}</p>}
    <form className="ca-put" onSubmit={take}>
      <div role="radiogroup" aria-label={t.what}>{SORTS.map((one) => <button key={one} type="button" role="radio" aria-checked={sort === one} onClick={() => { setSort(one); setSaid(undefined) }}>{nameOfSort(one, lang)}</button>)}</div>
      <div><Input aria-label={t.what} placeholder={t.what} value={text} autoComplete="off" onChange={(event) => { setText(event.target.value); setSaid(undefined) }} /><Button type="submit" variant={first ? 'default' : 'secondary'} disabled={!text.trim()}>{t.put}</Button></div>
      {said ? <p role="status" data-no={said.no || undefined}>{said.words}</p> : null}
    </form>
  </div>
}
/** Written however somebody likes: the letters that give it away light up under the hand. */
function Try() {
  const t = useT(), { lang } = useHouse(), guards = useAll('guard'), [text, setText] = useState(''), look = useMemo(() => lastLook(text, { guards, lang }), [text, guards, lang]), what = listed(look.why.map((one) => nameOfSort(one, lang)), lang)
  const known = guards.flatMap((one) => one.things), show = known.find((one) => one.sort === 'street') ?? known[0]
  const parts = useMemo(() => { const out: { words: string; lit?: 'sure' | 'near' }[] = []; let at = 0; for (const one of look.at) { if (one.start < at) continue; out.push({ words: text.slice(at, one.start) }, { words: text.slice(one.start, one.end), lit: one.sure ? 'sure' : 'near' }); at = one.end } return [...out, { words: text.slice(at) }] }, [look, text])
  return (
    <section className="ca-try" data-is={text.trim() ? look.verdict : undefined}><h3>{t.try}</h3><p className="ca-small">{guards.some((one) => one.things.length) ? t.tryLine : t.empty}</p>
      <div className="ca-type"><div aria-hidden="true">{parts.map((one, n) => (one.lit ? <mark key={n} data-lit={one.lit}>{one.words}</mark> : <span key={n}>{one.words}</span>))}{'\u200b'}</div><textarea aria-label={t.try} rows={3} spellCheck={false} placeholder={t.tryHint} value={text} onChange={(event) => setText(event.target.value)} /></div>
      {!text && show ? <Button variant="ghost" className="ca-example" onClick={() => setText(put(t.exampleSays, { what: slipped(show.text) }))}>{t.example}</Button> : null}
      {text.trim() ? <div role="status" className="ca-said"><b>{look.verdict === 'fine' ? t.fine : put(look.verdict === 'hold' ? t.hold : t.stop, { what })}</b>{look.better ? <p>{t.better}: <q>{look.better}</q></p> : null}</div> : null}
    </section>
  )
}
