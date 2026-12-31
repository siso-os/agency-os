// origin: siso build. A link that lets somebody in, to copy and send. It is made when it is asked for: a new one ends the one before.
import { useState, type ReactElement } from 'react'
import { Check, ClipboardCopy, Link2 } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { when, words } from '../base/words.ts'

const useT = words(
  { invite: 'Invite', mine: 'Sign in on another device', line: 'A link signs {name} in here. Whoever has it can use it, so send it only to them.', lineMine: 'Open the link on your other device and you are signed in there. Keep it to yourself.', make: 'Make a link', copy: 'Copy', copied: 'Copied', once: 'It works once, until {day}. A new link ends this one.', link: 'The link' },
  { invite: 'Mời', mine: 'Đăng nhập trên thiết bị khác', line: 'Liên kết này đăng nhập cho {name}. Ai có liên kết đều dùng được, nên chỉ gửi cho họ.', lineMine: 'Mở liên kết trên thiết bị khác của bạn để đăng nhập ở đó. Đừng đưa cho ai.', make: 'Tạo liên kết', copy: 'Sao chép', copied: 'Đã sao chép', once: 'Dùng được một lần, đến {day}. Liên kết mới sẽ thay liên kết này.', link: 'Liên kết' },
)
export function InviteLink({ person, mine, trigger }: { person: Person; mine?: boolean; /** Another button than its own. */ trigger?: ReactElement }) {
  const { source } = useBox(), t = useT(), [made, setMade] = useState<{ link: string; until: number } | null>(null), [wrong, setWrong] = useState(''), [copied, setCopied] = useState(false), [busy, setBusy] = useState(false)
  const make = async () => { setBusy(true); setWrong(''); try { setMade(await source.invite!(person.id)) } catch (error) { setWrong(error instanceof Error ? error.message : String(error)) } finally { setBusy(false) } }
  const copy = async () => { try { await navigator.clipboard.writeText(made!.link); setCopied(true) } catch { setCopied(false) } }
  return (
    <Pop label={mine ? t.mine : t.invite} align="end" className="ws-invite" trigger={trigger ?? <Button variant="outline" size={mine ? 'sm' : undefined}><Link2 aria-hidden="true" />{mine ? t.mine : t.invite}</Button>}>
      <p>{mine ? t.lineMine : t.line.replace('{name}', person.name)}</p>
      {made ? <>
        <div><input className="ws-box" readOnly value={made.link} aria-label={t.link} onFocus={(event) => event.target.select()} /><Button size="sm" onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{copied ? t.copied : t.copy}</Button></div>
        <small>{t.once.replace('{day}', when(made.until))}</small>
      </> : <Button size="sm" disabled={busy} onClick={() => void make()}>{t.make}</Button>}
      {wrong ? <small role="alert">{wrong}</small> : null}
    </Pop>
  )
}
