// origin: a partner's account page, its steps taken over and drawn in our hand. Signing in: your password, the second step from an app on
// your phone with the codes to print, and under it the browsers you are signed in on.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Check, ClipboardCopy, Printer, Smartphone } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Who } from '../agents/face.tsx'
import { isOwner, needsStep } from '../base/line.ts'
import type { Source, StepBack } from '../base/model.ts'
import { when, words } from '../base/words.ts'
import { code, codePath } from '../doors/qr.ts'
import { StepPolicy } from './step-policy.tsx'
import { useLooks, useOwnWay } from './use-way.ts'
import { CodeIn } from './way-in.tsx'
import './ways.css'

/** Shared with the page that asks for it at the door (`step-first.tsx`). */
export const useWayWords = words(
  { word: 'Password', none: 'You come in by a link. With a password you can also sign in on any device.', since: 'Changed {when}. You sign in as {name}.', set: 'Choose a password', change: 'Change', name: 'You sign in as', was: 'Your password now', next: 'New password', hint: 'At least ten characters. Three words you remember are good.', save: 'Save', saved: 'Your password is saved. Every other browser is signed out.', first: 'Your password is saved', fresh: 'You came in by a new link, so the old password is not asked.', cancel: 'Cancel',
    looked: 'Who looked at the app as somebody else', asYou: '{who} looked at it as you', asThem: '{who} looked at it as {whom}', looks: 'They saw what that person sees, and changed nothing.',
    step: 'Second step', stepOff: 'A code from an app on your phone. Without it nobody comes in, not even with your password.', stepOn: 'On since {when}. {left} printed codes left.', stepOne: 'On since {when}. One printed code left.', stepNone: 'On since {when}. No printed code left: make new ones.', stepReq: 'This business asks you to turn on your second step before making changes.', stepKept: 'Required by the business.', needs: 'Choose a password first.', cannot: 'This server cannot keep it safe yet: it needs a key of its own (SEAL).', on: 'Turn on', off: 'Turn off', offLine: 'With a code from the app, or a printed one.', next2: 'Next', scan: 'Scan this with an authenticator app, then type the six digits it shows.', typed: 'No camera? Type this into the app:', inApp: 'Open it in the app on this phone', anew: 'New printed codes', codes: 'Print these, or write them down', codesLine: 'For the day your phone is lost. Each works once, and they are never shown again.', print: 'Print', have: 'I have them', where: 'Where you are signed in',
    team: 'Team second step', teamOn: 'On', teamWait: 'Needed, not on yet', teamOff: 'Off', lost: 'Lost phone', lostDone: 'Second step turned off for {name}. Send them this one-time link:', copy: 'Copy', copied: 'Copied',
    backs: 'Let back in after a lost phone', backsLine: 'Every time a second step was turned off so somebody could sign in again.', backBy: '{who} let {whom} back in', backServer: 'The server let {whom} back in' },
  { word: 'Mật khẩu', none: 'Bạn vào bằng liên kết. Có mật khẩu thì đăng nhập được trên mọi thiết bị.', since: 'Đổi {when}. Bạn đăng nhập bằng tên {name}.', set: 'Đặt mật khẩu', change: 'Đổi', name: 'Tên đăng nhập', was: 'Mật khẩu hiện tại', next: 'Mật khẩu mới', hint: 'Ít nhất mười ký tự. Ba từ dễ nhớ là đủ tốt.', save: 'Lưu', saved: 'Đã lưu mật khẩu. Các trình duyệt khác đã đăng xuất.', first: 'Đã lưu mật khẩu', fresh: 'Bạn vừa vào bằng liên kết mới nên không cần mật khẩu cũ.', cancel: 'Thôi',
    looked: 'Ai đã xem ứng dụng như người khác', asYou: '{who} đã xem như bạn', asThem: '{who} đã xem như {whom}', looks: 'Họ thấy những gì người đó thấy, và không sửa gì.',
    step: 'Bước hai', stepOff: 'Một mã từ ứng dụng trên điện thoại. Không có mã thì không ai vào được, kể cả khi biết mật khẩu.', stepOn: 'Bật {when}. Còn {left} mã đã in.', stepOne: 'Bật {when}. Còn một mã đã in.', stepNone: 'Bật {when}. Hết mã đã in: hãy tạo mã mới.', stepReq: 'Công ty yêu cầu bạn bật bước hai trước khi thay đổi dữ liệu.', stepKept: 'Bắt buộc theo quy định công ty.', needs: 'Hãy đặt mật khẩu trước.', cannot: 'Máy chủ chưa cất an toàn được: cần một khoá riêng (SEAL).', on: 'Bật', off: 'Tắt', offLine: 'Bằng mã trong ứng dụng hoặc mã đã in.', next2: 'Tiếp', scan: 'Quét bằng ứng dụng xác thực, rồi gõ sáu chữ số đang hiện.', typed: 'Không có camera? Gõ vào ứng dụng:', inApp: 'Mở trong ứng dụng trên điện thoại này', anew: 'Tạo mã in mới', codes: 'In ra hoặc chép lại', codesLine: 'Dùng khi mất điện thoại. Mỗi mã dùng một lần và không hiện lại.', print: 'In', have: 'Tôi đã lưu', where: 'Nơi bạn đang đăng nhập',
    team: 'Bước hai của cả nhóm', teamOn: 'Đang bật', teamWait: 'Cần bật', teamOff: 'Đang tắt', lost: 'Mất điện thoại', lostDone: 'Đã tắt bước hai cho {name}. Hãy gửi họ liên kết dùng một lần này:', copy: 'Sao chép', copied: 'Đã sao chép',
    backs: 'Mở lại sau khi mất điện thoại', backsLine: 'Mỗi lần tắt bước hai để người dùng đăng nhập lại đều được ghi ở đây.', backBy: '{who} đã mở lại cho {whom}', backServer: 'Máy chủ đã mở lại cho {whom}' },
)
type Doing = null | 'word' | 'begin' | 'off' | 'anew' | { key: string; address: string } | { codes: string[] }
/** `children`: the browsers, which stand under it. */
export function Ways({ source: { way: own }, children }: { source: Source; children: ReactNode }) {
  const t = useWayWords(), me = useMe(), house = useHouse(), owner = isOwner(me), { toast } = useToast(), { way, set, again } = useOwnWay(), [doing, setDoing] = useState<Doing>(null), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  if (!own || !way) return children
  const open = (what: Doing) => { setWrong(''); setDoing(what) }, run = async (does: () => Promise<void>) => { setBusy(true); setWrong(''); try { await does() } catch (error) { setWrong((error as Error).message) } finally { setBusy(false) } }
  const line = (label: ReactNode, says: string, ...does: ReactNode[]) => <div className="ws-setting ws-set-row"><span><span>{label}{says ? <small>{says}</small> : null}</span></span><div>{does}</div></div>
  const press = (label: string, what: Doing, off = false) => <Button key={label} variant="outline" size="sm" disabled={off} onClick={() => open(what)}>{label}</Button>, no = <button type="button" className="ws-quiet" onClick={() => open(null)}>{t.cancel}</button>
  const { step } = way, had = !!way.name, req = !!way.required, stepSays = !step ? (!way.can ? t.cannot : req ? `${t.stepReq}${had ? '' : ` ${t.needs}`}` : had ? t.stepOff : `${t.stepOff} ${t.needs}`) : `${(step.left > 1 ? t.stepOn : step.left ? t.stepOne : t.stepNone).replace('{when}', when(step.since)).replace('{left}', String(step.left))}${req ? ` ${t.stepKept}` : ''}`
  return (
    <div className="ws-signin">
      {req && !step ? <p className="ws-step-alert" role="alert">{t.stepReq}</p> : null}
      {line(t.word, had ? t.since.replace('{when}', when(way.since!)).replace('{name}', way.name!) : t.none, doing === 'word' ? null : press(had ? t.change : t.set, 'word'))}
      {doing === 'word' ? <div className="ws-signin-do"><Choose name={way.name || me.email || me.name} asks={had && !way.fresh} says={had && way.fresh ? t.fresh : t.hint} {...{ wrong, busy, no }} onSave={(given) => run(async () => { set(await own.choose(given)); toast({ type: 'success', title: had ? t.saved : t.first }); setDoing(null) })} /></div> : null}
      {line(t.step, stepSays, ...(typeof doing === 'object' && doing || ['begin', 'off', 'anew'].includes(doing as string) ? [] : step ? [press(t.anew, 'anew'), ...(req ? [] : [press(t.off, 'off')])] : [press(t.on, 'begin', !had || !way.can)]))}
      {doing === 'begin' ? <div className="ws-signin-do"><Prove {...{ wrong, busy, no }} name={way.name!} onWord={(word) => run(async () => setDoing(await own.begin(word)))} /></div> : null}
      {doing && typeof doing === 'object' && 'key' in doing ? <div className="ws-signin-do"><div className="ws-signin-scan"><Scan of={doing.address} /><div><p>{t.scan}</p><InApp of={doing.address} /><CodeIn {...{ wrong, busy }} app onCode={(typed) => run(async () => { setDoing({ codes: await own.on(typed) }); await again() })}>{no}</CodeIn><p>{t.typed}<br /><code>{doing.key.match(/.{4}/g)!.join(' ')}</code></p></div></div></div> : null}
      {doing && typeof doing === 'object' && 'codes' in doing ? <div className="ws-signin-do" role="status"><p><b>{t.codes}</b><br />{t.codesLine}</p><ul className="ws-signin-codes">{doing.codes.map((one) => <li key={one}>{one}</li>)}</ul><nav><Button onClick={() => window.print()}><Printer aria-hidden="true" />{t.print}</Button><Button variant="outline" onClick={() => open(null)}>{t.have}</Button></nav></div> : null}
      {doing === 'off' || doing === 'anew' ? <div className="ws-signin-do"><p>{doing === 'off' ? t.offLine : t.anew}</p><CodeIn {...{ wrong, busy }} onCode={(typed) => run(async () => { if (doing === 'off') { set(await own.off(typed)); setDoing(null) } else { setDoing({ codes: await own.codes(typed) }); await again() } })}>{no}</CodeIn></div> : null}
      {owner ? <><StepPolicy /><TeamSteps who={way.who ?? []} house={house} letIn={own.letIn} again={again} /></> : null}
      <Backs backs={way.backs ?? []} />
      <h3>{t.where}</h3>
      {children}
      <Looked />
    </div>
  )
}
function TeamSteps({ who, house, letIn, again }: { who: string[]; house: ReturnType<typeof useHouse>; letIn?: NonNullable<Source['way']>['letIn']; again: () => Promise<void> }) {
  const t = useWayWords(), staff = useAll('person').filter((one) => !one.agent && !one.left), has = new Set(who)
  const [made, setMade] = useState<{ name: string; link: string } | null>(null), [copied, setCopied] = useState(false), [busy, setBusy] = useState<string | null>(null), [wrong, setWrong] = useState('')
  const reset = async (id: string, name: string) => {
    if (!letIn) return
    setBusy(id); setWrong(''); setCopied(false)
    try { const one = await letIn(id); setMade({ name, link: one.link }); await again() } catch (error) { setWrong((error as Error).message) } finally { setBusy(null) }
  }
  const copy = async () => { if (!made) return; try { await navigator.clipboard.writeText(made.link); setCopied(true) } catch { setCopied(false) } }
  return (
    <>
      <h3>{t.team}</h3>
      {wrong ? <p className="ws-step-alert" role="alert">{wrong}</p> : null}
      {made ? <div className="ws-signin-do" role="status"><p>{t.lostDone.replace('{name}', made.name)}</p><div className="ws-step-link"><input className="ws-box" readOnly value={made.link} onFocus={(event) => event.target.select()} /><Button size="sm" onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{copied ? t.copied : t.copy}</Button></div></div> : null}
      <ul className="ws-signin-looks">
        {staff.map((one) => {
          const on = has.has(one.id), req = needsStep(house, one)
          return <li key={one.id}><Who person={one} size={34} /><span>{one.name}<small> · {on ? t.teamOn : req ? t.teamWait : t.teamOff}</small></span>{on && one.access !== 'owner' && letIn ? <Button variant="outline" size="sm" disabled={busy === one.id} onClick={() => void reset(one.id, one.name)}>{t.lost}</Button> : <span />}</li>
        })}
      </ul>
    </>
  )
}
function Backs({ backs }: { backs: StepBack[] }) {
  const t = useWayWords(), people = usePeople(), list = backs.filter((one) => people.has(one.who)).slice(0, 12)
  return list.length ? <><h3>{t.backs}</h3><p>{t.backsLine}</p><ul className="ws-signin-looks">{list.map((one) => { const by = one.by ? people.get(one.by) : undefined, whom = people.get(one.who)!; return <li key={one.id}><Who person={by ?? whom} size={34} /><span>{(by ? t.backBy.replace('{who}', by.name) : t.backServer).replace('{whom}', whom.name)}</span><time>{when(one.at)}</time></li> })}</ul></> : null
}
function Looked() {
  const t = useWayWords(), me = useMe(), box = useBox(), people = usePeople(), looks = useLooks().filter((one) => people.has(one.who) && (one.role ? !!box.one('role', one.as) : people.has(one.as))).slice(0, 12)
  return looks.length ? <><h3>{t.looked}</h3><p>{t.looks}</p><ul className="ws-signin-looks">{looks.map((one) => { const whom = one.role ? box.one('role', one.as)?.name ?? one.as : people.get(one.as)!.name; return <li key={one.id}><Who person={people.get(one.who)!} size={34} /><span>{(!one.role && one.as === me.id ? t.asYou : t.asThem).replace('{who}', people.get(one.who)!.name).replace('{whom}', whom)}</span><time>{when(one.at)}</time></li> })}</ul></> : null
}
interface Form { wrong: string; busy: boolean; no: ReactNode }
export function Prove({ name, wrong, busy, no, onWord }: Form & { name: string; onWord: (word: string) => void }) {
  const t = useWayWords(), id = useId(), [word, setWord] = useState('')
  return <form className="ws-enter" onSubmit={(event) => { event.preventDefault(); onWord(word) }}><input type="text" className="sr-only" autoComplete="username" value={name} readOnly tabIndex={-1} aria-hidden="true" /><label htmlFor={id}>{t.was}</label><input id={id} className="ws-box" type="password" autoFocus required autoComplete="current-password" value={word} onChange={(event) => setWord(event.target.value)} />{wrong ? <small role="alert">{wrong}</small> : null}<Button type="submit" disabled={busy || !word}>{t.next2}</Button><footer>{no}</footer></form>
}
export function Choose({ name: first, asks, says, wrong, busy, no, onSave }: Form & { name: string; asks: boolean; says: string; onSave: (given: { name: string; word: string; was?: string }) => void }) {
  const t = useWayWords(), id = useId(), [name, setName] = useState(first), [was, setWas] = useState(''), [word, setWord] = useState(''), save = (event: FormEvent) => { event.preventDefault(); onSave({ name, word, ...(asks ? { was } : {}) }) }
  return (
    <form className="ws-enter" onSubmit={save}>
      <label htmlFor={`${id}n`}>{t.name}</label><input id={`${id}n`} className="ws-box" required maxLength={80} autoComplete="username" autoCapitalize="none" spellCheck={false} value={name} onChange={(event) => setName(event.target.value)} />
      {asks ? <><label htmlFor={`${id}o`}>{t.was}</label><input id={`${id}o`} className="ws-box" type="password" autoFocus required autoComplete="current-password" value={was} onChange={(event) => setWas(event.target.value)} /></> : null}
      <label htmlFor={`${id}w`}>{t.next}</label><input id={`${id}w`} className="ws-box" type="password" autoFocus={!asks} required minLength={10} maxLength={200} autoComplete="new-password" value={word} aria-describedby={`${id}h`} onChange={(event) => setWord(event.target.value)} />
      <small id={`${id}h`} role={wrong ? 'alert' : undefined}>{wrong || says}</small>
      <Button type="submit" disabled={busy || !name.trim() || !word || (asks && !was)}>{t.save}</Button><footer>{no}</footer>
    </form>
  )
}
/** Black on white in the dark too: a camera reads nothing else. */
export function Scan({ of }: { of: string }) { const grid = code(of), size = grid.length + 8; return <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR" shapeRendering="crispEdges"><path d={codePath(grid)} fill="black" /></svg> }
/** Nobody can point a phone at itself: on the phone this opens the app with the key in it. */
export function InApp({ of }: { of: string }) { const t = useWayWords(); return <a className="ws-in-app" href={of}><Smartphone aria-hidden="true" />{t.inApp}</a> }
