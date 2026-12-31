// origin: siso build. A code to point a camera at, drawn one way wherever the till shows one, and the button that takes its address along.
import type { ReactNode } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { TurnIcon } from '../base/art.tsx'
import { useCopied } from '../doors/use-window.ts'
import { drawQr } from './qr-draw.ts'

export const QrPicture = ({ text, label }: { text: string; label: string }) => <span className="ws-till-qr" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: drawQr(text) }} />
export function CopyAddress({ link, copy, copied, className = 'ws-quiet', onCopy }: { link: string; copy: string; copied: string; className?: string; onCopy?: () => void }): ReactNode {
  const { toast } = useToast(), [on, take] = useCopied(link)
  return <button type="button" className={className} onClick={() => { onCopy?.(); take(); toast({ type: 'success', title: copied }) }}><TurnIcon from="copy" to="done" on={on} size={16} tone="plain" />{on ? copied : copy}</button>
}
