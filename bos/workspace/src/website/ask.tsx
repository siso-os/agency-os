// origin: siso build. The field for the address of a website. Wherever it stands, it leads to the page where that website is tried on.
import { type FormEvent } from 'react'
import { useFollowing } from '@siso-blocks/bos'
import { ArrowRight, Globe, RotateCw } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { turnTo, words } from '../base/words.ts'
import { carry } from '../settings/pour.ts'
import './ask.css'

const useT = words({ ask: 'Start from your website', say: 'yourbusiness.com', go: 'Read it', again: 'Read it again' }, { ask: 'Bắt đầu từ trang web của bạn', say: 'tencuaban.vn', go: 'Đọc trang', again: 'Đọc lại' })
/** The field goes along to where the website is tried on. */
export const readThere = (said: string) => { carry(() => turnTo('begin', 'website', said)) }
export function AskWebsite({ address = '', reads, onRead = readThere, focus, bare }: { /** The one that is being read. */ address?: string; reads?: boolean; onRead?: (said: string) => void; focus?: boolean; /** Nothing round it says what it is for. */ bare?: boolean }) {
  const t = useT(), [typed, setTyped] = useFollowing(address), said = typed.trim(), same = !!address && said === address
  const read = (event: FormEvent) => { event.preventDefault(); if (!said) return; if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); onRead(said) }
  return (
    <form className="ws-web-ask" onSubmit={read}>
      <Globe aria-hidden="true" /><input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={bare ? t.ask : t.say} aria-label={t.ask} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="url" enterKeyHint="go" autoFocus={focus} />
      {address ? <button type="submit" className="ws-quiet" title={same ? t.again : t.go} aria-label={same ? t.again : t.go} aria-busy={reads}>{same ? <RotateCw aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}</button> : <Button type="submit" disabled={!said}>{t.go}<ArrowRight aria-hidden="true" /></Button>}
    </form>
  )
}
