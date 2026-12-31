import { useEffect } from 'react'

/** Runs `again` at once, and once more every `ms` for as long as `away` stays true. `turn` is what came back last: each answer starts the next wait. */
export function useAgain(again: () => void, away: boolean, turn: unknown, ms: number): void {
  useEffect(() => { again() }, [again])
  useEffect(() => {
    if (!away) return
    const wait = setTimeout(again, ms)
    return () => clearTimeout(wait)
  }, [away, turn, again, ms])
}
