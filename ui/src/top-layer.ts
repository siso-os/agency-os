// Popups inside a Drawer (w42). The Drawer is a native <dialog> opened with showModal(): the browser makes everything
// outside it inert and draws it in the top layer, so a popup portaled to <body> (a ConfirmDialog, a SearchSelect list)
// sat under the drawer's backdrop and could not be clicked. A popup opened while a drawer is open lives inside it.

/** The open native <dialog> a popup must live inside: the one holding `from`, else the newest open one; null if none. */
export function hostDialog(from?: Element | null): HTMLDialogElement | null {
  if (typeof document === 'undefined') return null
  // A closing drawer stays open for its exit animation. A confirmation from
  // the server must outlive it (e.g. a possible duplicate payment).
  const available = 'dialog[open]:not([data-leaving])'
  const own = from?.closest?.(available) as HTMLDialogElement | null | undefined
  if (own) return own
  const open = document.querySelectorAll<HTMLDialogElement>(available)
  return open.length ? open[open.length - 1]! : null
}

/** `hostDialog()` as a popup's `container`, asked as the popup opens. What opens by itself is not drawn again for it: asked while drawing, a menu
 *  that was first drawn under an open sheet stayed in that sheet, and opened where nobody sees it once the sheet had shut. */
export const popupHome = { get current(): HTMLElement | null { return hostDialog() } }

/** A popup is open inside this dialog (Escape and outside clicks belong to it, not to the drawer). */
export const hasOpenPopup = (dialog: HTMLElement | null): boolean =>
  !!dialog?.querySelector('[data-slot="dialog-content"], [data-slot="dropdown-menu-content"], [data-slot="sheet-content"], .kit-ss-pop, .kit-pick, .nb-panel, .bs')
