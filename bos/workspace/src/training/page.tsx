// origin: siso build. Staff training: the lessons for each role and team, and who has read which version. What is written here is kept for everybody.
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { keepTraining } from './acts.ts'
import { TrainingLibrary } from './library.tsx'

export default function TrainingPage() {
  const box = useBox(), tracks = useAll('traintrack'), lessons = useAll('trainlesson'), attempts = useAll('trainattempt')
  const data = useMemo(() => ({ tracks, lessons, attempts }), [tracks, lessons, attempts])
  return <TrainingLibrary data={data} onChange={(next) => keepTraining(box, data, next)} />
}
