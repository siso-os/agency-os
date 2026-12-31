// origin: siso build. The logins more than one of us signs in with: the ones for you, those whose password has to be changed on top. A password is copied
// without being shown; who looked stands under it.
import { useState, type ReactNode } from 'react'
import { ArrowLeft, AtSign, Check, ExternalLink, KeyRound, Landmark, Plus, Store, Trash2, UserRound, UsersRound, X } from 'lucide-react'
import { Button, SearchInput, Select, useToast } from '@siso-blocks/bos/ui'
import { TurnIcon } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Two } from '../base/list.tsx'
import { newId, type Login, type LoginKind } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { EditName, Faces } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, when } from '../base/words.ts'
import { useCopied } from '../doors/use-window.ts'
import { isOwner, works } from '../base/line.ts'
import { teamsOf } from '../base/teams.ts'
import { firstName } from '../people/who.tsx'
import { dayKey, dayWords } from '../fields/values.ts'
import { Glyph } from '../base/glyph.tsx'
import { FirmLogo } from '../base/firm.tsx'
import { Marked } from '../base/marked.tsx'
import { Face } from '@siso-blocks/bos'
import { LONGEST_WORD, inOrder, keeps, mayReveal, needsNew, siteOf, strangers, usersOf } from './logins.ts'
import { fill, useT } from './say.ts'
import { NoWord, Prove } from './sure.tsx'
import { useWord } from './use-word.ts'
import './logins.css'

const ICON = { supplier: Store, social: AtSign, bank: Landmark, other: KeyRound } as const, KINDS_ = Object.keys(ICON) as LoginKind[]
const bareSite = (url?: string) => url?.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
const LoginMark = ({ one }: { one: Login }) => <FirmLogo name={one.name} url={one.url} else={<Kind kind={one.kind} />} />
const Kind = ({ kind }: { kind: LoginKind }) => { const Icon = ICON[kind] ?? KeyRound; return kind === 'other' ? <Marked id="doorKey" icon={<Icon aria-hidden="true" />} size={20} quiet /> : kind === 'bank' ? <Marked id="bank" icon={<Icon aria-hidden="true" />} size={20} quiet /> : <Icon aria-hidden="true" /> }
export function AddLogin() {
  const box = useBox(), t = useT(), me = useMe()
  if (me.access === 'guest' || !box.source.logins) return null
  return <Pop label={t.add} align="end" trigger={<Do icon={<Plus aria-hidden="true" />} label={t.add} />}>{(close) => <form className="ws-field-form lg-new" onSubmit={(event) => {
    event.preventDefault()
    const typed = new FormData(event.currentTarget), of = (key: string) => String(typed.get(key) ?? '').trim(), name = of('name'), url = siteOf(of('url'))
    if (!name) return
    const one: Login = { id: newId(), name, kind: of('kind') as LoginKind, ...(url ? { url } : {}), ...(of('user') ? { user: of('user') } : {}), who: [], by: box.me, at: Date.now() }
    box.put('login', one); close(); go('people', 'logins', one.id)
  }}>
    <label><span>{t.name}</span><input autoFocus required name="name" maxLength={120} className="ws-box" placeholder={t.namePlace} /></label>
    <label><span>{t.kind}</span><Select name="kind" className="ws-box">{KINDS_.map((one) => <option key={one} value={one}>{t[one]}</option>)}</Select></label>
    <label><span>{t.site}</span><input name="url" inputMode="url" maxLength={400} className="ws-box" autoCapitalize="none" spellCheck={false} placeholder="example.com" /></label>
    <label><span>{t.user}</span><input name="user" maxLength={200} className="ws-box" autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
    <footer><Button size="sm" type="submit">{t.make}</Button></footer>
  </form>}</Pop>
}
/** Why it has to be changed, or since when it is as it is. */
function useStands(one: Login): { late: string; line: string; left: boolean } {
  const box = useBox(), t = useT(), [first] = (useAll('person'), useAll('role'), useHouse(), strangers(box, one))
  return { late: first ? fill(first.left ? t.left : t.knew, { who: firstName(first) }) : '', line: one.set ? fill(t.set, { d: dayWords(dayKey(one.set.at)) }) : t.unset, left: !!first?.left }
}
export function Logins() {
  const box = useBox(), t = useT(), all = inOrder(box, (useAll('person'), useAll('login'))), [find, setFind] = useState(''), shown = find.trim() ? all.filter((one) => `${one.name} ${one.url ?? ''} ${one.user ?? ''}`.toLowerCase().includes(find.trim().toLowerCase())) : all
  if (!all.length) return <Nothing under scene="locked" title={t.none} line={box.source.logins ? t.noneLine : t.noServer}>{box.source.logins ? null : <Button variant="outline" onClick={() => go('settings', 'foundation')}>{t.openSettings}</Button>}</Nothing>
  return <>{all.length > 8 ? <SearchInput value={find} onValueChange={setFind} placeholder={t.find} label={t.find} /> : null}{shown.length ? <ul className="lg-list">{shown.map((one) => <Row key={one.id} one={one} />)}</ul> : <p className="ws-none">{t.noFind}</p>}</>
}
function Row({ one }: { one: Login }) {
  const box = useBox(), t = useT(), me = useMe(), { late, line } = useStands(one), word = useWord(one.id)
  return (
    <li>
      <a href={to('people', 'logins', one.id)}><Two mark={<LoginMark one={one} />} top={one.name} under={[one.user, bareSite(one.url)].filter(Boolean).join(' · ') || t[one.kind]} /></a>
      <Faces ids={usersOf(box, one).map((each) => each.id)} size={28} most={4} />
      <small data-asks={late || undefined}>{late || line}</small>
      {one.set && mayReveal(box, one, me) && box.source.logins ? <Pop label={t.word} align="end" open={!!word.asks || !!word.wrong} onOpen={(open) => { if (!open) word.hide() }} trigger={<button type="button" className="ws-quiet lg-copy" aria-label={`${t.copy}: ${one.name}`} title={t.copy} disabled={word.busy} onClick={(event) => { event.preventDefault(); word.take('copied') }}><TurnIcon from="copy" to="check" on={word.did} size={16} /><span>{word.did ? t.copied : t.copy}</span></button>}><Asks word={word} /></Pop> : <span />}
    </li>
  )
}
/** What stands between them and the password. */
function Asks({ word }: { word: ReturnType<typeof useWord> }) {
  const t = useT()
  return word.asks === 'none' ? <NoWord /> : word.asks === 'prove' ? <div className="lg-ask"><b>{t.prove}</b><p>{t.proveLine}</p><Prove onDone={word.on} /></div> : word.wrong ? <p role="alert" className="lg-ask">{word.wrong}</p> : null
}
export function LoginPage({ id }: { id: string }) {
  const one = useOne('login', id), t = useT()
  return one ? <One key={id} one={one} /> : <NotHere bare title={t.gone} back={['people', 'logins']} backLabel={t.back} />
}
const Line = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>
function One({ one }: { one: Login }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), { toast } = useToast(), { late, left, line } = useStands(one), word = useWord(one.id), mine = keeps(one, me), [edits, setEdits] = useState(!one.set && !!box.source.logins), [user, copyUser] = useCopied(one.user ?? ''), site = siteOf(one.url), late_ = strangers(box, one), set = (part: Partial<Login>) => box.patch('login', one.id, part), old = needsNew(box, one)
  const names = (all: { name: string }[]) => all.map((each) => firstName(each as never)).join(', ')
  return (
    <article className="lg-one">
      <a data-up="" className="ws-quiet" href={to('people', 'logins')}><ArrowLeft aria-hidden="true" />{t.back}</a>
      <header><span className="ws-mark" aria-hidden="true"><LoginMark one={one} /></span><div><h1><EditName value={one.name} label={t.name} placeholder={t.name} readOnly={!mine} onChange={(name) => { if (name.trim()) set({ name: name.trim() }) }} /></h1><small>{t[one.kind]}{one.set ? ` · ${line}` : ''}</small></div></header>
      {late ? <p className="lg-late" role="status">{fill(left ? t.leftLine : t.knewLine, { who: names(late_) })}</p> : null}
      <dl>
        {one.user || mine ? <Line name={t.user}><EditName value={one.user ?? ''} label={t.user} placeholder="…" readOnly={!mine} onChange={(next) => set({ user: next.trim() || undefined })} />{one.user ? <button type="button" className="ws-quiet" onClick={copyUser}><TurnIcon from="copy" to="check" on={user} size={16} />{user ? t.copied : t.copyUser}</button> : null}</Line> : null}
        <Line name={t.word}>{!mayReveal(box, one, me) ? <a href={to('accounts', one.id)}>{t.session}</a> : !one.set ? <span>{box.source.logins ? t.unset : t.noServer}</span> : <><code data-shown={word.word ? '' : undefined}>{word.word || '••••••••••'}</code>{box.source.logins ? <><button type="button" className="ws-quiet" disabled={word.busy} onClick={() => (word.word ? word.hide() : word.take('saw'))}><TurnIcon from="eye" to="eye-off" on={!!word.word} size={16} />{word.word ? t.hide : t.show}</button><button type="button" className="ws-do" data-quiet={late || edits ? '' : undefined} disabled={word.busy} onClick={() => word.take('copied')}><TurnIcon from="copy" to="check" on={word.did} size={16} />{word.did ? t.copied : t.copy}</button></> : null}</>}</Line>
        {word.asks || word.wrong ? <div className="lg-between"><Asks word={word} /></div> : null}
        {one.url || mine ? <Line name={t.site}><EditName value={bareSite(one.url) ?? ''} label={t.site} placeholder="…" readOnly={!mine} onChange={(next) => { if (!next.trim()) set({ url: undefined }); else { const url = siteOf(next); if (url) set({ url }) } }} />{site ? <a className="ws-quiet" href={site} target="_blank" rel="noreferrer noopener"><ExternalLink aria-hidden="true" />{t.open}</a> : null}</Line> : null}
        {one.note || mine ? <Line name={t.note}><EditName value={one.note ?? ''} label={t.note} placeholder="…" readOnly={!mine} onChange={(note) => set({ note: note.trim() || undefined })} /></Line> : null}
      </dl>
      {!mine || !box.source.logins ? null : edits ? <Change one={one} onDone={() => setEdits(false)} /> : <button type="button" className="ws-do" data-quiet={late ? undefined : ''} onClick={() => setEdits(true)}><KeyRound aria-hidden="true" />{one.set ? t.change : t.first}</button>}
      {old.length && one.set?.by === me.id ? <Tell one={one} who={old} /> : null}
      <section><h2>{t.who}</h2><p>{fill(t.whoLine, { who: people.get(one.by)?.name ?? '…' })}</p><Users one={one} mine={mine} /></section>
      {isOwner(me) && <section><h2>{t.reveal}</h2>
        {one.allowReveal === undefined && <p>{t.changed}</p>}
        <label><input type="checkbox" checked={one.allowReveal === true} onChange={event => set({ allowReveal: event.target.checked })} /> {t.oldAccess}</label>
        {one.allowReveal === undefined && <button className="ws-quiet" onClick={() => set({ allowReveal: false })}>{t.keepPrivate}</button>}
      </section>}
      <Log one={one} />
      {mine ? <footer>
        {isOwner(me) ? <Pop label={t.keeper} trigger={<button type="button" className="ws-quiet"><UserRound aria-hidden="true" />{t.keeper}</button>}>{(close) => <PickList label={t.keeper} chosen={[one.by]} onPick={(by) => { set({ by }); close() }} items={[...people.values()].filter((each) => works(each) && !each.agent && each.access !== 'guest').map((each) => ({ id: each.id, label: each.name, line: each.role, mark: <Face name={each.name} src={each.photo} size={26} /> }))} />}</Pop> : null}
        <Pop label={t.drop} trigger={<button type="button" className="ws-quiet"><Trash2 aria-hidden="true" />{t.drop}</button>}>{(close) => <div className="ws-field-form"><small>{t.dropLine}</small><footer><Button size="sm" variant="outline" onClick={() => { close(); box.drop('login', one.id); go('people', 'logins'); toast({ type: 'info', title: one.name, action: { label: t.undo, onClick: () => { box.undo() } } }) }}>{t.dropYes}</Button></footer></div>}</Pop>
      </footer> : null}
    </article>
  )
}
/** A new password. The field is always empty: the one that is there never comes back into it. */
function Change({ one, onDone }: { one: Login; onDone: () => void }) {
  const box = useBox(), t = useT(), [word, setWord] = useState(''), [seen, setSeen] = useState(false), [asks, setAsks] = useState<'prove' | 'none' | ''>(''), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  const save = async () => { setBusy(true); setWrong(''); try { await box.settled(); await box.source.logins!.put(one.id, word); onDone() } catch (error) { const none = (error as { none?: boolean }).none; if (none === undefined) setWrong((error as Error).message); else setAsks(none ? 'none' : 'prove') } finally { setBusy(false) } }
  if (asks) return <div className="lg-between">{asks === 'none' ? <NoWord /> : <div className="lg-ask"><b>{t.prove}</b><p>{t.proveLine}</p><Prove onDone={() => { setAsks(''); void save() }} /></div>}</div>
  return <form className="lg-change" onSubmit={(event) => { event.preventDefault(); if (word) void save() }}>
    <label><span>{one.set ? t.change : t.first}</span>{one.set ? <small>{t.changeLine}</small> : null}<span><input autoFocus className="ws-box" type={seen ? 'text' : 'password'} name="shared-word" autoComplete="new-password" autoCapitalize="none" spellCheck={false} required maxLength={LONGEST_WORD} value={word} onChange={(event) => setWord(event.target.value)} /><button type="button" className="ws-quiet" aria-label={seen ? t.hide : t.show} onClick={() => setSeen(!seen)}><TurnIcon from="eye" to="eye-off" on={seen} size={16} /></button></span></label>
    {wrong ? <small role="alert">{wrong}</small> : null}
    <footer><Button type="submit" size="sm" disabled={busy || !word}>{t.save}</Button><button type="button" className="ws-quiet" onClick={onDone}>{t.cancel}</button></footer>
  </form>
}
/** Who should know that it is a new one: whoever used the old one. */
function Tell({ one, who }: { one: Login; who: { id: string; name: string }[] }) {
  const box = useBox(), t = useT(), notices = useAll('notice'), told = (id: string) => notices.some((each) => each.to === id && each.on?.of === 'login' && each.on.id === one.id && each.at >= one.set!.at), left = who.filter((each) => !told(each.id))
  return <p className="lg-tell"><span>{fill(t.tellLine, { who: who.map((each) => firstName(each as never)).join(', ') })}</span>{left.length ? <button type="button" className="ws-do" data-quiet="" onClick={() => box.quietly(() => { for (const each of left) box.put('notice', { id: newId(), to: each.id, by: box.me, at: Date.now(), words: fill(t.toldWords, { name: one.name }), on: { of: 'login', id: one.id } }) })}>{t.tell}</button> : <small><Check aria-hidden="true" />{t.told}</small>}</p>
}
function Users({ one, mine }: { one: Login; mine: boolean }) {
  const box = useBox(), t = useT(), people = useAll('person'), roles = useAll('role'), house = useHouse(), teams = (void house, teamsOf(box)), set = (who: string[]) => box.patch('login', one.id, { who })
  const items = [
    ...people.filter((each) => works(each) && !each.agent && each.access !== 'guest' && each.id !== one.by).map((each) => ({ id: each.id, label: each.name, line: each.role, group: t.people, mark: <Face name={each.name} src={each.photo} size={26} /> })),
    ...roles.map((each) => ({ id: `@${each.id}`, label: each.name, line: t.everybodyOf, group: t.roles, mark: <Glyph icon={each.icon} size={18} /> })),
    ...teams.map((each) => ({ id: `#${each.id}`, label: each.name, line: t.everybodyOf, group: t.teams, mark: <UsersRound aria-hidden="true" /> })),
  ], keeper = people.find((each) => each.id === one.by)
  return <ul className="lg-who">
    {keeper && works(keeper) ? <li><Face name={keeper.name} src={keeper.photo} size={26} />{keeper.name}</li> : null}
    {one.who.flatMap((id) => { const it = items.find((each) => each.id === id); return it ? [<li key={id}>{it.mark}{it.label}{mine ? <button type="button" className="ws-quiet" aria-label={`${t.take}: ${it.label}`} onClick={() => set(one.who.filter((each) => each !== id))}><X aria-hidden="true" /></button> : null}</li>] : [] })}
    {mine ? <li><Pop label={t.give} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.give}</button>}><PickList label={t.give} chosen={one.who} onPick={(id) => set(one.who.includes(id) ? one.who.filter((each) => each !== id) : [...one.who, id])} items={items} /></Pop></li> : null}
  </ul>
}
const DID = { saw: 'saw', copied: 'did', set: 'wrote' } as const, FEW = 6
function Log({ one }: { one: Login }) {
  const t = useT(), people = usePeople(), [whole, setWhole] = useState(false), all = [...(one.trail ?? [])].reverse()
  return <section><h2>{t.log}</h2>{all.length ? <ul className="lg-log">{(whole ? all : all.slice(0, FEW)).map((deed) => { const by = people.get(deed.by); return <li key={deed.id}><Face name={by?.name ?? '?'} src={by?.photo} size={28} /><span><b>{by?.name ?? '…'}</b> {t[DID[deed.did]]}</span><small>{when(deed.at)}</small></li> })}</ul> : <p>{t.noLog}</p>}{!whole && all.length > FEW ? <button type="button" className="ws-quiet" onClick={() => setWhole(true)}>{t.more} ({all.length})</button> : null}</section>
}
