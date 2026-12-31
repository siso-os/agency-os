// origin: siso build. This house asks for a second step and you have none yet: it is set up here, before anything of the house opens.
import { useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { useOwnWay } from './use-way.ts'
import { CodeIn } from './way-in.tsx'
import { Choose, Prove, InApp, Scan, useWayWords } from './ways.tsx'

/** From the front, not from the door they stand at. */
const inside = () => { history.replaceState(null, '', to('home')); location.reload() }
const useT = words(
  { title: 'Turn on your second step', line: '{house} asks everybody with your rights for a code from an app on their phone. It takes a minute.', word: 'First a password of your own', open: 'Open {house}', leave: 'Sign out' },
  { title: 'Bật bước hai của bạn', line: '{house} yêu cầu mã từ một ứng dụng trên điện thoại với người có quyền như bạn. Chỉ mất một phút.', word: 'Trước hết, đặt mật khẩu của bạn', open: 'Mở {house}', leave: 'Đăng xuất' },
)
type At = null | { key: string; address: string } | { codes: string[] }
/** `card`: the front door's own sheet of paper, so this looks like the rest of the way in. */
export function StepFirst({ card }: { card: (title: string, line: string | undefined, children: ReactNode) => ReactNode }) {
  const { source } = useBox(), house = useHouse(), t = useT(), w = useWayWords(), { way, set } = useOwnWay(), own = source.way, [at, setAt] = useState<At>(null), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  const run = async (does: () => Promise<void>) => { setBusy(true); setWrong(''); try { await does() } catch (error) { setWrong((error as Error).message) } finally { setBusy(false) } }
  const no = <button type="button" className="ws-quiet" onClick={() => void (async () => { await source.leave?.(); location.reload() })()}>{t.leave}</button>, line = t.line.replace('{house}', house.name)
  if (!own || !way) return card(t.title, undefined, <SkeletonText lines={3} />)
  if (at && 'codes' in at) return card(w.codes, w.codesLine, <><ul className="ws-signin-codes">{at.codes.map((one) => <li key={one}>{one}</li>)}</ul><Button onClick={inside}>{t.open.replace('{house}', house.name)}</Button><Button variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" />{w.print}</Button></>)
  if (at) return card(t.title, w.scan, <div className="ws-step-first"><Scan of={at.address} /><InApp of={at.address} /><CodeIn {...{ wrong, busy }} app onCode={(typed) => run(async () => setAt({ codes: await own.on(typed) }))}>{no}</CodeIn><p>{w.typed}<br /><code>{at.key.match(/.{4}/g)!.join(' ')}</code></p></div>)
  if (!way.name) return card(t.word, line, <Choose name={way.say ?? ''} asks={false} says={w.hint} {...{ wrong, busy, no }} onSave={(given) => void run(async () => { set(await own.choose(given)); setAt(await own.begin(given.word)) })} />)
  return card(t.title, line, <Prove {...{ wrong, busy, no }} name={way.name} onWord={(word) => void run(async () => setAt(await own.begin(word)))} />)
}
