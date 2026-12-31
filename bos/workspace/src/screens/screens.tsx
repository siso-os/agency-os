// origin: siso build. Screens: pages of the app that somebody asked for in a sentence. read.ts makes parts of the words, make.ts puts
// them in place, parts.tsx draws them, and who.ts says for whom they are.
import { Suspense } from 'react'
import { Plus } from 'lucide-react'
import { useAll, useMe, useOne } from '../base/box.ts'
import { late } from '../base/late.ts'
import { DoLink } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { to } from '../base/words.ts'
import { readyOf } from '../ready/at.ts'
import Glimpse from './glimpse.tsx'
import { Maker } from './maker.tsx'
import { ScreenPage } from './screen.tsx'
import { mayChange, screensOf } from './who.ts'
import { useT } from './words.ts'
import '../numbers/numbers.css'
import '../talk/talk.css'
import '../checks/checks.css'
import './screens.css'

const ReadyLook = late(() => import('../ready/table.tsx'))
export default function Screens({ path: [id, sub] }: { path: string[] }) {
  const me = useMe(), all = screensOf(useAll('screen'), me), screen = useOne('screen', id)
  const ready = readyOf(id); if (id && ready && !screen) return <Suspense fallback={null}><ReadyLook id={ready}><ScreenPage id={id} look /></ReadyLook></Suspense>
  if (id === 'new' || (!id && !all.length)) return <Maker key="new" asked={id === 'new'} />
  if (id && sub === 'change' && screen && mayChange(screen, me)) return <Maker key={id} screen={screen} />
  return id ? <ScreenPage key={id} id={id} wall={sub === 'wall'} /> : <List />
}
function List() {
  const t = useT(), me = useMe(), all = screensOf(useAll('screen'), me)
  return (
    <div className="ws-sheet ws-scr-list">
      <Head title={t.title}><DoLink icon={<Plus aria-hidden="true" />} label={t.make} href={to('screens', 'new')} /></Head>
      <Glimpse screens={all} at={(id) => to('screens', id)} />
    </div>
  )
}
