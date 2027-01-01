// origin: siso build. What Staff training keeps: a course (`traintrack`), a lesson as it stands now (`trainlesson`) and one person's go at one version of it (`trainattempt`).
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Attempt, Lesson, Track } from './model.ts'

interface Kept { id: string; by: string; at: number }
export type TrainTrack = Track & Kept
export type TrainLesson = Lesson & Kept
export type TrainAttempt = Attempt & Kept

export const training = defineModuleKinds({
  id: 'training',
  // Data kinds stay registered so existing training records remain readable after the separate screen folded into Learn.
  kinds: {
    traintrack: kind<TrainTrack>(null, { href: () => to('training'), name: (one) => one.title }),
    trainlesson: kind<TrainLesson>(null, { href: () => to('training'), name: (one) => one.title }),
    trainattempt: kind<TrainAttempt>(null, { href: () => to('training'), name: (one) => one.lesson }),
  },
})
