// origin: siso build
// Manages the under-two-second won celebration window so it plays cleanly once per earn or replay key.
import { useEffect, useState } from 'react'

const WON_DURATION_MS = 1650

export function useWon(won: boolean | undefined, wonKey?: string | number): { playing: boolean; cycle: number } {
  const [playing, setPlaying] = useState(Boolean(won))
  const [cycle, setCycle] = useState(0)

  useEffect(() => {
    if (!won) {
      setPlaying(false)
      return
    }
    setCycle((c) => c + 1)
    setPlaying(true)
    const id = window.setTimeout(() => {
      setPlaying(false)
    }, WON_DURATION_MS)
    return () => window.clearTimeout(id)
  }, [won, wonKey])

  return { playing, cycle }
}
