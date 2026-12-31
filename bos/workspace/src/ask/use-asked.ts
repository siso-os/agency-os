// origin: siso build. Words the search was given, asked as soon as they arrive: once for each time it hands some over.
import { useEffect, useRef } from 'react'

export function useAsked(asked: { words: string } | undefined, ask: (words: string) => void): void {
  const now = useRef(ask); now.current = ask
  useEffect(() => { if (asked?.words) now.current(asked.words) }, [asked])
}
