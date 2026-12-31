// origin: siso build. Reads the paper out with the voice the device brings. A device without one never shows the button.
import { useEffect, useState, useSyncExternalStore } from 'react'

const speech = () => globalThis.speechSynthesis as SpeechSynthesis | undefined
const hear = (run: () => void) => { speech()?.addEventListener?.('voiceschanged', run); return () => speech()?.removeEventListener?.('voiceschanged', run) }
const many = () => speech()?.getVoices().length ?? 0
/** `at` is the line that is being read. */
export function useAloud(lines: string[], lang: 'en' | 'vi') {
  const [at, setAt] = useState<number>(), voices = useSyncExternalStore(hear, many, () => 0), tag = lang === 'vi' ? 'vi-VN' : 'en-GB'
  const can = voices > 0 && !!speech()?.getVoices().some((one) => one.lang.toLowerCase().startsWith(lang))
  useEffect(() => () => speech()?.cancel(), [])
  const stop = () => { speech()?.cancel(); setAt(undefined) }
  const start = () => {
    stop()
    lines.forEach((line, n) => {
      const read = new SpeechSynthesisUtterance(line)
      read.lang = tag; read.onstart = () => setAt(n)
      if (n === lines.length - 1) read.onend = () => setAt(undefined)
      speech()!.speak(read)
    })
  }
  return { can, at, start, stop }
}
