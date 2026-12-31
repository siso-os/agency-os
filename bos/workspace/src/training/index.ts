// origin: siso build. Public entry for a host workspace.
export { default } from './page.tsx'
export { TrainingLibrary } from './library.tsx'
export { applyTraining, trainingView } from './rules.ts'
export { emptyTraining } from './model.ts'
export type { Action, Attempt, Lesson, Member, Track, Training } from './model.ts'
