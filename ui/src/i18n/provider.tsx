// origin: siso build (w32-i18n). Puts the page's language into the parts that read words from context (Arc's
// pagination, date pickers, toasts: ../arc/lib/messages.ts), so they switch with everything else.
import type { ReactNode } from 'react'
import { ArcMessages } from '../arc/lib/messages.ts'
import { useLocale } from './i18n.ts'
import { arcMessagesFor } from './kit.ts'

export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useLocale()
  return <ArcMessages.Provider value={arcMessagesFor(locale)}>{children}</ArcMessages.Provider>
}
