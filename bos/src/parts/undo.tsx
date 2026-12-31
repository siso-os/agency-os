// uihub: arc:toast-stack
// The kit's toast, set up for one job.
// useUndo   do it at once, say it is done, and give eight seconds to take it back: in place of "Bạn chắc chứ?" for
//           anything that can be taken back. Not for money, stock or a message already sent: those keep their question.
// ToastProvider   the kit's, safe to nest: a page that wraps itself in one while the app has one already adds no second
//           stack, so a toast lives on when the person moves to another screen.
import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { ToastProvider as KitToastProvider, useToast } from './kit.ts'
import { usePartT } from './words.ts'
import './undo.css'

const Inside = createContext(false)

export function ToastProvider({ children, duration }: { children: ReactNode; duration?: number }) {
  if (useContext(Inside)) return <>{children}</>
  return <KitToastProvider duration={duration}><Inside.Provider value>{children}</Inside.Provider></KitToastProvider>
}

export const UNDO_MS = 8000

export interface UndoOptions {
  /** What was done, past tense: "Đã bỏ khách khỏi danh sách". */
  done: string
  /** Takes it back. Throw (or return an error's words) when it could not be. */
  back: () => Promise<string | void> | string | void
  /** Said after it was taken back; "Đã hoàn tác" when left out. */
  undone?: string
  ms?: number
}

/** `const undo = useUndo()`, then after the change: `undo({ done: 'Đã ẩn', back: () => post(…) })`. */
export function useUndo(): (options: UndoOptions) => string {
  const { toast, update } = useToast()
  const t = usePartT()
  return useCallback(({ done, back, undone, ms = UNDO_MS }) => toast({
    type: 'success', title: done, duration: ms,
    action: {
      label: t('undo'),
      onClick: (id) => {
        update(id, { type: 'loading', title: t('undoing'), action: undefined }) // stays until the answer is known
        void (async () => {
          let wrong: string | void
          try { wrong = await back() } catch (e) { wrong = (e instanceof Error && e.message) || t('saveFailed') }
          if (wrong) update(id, { type: 'error', title: t('undoFailed'), description: wrong })
          else update(id, { type: 'success', title: undone ?? t('undone') })
        })()
      },
    },
  }), [toast, update, t])
}
