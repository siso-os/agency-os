// origin: siso build (W1-KIT2). Arc words come from the shared, typed kit catalog.
import { createContext, createElement, useContext, type ReactNode } from 'react'
import { arcMessagesFor, type ArcMessagesShape } from '../../i18n/kit.ts'
import { useLocale } from '../../i18n/i18n.ts'
export { ARC_MESSAGES_VI, type ArcMessagesShape } from '../../i18n/kit.ts'

// A missing provider follows the page locale too. Overrides are applied on top of that locale.
export const ArcMessages = createContext<Partial<ArcMessagesShape> | null>(null)
export function useArcMessages(): ArcMessagesShape {
  const locale = useLocale()
  const overrides = useContext(ArcMessages)
  return { ...arcMessagesFor(locale), ...overrides }
}

export function ArcMessagesProvider({ messages, children }: { messages: Partial<ArcMessagesShape>; children: ReactNode }) {
  const inherited = useContext(ArcMessages)
  return createElement(ArcMessages.Provider, { value: { ...inherited, ...messages } }, children)
}
