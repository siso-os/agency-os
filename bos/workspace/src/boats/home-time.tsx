// uihub: siso:agency-os
import { lazy, Suspense, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { departure, overnight } from './leaving.ts'
const Dusk = lazy(() => import('./dusk.tsx'))
const useT = words({ ask: 'Going home?' }, { ask: 'Về nhà nhé?' })

export default function HomeTime({ start, at, done }: { start: number; at: number; done: () => void }) {
  const box = useBox(),
    t = useT()
  const [choice, setChoice] = useState(() =>
    overnight(start, at)
      ? 'break'
      : departure(
          box.me,
          at,
          box.all('shift'),
          box.all('duty').flatMap((d) => (d.told && !d.off ? [d.told] : [])),
        ),
  )
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 800)
    return () => clearTimeout(timer)
  }, [])
  useEffect(() => {
    if (choice === 'home') return
    const timer = setTimeout(done, choice === 'break' ? 950 : 6500)
    return () => clearTimeout(timer)
  }, [choice])
  if (!ready || choice === 'break') return null
  if (choice === 'ask')
    return (
      <button className="pc-going" type="button" onClick={() => setChoice('home')}>
        {t.ask}
      </button>
    )
  return (
    <Suspense fallback={null}>
      <Dusk at={at} done={done} />
    </Suspense>
  )
}
