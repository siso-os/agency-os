// origin: siso build. The front door. On a server you come in by a link that works once, or by name and password, and are signed in from then on (`source.door`). A host
// with its own sign-in hands it in as a `Doorman`; a workspace kept in this browser has neither, so it says so and lets you in.
import { AGENCY_ICON, unnamed } from '@siso-blocks/bos'
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { LogIn } from 'lucide-react'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { CopyText, Face, InviteWelcome, LogoMark, SignIn, isWord } from '@siso-blocks/bos'
import { useBox, useHouse } from './base/box.ts'
import { Ground as LivingGround } from './base/art.tsx'
import { HOUSE } from './bare.ts'
import { Glyph } from './base/glyph.tsx'
import { Ground } from './base/parts.tsx'
import type { House } from './base/model.ts'
import { go, to, words } from './base/words.ts'
import { useOut } from './live/live.ts'
import { useWelcome } from './people/use-ways.ts'
import { CodeIn, WayIn, useEnter } from './settings/way-in.tsx'

const StepFirst = lazy(() => import('./settings/step-first.tsx').then((one) => ({ default: one.StepFirst })))
export interface Doorman { passkey?: () => Promise<void>; code?: (email: string) => Promise<void>; password?: (email: string, password: string) => Promise<void>; providers?: { id: string; label: string }[]; provider?: (id: string) => Promise<void> }
const useT = words(
  { seats: 'Whose seat do you take?', seatsLine: 'This is a demo on this computer. Each seat sees what that person may see.', own: 'This one is kept in your browser: any way in opens it.', yours: 'This is yours, {name}', yoursLine: 'Open it, and this browser stays signed in for thirty days after you were last here.', open: 'Open', name: 'Your name', first: 'This is yours', shut: 'You are not signed in here', shutLine: 'You come in with a link. Paste yours, or ask an owner for a new one.', used: 'This link does not open anything any more', usedLine: 'It has been used, or it is more than seven days old.', before: 'Been in before? Open {at} in the browser you used then. If not, ask an owner for a new link.', link: 'Your link', badLink: 'That is not a sign-in link.', haveLink: 'I have a link', haveWord: 'I have a password', signIn: 'Sign in', stepTitle: 'One more step', host: 'Sign in where you always do, then open this page again.', again: 'Try again', ask: 'Work at {name}?', askLine: 'Say who you are. An owner hears of it.', email: 'Your email', askGo: 'Ask to come in', waits: 'Waiting for a yes', waitsLine: 'An owner has heard that you want to come in. Keep this page: it opens by itself.' },
  { seats: 'Bạn muốn ngồi vào chỗ của ai?', seatsLine: 'Đây là bản dùng thử trên máy này. Mỗi người chỉ thấy những gì họ được xem.', own: 'Bản này lưu trong trình duyệt của bạn: cách nào cũng vào được.', yours: 'Đây là của bạn, {name}', yoursLine: 'Hãy mở ra. Trình duyệt này sẽ giữ đăng nhập ba mươi ngày kể từ lần cuối bạn vào.', open: 'Mở', name: 'Tên của bạn', first: 'Đây là của bạn', shut: 'Bạn chưa đăng nhập ở đây', shutLine: 'Bạn vào bằng một liên kết. Hãy dán liên kết của bạn, hoặc xin chủ một liên kết mới.', used: 'Liên kết này không còn dùng được', usedLine: 'Nó đã được dùng, hoặc đã quá bảy ngày.', before: 'Bạn đã từng vào? Hãy mở {at} trong trình duyệt bạn dùng lúc đó. Nếu chưa, hãy xin chủ một liên kết mới.', link: 'Liên kết của bạn', badLink: 'Đây không phải liên kết đăng nhập.', haveLink: 'Tôi có liên kết', haveWord: 'Tôi có mật khẩu', signIn: 'Đăng nhập', stepTitle: 'Thêm một bước', host: 'Hãy đăng nhập như mọi khi, rồi mở lại trang này.', again: 'Thử lại', ask: 'Bạn làm việc tại {name}?', askLine: 'Hãy cho biết bạn là ai. Chủ sẽ nhận được tin.', email: 'Email của bạn', askGo: 'Xin vào', waits: 'Đang chờ đồng ý', waitsLine: 'Chủ đã nhận được tin bạn muốn vào. Hãy giữ trang này: nó sẽ tự mở.' },
)
/** Our own name stands on a sample and on an app nobody has named yet, never on a client's door. */
function MadeWith() {
  const { lang } = useHouse()
  return <small style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBlockStart: 16, color: 'var(--sys-ink-muted)' }}>
    <img src={AGENCY_ICON} width={24} height={24} alt="" />{lang === 'vi' ? 'Tạo bằng Agency OS' : 'Made with Agency OS'}
  </small>
}
const brandOf = ({ logo, mark, name, line }: House) => ({ name, note: line, alone: isWord(logo), mark: logo ? <LogoMark of={logo} name={name} size={isWord(logo) ? 30 : 34} /> : <Glyph icon={mark} or="Layers" size={22} /> })
/** What stands behind the door: the ground the house chose, or the living one in the look's colour until somebody picks. */
const Behind = () => { const { ground } = useHouse(); return ground === HOUSE.ground ? <LivingGround name="caldera" className="ws-door-aurora" /> : <Ground cover={ground} deep /> }
export function Door({ doorman, link, then: next, back }: { doorman?: Doorman; link?: string; /** Where somebody was going who has to come in first. */ back?: string; /** Where a phone goes on that came in by the code on a computer. */ then?: string }) {
  const { source } = useBox(), house = useHouse(), t = useT(), then = <T extends unknown[]>(ask?: (...at: T) => Promise<void>) => async (...at: T) => { await ask?.(...at); if (back) location.hash = back; else go('home') }
  if (source.sit) return <Seats take={source.sit} />
  if (source.stepFirst) return <Suspense fallback={null}><StepFirst card={(title, line, children) => <Card title={title} line={line}>{children}</Card>} /></Suspense>
  if (!doorman && source.keys) return <Links link={link} to={back ?? (next === 'phone' ? to('settings', 'phone') : to('home'))} />
  return <div className="ws-door-ground"><SignIn foot={!doorman || unnamed(house) ? <MadeWith /> : undefined} layout="centre" brand={brandOf(house)} subtitle={doorman ? undefined : t.own} behind={<Behind />} passkey={!doorman || !!doorman.passkey} providers={doorman?.providers} onPasskey={then(doorman?.passkey)} onSendCode={then(doorman?.code)} onPassword={then(doorman?.password)} onProvider={then(doorman?.provider)} /></div>
}

/** A demo: everybody's seat stands open. */
function Seats({ take }: { take: (person: string) => void }) {
  const box = useBox(), t = useT(), people = box.all('person').filter((one) => !one.agent && !one.left), rank = { owner: 0, member: 1, guest: 2 }
  return <main className="ws ws-way ws-chairs"><Behind /><section><h1>{t.seats}</h1><p>{t.seatsLine}</p><ul>{people.sort((a, z) => rank[a.access] - rank[z.access] || Number(!!z.photo) - Number(!!a.photo)).map((one) => <li key={one.id}><button type="button" aria-current={one.id === box.me || undefined} onClick={() => { take(one.id); history.replaceState(null, '', to('home')); location.reload() }}><Face name={one.name} src={one.photo} size={72} /><b>{one.name}</b><small>{one.role}</small></button></li>)}</ul><MadeWith /></section></main>
}
function Links({ link, to: on }: { link?: string; to: string }) {
  const box = useBox(), house = useHouse(), t = useT(), { door } = box.source, welcome = useWelcome(link), [name, setName] = useState(''), [pasting, setPasting] = useState(!door?.words), [invalid, setInvalid] = useState(false)
  // The link somebody first came in with is what they keep in a chat or on their desktop, and press each morning. It opens nothing any more, but whoever is
  // signed in here already goes on. A link that still opens somebody's seat is never passed over: it asks.
  const out = useOut(), dead = !!link && welcome === null, goesOn = dead && !out && !!box.one('person', box.me)
  useEffect(() => { if (goesOn) location.replace(on) }, [goesOn, on])
  const came = (who: string) => {
    // Back in on the page they were thrown out of: what was not sent yet is still on it. Anybody else gets a page of their own.
    if (who === box.me) { location.hash = on; return }
    history.replaceState(null, '', on); location.reload()
  }
  const way = useEnter((code) => door!.open(link!, name.trim() || undefined, code), came), { wrong } = way, open = () => { void way.go() }, enter = async () => { const who = await door!.open(link!, name.trim() || undefined); if (who === null) open(); else came(who) }
  const paste = (text: string) => { const token = /#\/door\/([\w-]+)/.exec(text)?.[1] ?? (/^[\w-]{40,}$/.test(text.trim()) ? text.trim() : ''); setInvalid(!!text.trim() && !token); if (token) go('door', token) }
  if (!door) return <Card title={t.shut} line={t.host}><Button onClick={() => { history.replaceState(null, '', to('home')); location.reload() }}>{t.again}</Button></Card>
  if (welcome === undefined || goesOn) return <Card title={house.name}><SkeletonText lines={2} /></Card>
  if (welcome && way.step === 'code') return <Card face={<Face name={welcome.name} src={welcome.photo} size={64} />} title={t.stepTitle}><CodeIn {...way} onCode={way.go} /></Card>
  if (welcome?.waits) return <Card title={t.waits} line={t.waitsLine}>{null}</Card>
  if (welcome?.asks) return <Ask to={link!} />
  if (welcome?.by) return <div className="ws-door-ground"><InviteWelcome brand={brandOf(house)} behind={<Behind />} invitedBy={{ name: welcome.by.name, role: welcome.by.role, avatar: welcome.by.photo }} businessName={house.name} businessMark={<Glyph icon={house.mark} or="Layers" size={22} />} role={welcome.role} onAccept={enter} /></div>
  if (welcome?.nameless) return <Card title={t.first} line={t.yoursLine}><form onSubmit={(event) => { event.preventDefault(); if (name.trim()) open() }}><input autoFocus required maxLength={80} className="ws-box" placeholder={t.name} aria-label={t.name} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /><Button type="submit" disabled={!name.trim()}><LogIn aria-hidden="true" />{t.open}</Button></form>{wrong ? <small role="alert">{wrong}</small> : null}</Card>
  if (welcome) return <Card face={<Face name={welcome.name} src={welcome.photo} size={64} />} title={t.yours.replace('{name}', welcome.name)} line={t.yoursLine}><Button autoFocus onClick={open}><LogIn aria-hidden="true" />{t.open}</Button>{wrong ? <small role="alert">{wrong}</small> : null}</Card>
  if (door.words && !pasting) return <Card title={t.signIn} line={dead ? <Used /> : undefined}><WayIn enter={door.enter} onIn={came}><button type="button" className="ws-quiet" onClick={() => setPasting(true)}>{t.haveLink}</button></WayIn></Card>
  return <Card title={link ? t.used : t.shut} line={dead ? <Used /> : t.shutLine}><input className="ws-box" placeholder={t.link} aria-label={t.link} aria-invalid={invalid} aria-describedby={invalid ? "link-error" : undefined} autoComplete="off" onChange={(event) => paste(event.target.value)} />{invalid ? <small id="link-error" role="alert">{t.badLink}</small> : null}{door.words ? <footer className="ws-enter-or"><button type="button" className="ws-quiet" onClick={() => { setPasting(false); setInvalid(false) }}>{t.haveWord}</button></footer> : null}</Card>
}
/** A link that opens nothing, in a browser nobody is signed in to. Often it is the one inside a chat app, and they are signed in in their own: so the plain address, to take there. */
function Used() {
  const t = useT(), [ask, rest] = t.before.split('{at}'), at = location.origin + location.pathname
  return <>{t.usedLine} {ask}<CopyText text={at}><b>{at.replace(/^https?:\/\/|\/$/g, '')}</b></CopyText>{rest}</>
}
/** The address of the house: a name and an email, and an owner says yes. */
function Ask({ to: key }: { to: string }) {
  const { source } = useBox(), house = useHouse(), t = useT(), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  const send = async (name: string, email: string) => { setBusy(true); setWrong(''); try { go('door', await source.door!.ask!(key, name, email)) } catch (error) { setWrong(error instanceof Error ? error.message : String(error)) } finally { setBusy(false) } }
  return <Card title={t.ask.replace('{name}', house.name)} line={t.askLine}><form onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void send(String(form.get('name') ?? ''), String(form.get('email') ?? '')) }}><input autoFocus required name="name" maxLength={80} className="ws-box" placeholder={t.name} aria-label={t.name} autoComplete="name" /><input required type="email" name="email" maxLength={160} className="ws-box" placeholder={t.email} aria-label={t.email} autoComplete="email" /><Button type="submit" disabled={busy}><LogIn aria-hidden="true" />{t.askGo}</Button></form>{wrong ? <small role="alert">{wrong}</small> : null}</Card>
}
function Card({ face, title, line, children }: { face?: ReactNode; title: string; line?: ReactNode; children: ReactNode }) {
  const house = useHouse()
  return <main className="ws ws-way"><Behind /><section><p>{house.logo ? <LogoMark of={house.logo} name={house.name} size={isWord(house.logo) ? 26 : 30} /> : <Glyph icon={house.mark} or="Layers" size={20} />}{isWord(house.logo) ? null : house.name}</p>{face}<h1>{title}</h1>{line ? <p>{line}</p> : null}<div>{children}</div>{unnamed(house) ? <MadeWith /> : null}</section></main>
}
