// origin: a partner's sign-in, its steps taken over and drawn in our hand. A name and a password, then the code from the app when there is a second step.
// The same few fields at the door and over a page somebody was signed out of (`live/again.tsx`).
import { useId, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Eye, EyeOff, LogIn } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import './ways.css'

const useT = words(
  { name: 'Name or email', word: 'Password', show: 'Show it', hide: 'Hide it', enter: 'Sign in', code: 'The six digits in your app', codeLine: 'Open the authenticator app on your phone.', printed: 'I have no phone here', printedLabel: 'One of your printed codes', printedLine: 'Each of them works once.', app: 'Use the app', back: 'Back', send: 'Go on' },
  { name: 'Tên hoặc email', word: 'Mật khẩu', show: 'Hiện', hide: 'Ẩn', enter: 'Đăng nhập', code: 'Sáu chữ số trong ứng dụng', codeLine: 'Mở ứng dụng xác thực trên điện thoại.', printed: 'Tôi không có điện thoại ở đây', printedLabel: 'Một trong các mã đã in', printedLine: 'Mỗi mã dùng được một lần.', app: 'Dùng ứng dụng', back: 'Quay lại', send: 'Tiếp tục' },
)
/** Asks a second time when it is told that a code is wanted: `enter` gives null then. */
/** Once somebody is in, nothing here is drawn again: the page is about to become theirs. */
export function useEnter(enter: (code?: string) => Promise<string | null>, onIn: (who: string) => void) {
  const [step, setStep] = useState<'first' | 'code'>('first'), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  const go = (code?: string) => { setBusy(true); setWrong(''); return enter(code).then((who) => { if (who !== null) { onIn(who); return true } setStep('code'); setBusy(false); return false }, (error: Error) => { setWrong(error.message); setBusy(false); return false }) }
  return { step, wrong, busy, go, first: () => { setStep('first'); setWrong('') } }
}
export function WayIn({ enter, onIn, name: known, children }: { /** Under the first step only. */ children?: ReactNode; enter: (name: string, word: string, code?: string) => Promise<string | null>; onIn: (who: string) => void; name?: string }) {
  const t = useT(), id = useId(), [name, setName] = useState(known ?? ''), [word, setWord] = useState(''), [seen, setSeen] = useState(false), way = useEnter((code) => enter(name, word, code), onIn), field = useRef<HTMLInputElement>(null)
  if (way.step === 'code') return <CodeIn {...way} onCode={way.go}><button type="button" className="ws-quiet" onClick={way.first}><ArrowLeft aria-hidden="true" />{t.back}</button></CodeIn>
  return (
    <form className="ws-enter" onSubmit={(event) => { event.preventDefault(); void way.go().then((done) => { if (!done) field.current?.select() }) }}>
      <label htmlFor={`${id}n`}>{t.name}</label><input id={`${id}n`} className="ws-box" autoFocus={!known} required maxLength={200} autoComplete="username" autoCapitalize="none" spellCheck={false} value={name} onChange={(event) => setName(event.target.value)} />
      <label htmlFor={`${id}w`}>{t.word}</label><span><input ref={field} id={`${id}w`} className="ws-box" autoFocus={!!known} required maxLength={1000} type={seen ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false} value={word} aria-invalid={!!way.wrong || undefined} aria-describedby={way.wrong ? `${id}e` : undefined} onChange={(event) => setWord(event.target.value)} /><button type="button" aria-label={seen ? t.hide : t.show} aria-pressed={seen} onClick={() => setSeen(!seen)}>{seen ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
      {way.wrong ? <small id={`${id}e`} role="alert">{way.wrong}</small> : null}
      <Button type="submit" disabled={way.busy || !name.trim() || !word}><LogIn aria-hidden="true" />{t.enter}</Button>
      {children ? <footer>{children}</footer> : null}
    </form>
  )
}
/** Six digits go off by themselves; a printed one is typed and sent. */
export function CodeIn({ wrong, busy, onCode, app, children }: { wrong: string; busy: boolean; /** Only the app will do: its first code. */ app?: boolean; onCode: (code: string) => Promise<unknown>; children?: ReactNode }) {
  const t = useT(), id = useId(), [printed, setPrinted] = useState(false), [code, setCode] = useState(''), send = (text: string) => { void onCode(text).then((done) => { if (done !== true) setCode('') }) }
  return (
    <form className="ws-enter" onSubmit={(event) => { event.preventDefault(); send(code) }}>
      <label htmlFor={id}>{printed ? t.printedLabel : t.code}</label>
      <input key={String(printed)} id={id} className="ws-box" data-code={printed ? 'printed' : 'app'} autoFocus required disabled={busy} autoComplete={printed ? 'off' : 'one-time-code'} inputMode={printed ? 'text' : 'numeric'} autoCapitalize="none" spellCheck={false} maxLength={printed ? 30 : 7} placeholder={printed ? 'xxxx-xxxx-xxxx-xxxx' : '000000'} value={code} aria-invalid={!!wrong || undefined} onChange={(event) => { const text = printed ? event.target.value : event.target.value.replace(/\D/g, '').slice(0, 6); setCode(text); if (!printed && text.length === 6) send(text) }} />
      {wrong ? <small role="alert">{wrong}</small> : app ? null : <small>{printed ? t.printedLine : t.codeLine}</small>}
      {printed ? <Button type="submit" disabled={busy || !code.trim()}>{t.send}</Button> : null}
      <footer>{children}{app ? null : <button type="button" className="ws-quiet" onClick={() => { setPrinted(!printed); setCode('') }}>{printed ? t.app : t.printed}</button>}</footer>
    </form>
  )
}
/** Only the password, of somebody whose name is known here. */
export function WordIn({ go, wrong, busy, label, children }: { go: (word: string) => Promise<unknown>; wrong: string; busy: boolean; /** What it says on the button. */ label: string; children?: ReactNode }) {
  const t = useT(), id = useId(), [word, setWord] = useState(''), [seen, setSeen] = useState(false), field = useRef<HTMLInputElement>(null)
  return (
    <form className="ws-enter" onSubmit={(event) => { event.preventDefault(); void go(word).then((done) => { if (!done) field.current?.select() }) }}>
      <label htmlFor={id}>{t.word}</label><span><input ref={field} id={id} className="ws-box" autoFocus required maxLength={1000} type={seen ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false} value={word} aria-invalid={!!wrong || undefined} onChange={(event) => setWord(event.target.value)} /><button type="button" aria-label={seen ? t.hide : t.show} aria-pressed={seen} onClick={() => setSeen(!seen)}>{seen ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
      {wrong ? <small role="alert">{wrong}</small> : null}
      <Button type="submit" disabled={busy || !word}>{label}</Button>
      {children ? <footer>{children}</footer> : null}
    </form>
  )
}
