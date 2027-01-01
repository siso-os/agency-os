// origin: siso build. The front door of learn: lightweight triggers, first-week card, and lazy in-page help drawer.
import { Suspense, useEffect } from 'react'
import { late } from '../base/late.ts'
import { closeLearn, setLearnNotesHost, useLearnState } from './state.ts'

export { FirstWeek } from './first-week.tsx'
export { HowTo } from './how-to.tsx'
export {
  closeLearn,
  LearnHostContext,
  openLearn,
  recordLearnAct,
  recordLearnVisit,
  useLearnHost,
  useLearnNotesHost,
  useLearnState,
  trainingFolded,
  useTrainingRedirect,
} from './state.ts'

const LazyHelpDrawer = late(() => import('./help-drawer.tsx'))

export function LearnDrawer(props: { pageId: string; pageLabel?: string }) {
  const { open } = useLearnState()
  useEffect(() => () => { closeLearn(); setLearnNotesHost(null) }, [])
  if (!open) return null
  return <Suspense fallback={null}><LazyHelpDrawer {...props} /></Suspense>
}
