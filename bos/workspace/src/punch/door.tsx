// Both the quick clock and its end-of-day scene need the browser's top layer.
// Each opens the dialog once its own content is ready.
import type { ReactNode, RefObject } from 'react'

type Props = {
  dialog: RefObject<HTMLDialogElement | null>
  label: string
  closeLabel: string
  children: ReactNode
} & ({ scene: true; dismiss(): void } | { scene?: false; onClose(): void })

export function ShiftDialog(props: Props) {
  const { dialog, label, closeLabel, children } = props
  const close = () => dialog.current?.close()
  const button = <button type="button" className={props.scene ? undefined : 'pc-close'} aria-label={closeLabel} onClick={props.scene ? undefined : close}>×</button>
  return <dialog ref={dialog} className={props.scene ? 'ws-afterwork' : 'pc-quick'} aria-label={label}
    onClose={props.scene ? undefined : props.onClose}
    onClick={event => {
      if (props.scene) props.dismiss()
      else if (event.target === event.currentTarget) close()
    }}>
    {!props.scene && button}
    {children}
    {props.scene && button}
  </dialog>
}
