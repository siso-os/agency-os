// uihub: siso:bos-my-desk
import { Suspense } from 'react'
import { Coffee } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useMe } from '../base/box.ts'
import { late } from '../base/late.ts'
import type { Person } from '../base/model.ts'
import { go, to, words } from '../base/words.ts'

import { canVisit } from './layout.ts'

const Room = late(() => import('./room.tsx'), 'large')
const useT = words({ mine: 'My desk', visit: 'Desk' }, { mine: 'Bàn của tôi', visit: 'Bàn' })
export function Desk({ person }: { person: Person }) {
  const t = useT(), viewer = useMe(), mine = viewer.id === person.id
  if (!canVisit(viewer, person)) return null
  return <Button variant="outline" nativeButton={false} render={<a href={to('people', person.id, 'desk')} />}><Coffee aria-hidden />{mine ? t.mine : t.visit}</Button>
}
export function DeskPage({ person }: { person: Person }) {
  return <Suspense fallback={null}><Room key={person.id} person={person} close={id => go('people', id)} /></Suspense>
}
