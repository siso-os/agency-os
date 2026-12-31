// origin: siso build. The one who is played speaks with the voice the device brings. Without one they only write.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useKeep } from '../goods/use.ts'
import type { Lang } from '../base/model.ts'

const speech = () => globalThis.speechSynthesis as SpeechSynthesis | undefined
const hear = (run: () => void) => { speech()?.addEventListener?.('voiceschanged', run); return () => speech()?.removeEventListener?.('voiceschanged', run) }
const many = () => speech()?.getVoices().length ?? 0
export function useVoice(lang: Lang, words: string | undefined) {
  const count = useSyncExternalStore(hear, many, () => 0), voice = count ? speech()!.getVoices().find((one) => one.lang.toLowerCase().startsWith(lang)) : undefined, [on, setOn] = useKeep<true>('coach-aloud'), said = useRef('')
  useEffect(() => {
    if (!on || !voice || !words || said.current === words) return
    said.current = words; speech()!.cancel(); const one = new SpeechSynthesisUtterance(words); one.voice = voice; one.lang = voice.lang; speech()!.speak(one)
  }, [on, voice, words])
  useEffect(() => () => speech()?.cancel(), [])
  return { can: !!voice, on: on === true, turn: () => { if (on) speech()?.cancel(); setOn(on ? undefined : true) } }
}
