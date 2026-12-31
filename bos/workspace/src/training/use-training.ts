// origin: siso build. Keep the workspace identity and its roster out of the rendering components.
import { useAll, useHouse } from '../base/box.ts'
import type { Action, Training } from './model.ts'
import { applyTraining, trainingView } from './rules.ts'

export function useTraining(data: Training) {
  const { me, lang } = useHouse()
  const people = useAll('person')
  const view = trainingView(data, people, me)
  const options = (key: 'team' | 'role') => [...new Set(people.map(person => person[key]).filter(Boolean))].sort()
  return {
    ...view, me, lang, roles: view.author ? options('role') : [], teams: view.author ? options('team') : [],
    apply: (action: Action) => applyTraining(data, people, me, action),
  }
}
