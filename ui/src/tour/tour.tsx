// uihub: siso:tour
// Driver.js (MIT) owns highlighting, focus and keyboard navigation; the kit owns the theme and words.
import { useEffect, useRef } from 'react'
import { driver } from 'driver.js'
import { formatMessage, useLocale, type Locale } from '../i18n/i18n.ts'
import { KIT_MESSAGES } from '../i18n/kit.ts'
import './tour.css'

export interface TourStep {
  /** What the light falls on: a selector, or a way to find it at that moment. Left out: the words stand in the middle of the page. */
  element?: string | (() => Element)
  title: string
  body: string
  /** Safe UI preparation only, e.g. reveal a tab; never submit a business action. */
  prepare?: () => void
  /** Let staff practise with a field; Next remains available to skip practice. */
  advanceOn?: 'input' | 'change' | 'click'
}

export interface TourProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  steps: TourStep[]
  locale?: Locale
}

// Driver treats strings as HTML. Catalog text is always rendered literally.
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

export function Tour({ open, onOpenChange, steps, locale: picked }: TourProps) {
  const appLocale = useLocale()
  const locale = picked ?? appLocale
  const change = useRef(onOpenChange)
  change.current = onOpenChange

  useEffect(() => {
    if (!open) return
    if (!steps.length) { change.current(false); return }
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const words = KIT_MESSAGES[locale]
    let disposed = false
    let reportedClose = false
    const reportClose = () => {
      if (disposed || reportedClose) return
      reportedClose = true
      change.current(false)
    }
    // Prepare before Driver resolves a selector: a React tab/sheet may mount its target on the next render.
    const go = (index: number): void => {
      if (index < 0 || index >= steps.length) { instance.destroy(); reportClose(); return }
      steps[index]?.prepare?.()
      instance.drive(index)
    }
    const instance = driver({
      animate: !motion?.matches,
      duration: 200,
      smoothScroll: false,
      overlayColor: 'var(--sys-ink)',
      overlayOpacity: 0.35,
      popoverClass: 'kit-tour',
      stagePadding: 6,
      stageRadius: 8,
      allowClose: true,
      // Kit drawers, menus and palettes portal outside the highlighted control.
      allowedElements: '[role="dialog"], [role="menu"], [role="listbox"]',
      // One place alone has nothing before it and nothing to count.
      showProgress: steps.length > 1,
      ...(steps.length > 1 ? {} : { showButtons: ['next' as const, 'close' as const] }),
      nextBtnText: formatMessage(locale, words['tour.next']),
      prevBtnText: formatMessage(locale, words['tour.previous']),
      doneBtnText: formatMessage(locale, words['tour.done']),
      closeBtnLabel: formatMessage(locale, words['tour.close']),
      progressText: formatMessage(locale, words['tour.progress']),
      onNextClick: (_element, _step, { index }) => go((index ?? 0) + 1),
      onPrevClick: (_element, _step, { index }) => go((index ?? 0) - 1),
      onElementMissing: (_element, _step, { index }) => { go((index ?? 0) + 1); return false },
      waitForElement: 1000,
      steps: steps.map((step, index) => ({
        ...(step.element ? { element: step.element } : {}),
        onHighlighted: (element, _step, { signal }) => {
          if (element && step.advanceOn) element.addEventListener(step.advanceOn, () => go(index + 1), { once: true, signal })
        },
        popover: { title: escape(step.title), description: escape(step.body) },
      })),
      onPopoverRender: (popover) => { popover.wrapper.lang = locale },
      onDestroyed: reportClose,
    })
    // The tour owns Escape while open, including above the mobile sidebar drawer or an editable target.
    const onEscape = (event: KeyboardEvent) => {
      if (reportedClose || event.key !== 'Escape' || event.isComposing) return
      event.preventDefault()
      event.stopPropagation()
      instance.destroy()
      // Before Driver's first animation frame there is no active step, so it omits onDestroyed.
      reportClose()
    }
    document.addEventListener('keydown', onEscape, true)
    const updateMotion = () => instance.setConfig({ ...instance.getConfig(), animate: !motion?.matches })
    motion?.addEventListener?.('change', updateMotion)
    try { go(0) } catch { instance.destroy(); reportClose() }
    return () => {
      disposed = true
      document.removeEventListener('keydown', onEscape, true)
      motion?.removeEventListener?.('change', updateMotion)
      instance.destroy()
    }
  }, [open, steps, locale])

  return null
}
