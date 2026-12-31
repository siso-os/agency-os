// origin: siso build. A question that is spoken: the browser's own hearing, where it has one. It is off until somebody turns it on for themselves on this device, since
// most browsers send the sound to whoever makes them to have it turned into words.
import { useEffect, useRef, useState } from 'react'
import { useHouse } from '../base/box.ts'
import { useKeep } from '../goods/use.ts'

interface Heard { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Ear { lang: string; interimResults: boolean; continuous: boolean; onresult: ((event: Heard) => void) | null; onend: (() => void) | null; onerror: ((event: { error: string }) => void) | null; start(): void; stop(): void; abort(): void }
type Makes = new () => Ear
const earOf = (): Makes | undefined => { const all = globalThis as unknown as { SpeechRecognition?: Makes; webkitSpeechRecognition?: Makes }; return all.SpeechRecognition ?? all.webkitSpeechRecognition }

export function useHear(lang: 'en' | 'vi', { onWords, onDone }: { onWords: (words: string) => void; onDone: (words: string) => void }) {
  const off = useHouse().hears === false, [on, setOn] = useKeep<true>('hears'), [hears, setHears] = useState(false), [wrong, setWrong] = useState<'no' | 'nothing'>(), ear = useRef<Ear | null>(null), act = useRef({ onWords, onDone })
  useEffect(() => { act.current = { onWords, onDone } })
  useEffect(() => () => { ear.current?.abort() }, [])
  useEffect(() => { if (off) ear.current?.abort() }, [off])
  const listen = () => {
    const Makes = earOf(); if (!Makes || off) return
    if (ear.current) { ear.current.stop(); return }
    const one = new Makes(); let words = ''
    one.lang = lang === 'vi' ? 'vi-VN' : 'en-US'; one.interimResults = true; one.continuous = false
    one.onresult = ({ results }) => { words = Array.from(results, (each) => each[0]?.transcript ?? '').join(' ').trim(); act.current.onWords(words) }
    one.onerror = ({ error }) => setWrong(error === 'not-allowed' || error === 'service-not-allowed' ? 'no' : 'nothing')
    one.onend = () => { ear.current = null; setHears(false); if (words) act.current.onDone(words) }
    ear.current = one; setWrong(undefined); setHears(true)
    try { one.start() } catch { ear.current = null; setHears(false) }
  }
  return { can: !!earOf() && !off, on: on === true, turn: (next: boolean) => { if (!next) ear.current?.abort(); setOn(next ? true : undefined) }, hears, wrong, listen }
}
