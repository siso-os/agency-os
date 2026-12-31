// uihub: arc:toast-stack (wraps ./arc/toast-stack)
// Brief confirmations after an action ("Đã lưu hoá đơn HD-2411-0087"), stacked bottom right, swipe or Esc to dismiss,
// Alt+T to reach them by keyboard. One ToastProvider at the app root; any screen calls useToast().toast({...}).
// Use for "it worked" and for a failure the person can retry. Never for something they must act on before moving on
// (a ConfirmDialog), nor for a state that lasts (a StateNotice in the page).
import { lazy, Suspense, type ReactNode } from 'react'
import { ToastStackProvider, useToastStack, type BindAction, type ToastOptions, type ToastType } from '../arc/toast-stack/queue.tsx'
import { useKitT } from '../i18n/kit.ts'
import { useSoon } from '../lib/soon.ts'
import { useTouch } from '../touch/use-touch.ts'
import { drawing } from './drawing.ts'
import { useOnTop } from './on-top.ts'

/** What draws them comes when the page is quiet, or with the first toast. */
const ToastStack = lazy(drawing)

export type { BindAction, ToastOptions, ToastType }

/** `bind`: settles what an action means when its toast is shown, not when it is pressed. An app with one Undo for everything binds it to the change just made. */
export function ToastProvider({ children, duration = 5000, bind }: { children: ReactNode; duration?: number; bind?: BindAction }) {
  useTouch()
  return (
    <ToastStackProvider duration={duration} bind={bind}>
      {children}
      <Stack />
    </ToastStackProvider>
  )
}
function Stack() {
  const t = useKitT(), { count } = useToastStack(), soon = useSoon(count > 0), layer = useOnTop(count, soon)
  return soon ? <div ref={layer} popover="manual" style={{ inset: 'auto', width: 0, height: 0, padding: 0, border: 0, background: 'none', overflow: 'visible' }}><Suspense><ToastStack label={t('toast.label')} position="bottom-right" className="kit-toasts" /></Suspense></div> : null
}

/** toast({ type: 'success', title, description, action }), update(id, patch), dismiss(id?). */
export const useToast = useToastStack
