// origin: siso build. The second look at the door, as somebody meets it: one field, on the page where it is wanted.
import { useState, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { useBox } from '../base/box.ts'
import { Marked } from '../base/marked.tsx'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { CodeIn, WordIn } from '../settings/way-in.tsx'
import { useT } from './say.ts'
import { useSure } from './use-sure.ts'
import './logins.css'

/** Their password, or the code of their app. `onDone` goes on with what they wanted. */
export function Prove({ onDone, children }: { onDone?: () => void; children?: ReactNode }) {
  const t = useT(), { source } = useBox(), { sure, prove } = useSure(), [code, setCode] = useState(false), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  const go = (given: { word: string } | { code: string }) => { setBusy(true); setWrong(''); return prove(given).then(() => { onDone?.(); return true }, (error: Error) => { setWrong(error.message); setBusy(false); return false }) }
  const other = <>{sure?.code ? <button type="button" className="ws-quiet" onClick={() => { setCode(!code); setWrong('') }}>{code ? t.byWord : t.byCode}</button> : null}{children}</>
  return <div className="lg-prove">{code ? <CodeIn app wrong={wrong} busy={busy} onCode={(given) => go({ code: given })}>{other}</CodeIn> : <WordIn wrong={wrong} busy={busy} label={t.go} go={(word) => go({ word })}>{other}</WordIn>}{source.sure?.plays ? <small>{t.plays}</small> : null}</div>
}
/** They came in by a link and have no password: nothing could tell them from somebody who finds the screen open. */
export function NoWord() { const t = useT(); return <div className="lg-prove"><b>{t.noWord}</b><small>{t.noWordLine}</small><a className="ws-do" href={to('settings', 'here')}>{t.choose}</a></div> }
/** A page or a part of one that waits for the second look. The server holds it back as well; this says so instead of showing nothing. */
export function Locked({ children, title, line, small }: { children: ReactNode; title: string; line?: string; /** Part of a page: one line and a press. */ small?: string }) {
  const { held } = useSure(), t = useT(), [open, setOpen] = useState(false)
  if (!held) return <>{children}</>
  if (small) return <div className="lg-held"><span><Marked id="noticeLock" icon={<Lock aria-hidden="true" />} size={20} /><b>{title}</b></span>{open ? <Prove /> : <button type="button" className="ws-do" data-quiet="" onClick={() => setOpen(true)}>{small}</button>}</div>
  return <Nothing scene="locked" title={title} line={line ?? t.payLine}><Prove /></Nothing>
}
/** Something is left out of this page until the second look: said where it would have stood. */
export function LeftOut({ says }: { says: string }) { const t = useT(), { held } = useSure(); return held ? <Locked title={says} small={t.show}>{null}</Locked> : null }
