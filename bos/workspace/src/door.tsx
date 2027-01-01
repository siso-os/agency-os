// origin: siso build. The front door. On a server you come in by a link that works once, or by name and password, and are signed in from then on (`source.door`). A host
// with its own sign-in hands it in as a `Doorman`; a workspace kept in this browser has neither, so it says so and lets you in.
/// <reference types="vite/client" />
import { AGENCY_ICON, unnamed } from '@siso-blocks/bos'
import { Suspense, lazy, useEffect, useState, type CSSProperties, type ComponentType, type ReactNode } from 'react'
import { LogIn } from 'lucide-react'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { CopyText, Face, InviteWelcome, LogoMark, SignIn, isWord } from '@siso-blocks/bos'
import { useBox, useHouse } from './base/box.ts'
import { Ground as LivingGround } from './base/art.tsx'
import { doorCssVars, mergeDoor, safeDoorLogo, type HouseDoor } from './base/door-style.ts'
import { HOUSE } from './bare.ts'
import { Glyph } from './base/glyph.tsx'
import { Ground } from './base/parts.tsx'
import type { House } from './base/model.ts'
import { go, to, words } from './base/words.ts'
import { useOut } from './live/live.ts'
import { useWelcome } from './people/use-ways.ts'
import { CodeIn, WayIn, useEnter } from './settings/way-in.tsx'
import './door.css'

const DOOR_ART = import.meta.glob<{ default: ComponentType; door?: HouseDoor }>('../own/*/door-art.tsx', { eager: true })
const ownDoorArt = () => Object.values(DOOR_ART)[0]
const doorOf = (house: House): { art?: ComponentType; cfg?: HouseDoor } => {
  const entry = ownDoorArt()
  return { art: entry?.default, cfg: mergeDoor(entry?.door, house.door) }
}

const StepFirst = lazy(() => import('./settings/step-first.tsx').then((one) => ({ default: one.StepFirst })))
export interface Doorman { passkey?: () => Promise<void>; code?: (email: string) => Promise<void>; password?: (email: string, password: string) => Promise<void>; providers?: { id: string; label: string }[]; provider?: (id: string) => Promise<void> }
const useT = words(
  { seats: 'Whose seat do you take?', seatsLine: 'This is a demo on this computer. Each seat sees what that person may see.', own: 'This one is kept in your browser: any way in opens it.', yours: 'This is yours, {name}', yoursLine: 'Open it, and this browser stays signed in for thirty days after you were last here.', open: 'Open', name: 'Your name', first: 'This is yours', shut: 'You are not signed in here', shutLine: 'You come in with a link. Paste yours, or ask an owner for a new one.', used: 'This link does not open anything any more', usedLine: 'It has been used, or it is more than seven days old.', before: 'Been in before? Open {at} in the browser you used then. If not, ask an owner for a new link.', link: 'Your link', badLink: 'That is not a sign-in link.', haveLink: 'I have a link', haveWord: 'I have a password', forgot: 'Forgot your password? Ask the person who invited you — the owner can make a new link.', signIn: 'Sign in', stepTitle: 'One more step', host: 'Sign in where you always do, then open this page again.', again: 'Try again', ask: 'Work at {name}?', askLine: 'Say who you are. An owner hears of it.', email: 'Your email', askGo: 'Ask to come in', waits: 'Waiting for a yes', waitsLine: 'An owner has heard that you want to come in. Keep this page: it opens by itself.' },
  { seats: 'Bạn muốn ngồi vào chỗ của ai?', seatsLine: 'Đây là bản dùng thử trên máy này. Mỗi người chỉ thấy những gì họ được xem.', own: 'Bản này lưu trong trình duyệt của bạn: cách nào cũng vào được.', yours: 'Đây là của bạn, {name}', yoursLine: 'Hãy mở ra. Trình duyệt này sẽ giữ đăng nhập ba mươi ngày kể từ lần cuối bạn vào.', open: 'Mở', name: 'Tên của bạn', first: 'Đây là của bạn', shut: 'Bạn chưa đăng nhập ở đây', shutLine: 'Bạn vào bằng một liên kết. Hãy dán liên kết của bạn, hoặc xin chủ một liên kết mới.', used: 'Liên kết này không còn dùng được', usedLine: 'Nó đã được dùng, hoặc đã quá bảy ngày.', before: 'Bạn đã từng vào? Hãy mở {at} trong trình duyệt bạn dùng lúc đó. Nếu chưa, hãy xin chủ một liên kết mới.', link: 'Liên kết của bạn', badLink: 'Đây không phải liên kết đăng nhập.', haveLink: 'Tôi có liên kết', haveWord: 'Tôi có mật khẩu', forgot: 'Quên mật khẩu? Hỏi người đã mời bạn — chủ có thể tạo liên kết mới.', signIn: 'Đăng nhập', stepTitle: 'Thêm một bước', host: 'Hãy đăng nhập như mọi khi, rồi mở lại trang này.', again: 'Thử lại', ask: 'Bạn làm việc tại {name}?', askLine: 'Hãy cho biết bạn là ai. Chủ sẽ nhận được tin.', email: 'Email của bạn', askGo: 'Xin vào', waits: 'Đang chờ đồng ý', waitsLine: 'Chủ đã nhận được tin bạn muốn vào. Hãy giữ trang này: nó sẽ tự mở.' },
)
/** Our own name stands on a sample and on an app nobody has named yet, never on a client's door. */
function MadeWith() {
  const { lang } = useHouse()
  return <small style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBlockStart: 16, color: 'var(--sys-ink-muted)' }}>
    <img src={AGENCY_ICON} width={24} height={24} alt="" />{lang === 'vi' ? 'Tạo bằng Agency OS' : 'Made with Agency OS'}
  </small>
}
function SafeLogo({ house, size }: { house: House; size: number }) {
  const [broken, setBroken] = useState(false)
  if (!house.logo || broken) return <Glyph icon={house.mark} or="Layers" size={Math.round(size * 0.66)} />
  return <span onErrorCapture={() => setBroken(true)} style={{ display: 'contents' }}><LogoMark of={house.logo} name={house.name} size={size} /></span>
}
const brandOf = (house: House) => ({ name: house.name, note: house.line, alone: isWord(house.logo), mark: <SafeLogo house={house} size={isWord(house.logo) ? 30 : 34} /> })
/** What stands behind the door: the shop's own ornament when configured, else the ground the house chose, or the living one until somebody picks. */
const Behind = ({ cfg, art: Art }: { cfg?: HouseDoor; art?: ComponentType }) => {
  const { ground } = useHouse()
  if (cfg?.look === 'light') return Art ? <div className="ws-door-ornament" aria-hidden="true"><Art /></div> : null
  return ground === HOUSE.ground ? <LivingGround name="caldera" className="ws-door-aurora" /> : <Ground cover={ground} deep />
}
export function Door({ doorman, link, then: next, back }: { doorman?: Doorman; link?: string; /** Where somebody was going who has to come in first. */ back?: string; /** Where a phone goes on that came in by the code on a computer. */ then?: string }) {
  const { source } = useBox(), house = useHouse(), t = useT(), { art, cfg } = doorOf(house), then = <T extends unknown[]>(ask?: (...at: T) => Promise<void>) => async (...at: T) => { await ask?.(...at); if (back) location.hash = back; else go('home') }
  if (source.sit) return <Seats take={source.sit} />
  if (source.stepFirst) return <Suspense fallback={null}><StepFirst card={(title, line, children) => <Card title={title} line={line}>{children}</Card>} /></Suspense>
  if (!doorman && source.keys) return <Links link={link} to={back ?? (next === 'phone' ? to('settings', 'phone') : to('home'))} />
  return <div className="ws-door-ground" data-door-look={cfg?.look} style={doorCssVars(cfg) as CSSProperties}><SignIn foot={!doorman || unnamed(house) ? <MadeWith /> : undefined} layout="centre" brand={brandOf(house)} subtitle={doorman ? undefined : t.own} behind={<Behind cfg={cfg} art={art} />} passkey={!doorman || !!doorman.passkey} providers={doorman?.providers} onPasskey={then(doorman?.passkey)} onSendCode={then(doorman?.code)} onPassword={then(doorman?.password)} onProvider={then(doorman?.provider)} /></div>
}

/** A demo: everybody's seat stands open. */
function Seats({ take }: { take: (person: string) => void }) {
  const box = useBox(), house = useHouse(), { art, cfg } = doorOf(house), t = useT(), people = box.all('person').filter((one) => !one.agent && !one.left), rank = { owner: 0, member: 1, guest: 2 }
  return <main className="ws ws-way ws-chairs" data-door-look={cfg?.look} style={doorCssVars(cfg) as CSSProperties}><Behind cfg={cfg} art={art} /><section><h1>{t.seats}</h1><p>{t.seatsLine}</p><ul>{people.sort((a, z) => rank[a.access] - rank[z.access] || Number(!!z.photo) - Number(!!a.photo)).map((one) => <li key={one.id}><button type="button" aria-current={one.id === box.me || undefined} onClick={() => { take(one.id); history.replaceState(null, '', to('home')); location.reload() }}><Face name={one.name} src={one.photo} size={72} /><b>{one.name}</b><small>{one.role}</small></button></li>)}</ul><MadeWith /></section></main>
}
function Links({ link, to: on }: { link?: string; to: string }) {
  const box = useBox(), house = useHouse(), doorCfg = doorOf(house), t = useT(), { door } = box.source, welcome = useWelcome(link), [name, setName] = useState(''), [pasting, setPasting] = useState(!door?.words), [invalid, setInvalid] = useState(false)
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
  if (welcome?.by) return <div className="ws-door-ground" data-door-look={doorCfg.cfg?.look} style={doorCssVars(doorCfg.cfg) as CSSProperties}><InviteWelcome brand={brandOf(house)} behind={<Behind {...doorCfg} />} invitedBy={{ name: welcome.by.name, role: welcome.by.role, avatar: welcome.by.photo }} businessName={house.name} businessMark={<Glyph icon={house.mark} or="Layers" size={22} />} role={welcome.role} onAccept={enter} /></div>
  if (welcome?.nameless) return <Card title={t.first} line={t.yoursLine}><form onSubmit={(event) => { event.preventDefault(); if (name.trim()) open() }}><input autoFocus required maxLength={80} className="ws-box" placeholder={t.name} aria-label={t.name} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /><Button type="submit" disabled={!name.trim()}><LogIn aria-hidden="true" />{t.open}</Button></form>{wrong ? <small role="alert">{wrong}</small> : null}</Card>
  if (welcome) return <Card face={<Face name={welcome.name} src={welcome.photo} size={64} />} title={t.yours.replace('{name}', welcome.name)} line={t.yoursLine}><Button autoFocus onClick={open}><LogIn aria-hidden="true" />{t.open}</Button>{wrong ? <small role="alert">{wrong}</small> : null}</Card>
  if (door.words && !pasting) {
    const forgot = doorCfg.cfg?.forgot?.[house.lang] ?? t.forgot
    return <Card title={t.signIn} line={dead ? <Used /> : undefined} align="start"><WayIn enter={door.enter} onIn={came}><button type="button" className="ws-quiet" onClick={() => setPasting(true)}>{t.haveLink}</button></WayIn><p className="ws-door-forgot">{forgot}</p></Card>
  }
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
function Card({ face, title, line, align, children }: { face?: ReactNode; title: string; line?: ReactNode; align?: 'start'; children: ReactNode }) {
  const house = useHouse(), { art: Art, cfg } = doorOf(house), [crestBroken, setCrestBroken] = useState(false)
  const crestUrl = safeDoorLogo(cfg?.logo)
  const showCrest = !!(cfg?.look === 'light' && crestUrl && !crestBroken)
  const crestHeight = Math.min(200, Math.max(40, cfg?.logoHeight ?? 128))
  return (
    <main className="ws ws-way" data-door-look={cfg?.look} style={doorCssVars(cfg) as CSSProperties}>
      {showCrest ? null : <Behind cfg={cfg} art={Art} />}
      <div className="ws-door-stack">
        {showCrest ? (
          <div className="ws-door-crest">
            {Art ? <div className="ws-door-ornament" aria-hidden="true"><Art /></div> : null}
            <img src={crestUrl} alt={house.name} style={{ height: `${crestHeight}px` }} onError={() => setCrestBroken(true)} draggable={false} />
          </div>
        ) : null}
        <section data-align={align}>
          {showCrest ? null : <p className="ws-door-mark"><SafeLogo house={house} size={isWord(house.logo) ? 26 : 30} />{isWord(house.logo) ? null : house.name}</p>}
          {face}
          <h1>{title}</h1>
          {line ? <p>{line}</p> : null}
          <div>{children}</div>
          {unnamed(house) ? <MadeWith /> : null}
        </section>
      </div>
    </main>
  )
}
