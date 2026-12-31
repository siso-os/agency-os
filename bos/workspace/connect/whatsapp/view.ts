// origin: siso build. Pure state classification for the WhatsApp phone connection page.
import type { LinkStatusView } from './wire.ts'

export type WhatsappPhase = 'loading' | 'unconfigured' | 'scan' | 'connected' | 'readonly' | 'unreachable'

/** Classify the live WhatsApp status into one of five plain-language owner states (plus loading). */
export function whatsappPhase(said?: LinkStatusView, hasWrong = false): WhatsappPhase {
  if (!said) return hasWrong ? 'unreachable' : 'loading'
  if (!said.configured) return 'unconfigured'
  if (!said.reachable) return 'unreachable'
  if (said.connected) return said.sendEnabled ? 'connected' : 'readonly'
  return 'scan'
}

export function toneForPhase(phase: WhatsappPhase): 'ok' | 'warn' | 'crit' | 'info' | 'neutral' {
  if (phase === 'connected') return 'ok'
  if (phase === 'readonly' || phase === 'scan') return 'warn'
  if (phase === 'unreachable') return 'crit'
  return 'neutral'
}
