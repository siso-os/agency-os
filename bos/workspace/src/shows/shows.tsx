// origin: siso build. Shows module router: #shows (floor), #shows/new, #shows/<id> (run sheet), #shows/<id>/host (dark phone stage).
import { useOne } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { ShowsFloor } from './floor.tsx'
import { ShowHost } from './host.tsx'
import { ShowOverlayView } from './overlay.tsx'
import { ShowRunSheet } from './run-sheet.tsx'
import { useT } from './words.ts'
import './shows.css'

export default function Shows({ path: [first, second] }: { path: string[] }) {
  const t = useT()
  const show = useOne('show', first && first !== 'new' ? first : undefined)

  if (!first || first === 'new') {
    return <ShowsFloor openNew={first === 'new'} />
  }

  if (!show) {
    return <NotHere title={t.gone} back={['shows']} backLabel={t.backToFloor} />
  }

  if (second === 'host') return <ShowHost show={show} />
  if (second === 'overlay') return <ShowOverlayView show={show} />
  return <ShowRunSheet show={show} tab={second ?? 'run'} />
}
