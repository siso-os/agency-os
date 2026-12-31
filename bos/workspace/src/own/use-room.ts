// origin: siso build. What the room of another app's screen (`room.tsx`) keeps right while it is open.
import { useEffect, useLayoutEffect } from 'react'
import { setLocale, useLocale } from '@siso-blocks/ui'

/** `back` once the page is left. */
export const useBackAfter = (back: () => void) => useLayoutEffect(() => back, [back])
/** It may keep a language of its own. In here the house's holds. */
export function useHouseLang(lang: 'en' | 'vi') { const said = useLocale(); useEffect(() => { if (said !== lang) setLocale(lang) }, [lang, said]) }
/** A dialog, menu or toast is drawn at the end of <body>, outside the room. What is added there while its page is open is marked as its own too. */
export function useMarked() {
  useEffect(() => {
    const mark = (node: Node) => { if (node instanceof HTMLElement && node.id !== 'root' && !/^(SCRIPT|STYLE|LINK)$/.test(node.tagName)) node.dataset.ownPage = '' }
    const watch = new MutationObserver((all) => { for (const one of all) one.addedNodes.forEach(mark) })
    watch.observe(document.body, { childList: true })
    return () => { watch.disconnect(); for (const one of document.querySelectorAll<HTMLElement>('body > [data-own-page]')) delete one.dataset.ownPage }
  }, [])
}
