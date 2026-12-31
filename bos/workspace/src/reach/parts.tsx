// origin: siso build. What the Outreach pages draw the same way: a state as a word with a mark, the kit's menu for one short choice, and who a lead is.
import type { ReactNode } from 'react'
import { Check, ChevronDown, Mail, MessageCircle, Phone, Send } from 'lucide-react'
import { buttonVariants, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@siso-blocks/bos/ui'
import { Bust } from '../base/bust.tsx'
import { TONE } from '../base/glyph.tsx'
import type { ReachChannel, Tone } from '../base/model.ts'
import type { TurnBucket } from './queue.ts'
import { useReachT } from './words.ts'

export const CHANNELS: ReachChannel[] = ['email', 'whatsapp', 'dm', 'call']
export const CH_ICON: Record<ReachChannel, typeof Mail> = { email: Mail, whatsapp: MessageCircle, dm: Send, call: Phone }
export function useChannelWord() {
  const t = useReachT()
  return (one: ReachChannel) => ({ email: t.chEmail, whatsapp: t.chWhatsapp, call: t.chCall, dm: t.chDm })[one]
}

/** Where they stand, in a word. Nothing here is late or wrong, so nothing here is red. */
export function useStand() {
  const t = useReachT()
  return (bucket: TurnBucket): { says: string; tone: Tone } => {
    switch (bucket) {
      case 'replied': return { says: t.turnReplied, tone: 'action' }
      case 'outcome': return { says: t.turnOutcome, tone: 'warn' }
      case 'due': return { says: t.turnDue, tone: 'info' }
      case 'quiet_3': return { says: t.turnQuiet3, tone: 'warn' }
      case 'quiet_7': return { says: t.turnQuiet7, tone: 'warn' }
      case 'booked': return { says: t.turnBooked, tone: 'action' }
      case 'won': return { says: t.turnWon, tone: 'ok' }
      case 'stopped': return { says: t.turnStopped, tone: 'neutral' }
      case 'lost': return { says: t.turnLost, tone: 'neutral' }
      default: return { says: t.turnWaiting, tone: 'neutral' }
    }
  }
}

export const Word = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => <span className="rc-word" style={TONE[tone]}>{children}</span>

/** Who it is: their photo, or a drawn portrait that is always the same for the same name. */
export const Who = ({ name, src, size }: { name: string; src?: string | undefined; size: number }) => <Bust name={name} size={size} {...(src ? { src } : {})} />

/** How it is sent: one of four, from the kit's own menu. */
export function ChannelMenu({ label, value, onChange }: { label: string; value: ReachChannel; onChange: (next: ReachChannel) => void }) {
  const word = useChannelWord(), Now = CH_ICON[value]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={`${buttonVariants({ variant: 'outline' })} rc-by`} aria-label={`${label}: ${word(value)}`}><Now aria-hidden="true" />{word(value)}<ChevronDown aria-hidden="true" /></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="ws-menu">
        {CHANNELS.map((one) => { const Icon = CH_ICON[one]; return <DropdownMenuItem key={one} aria-current={one === value || undefined} onClick={() => onChange(one)}><Icon aria-hidden="true" />{word(one)}{one === value ? <Check className="rc-by-now" aria-hidden="true" /> : null}</DropdownMenuItem> })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
