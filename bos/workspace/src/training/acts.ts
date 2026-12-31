// origin: siso build. Puts what the library changed into the one kept store: only the records that are new or different, together.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import type { Training } from './model.ts'

export function keepTraining(box: Box, data: Training, next: Training) {
  const now = Date.now()
  const changed = <T extends object>(before: readonly T[], after: readonly T[]) => after.filter((one) => !before.includes(one))
  box.together(() => {
    for (const one of changed(data.tracks, next.tracks)) {
      const had = box.all('traintrack').find((each) => each.code === one.code)
      box.put('traintrack', { ...one, id: had?.id ?? newId(), by: box.me, at: had?.at ?? now })
    }
    for (const one of changed(data.lessons, next.lessons)) {
      const had = box.all('trainlesson').find((each) => each.code === one.code)
      box.put('trainlesson', { ...one, id: had?.id ?? newId(), by: box.me, at: had?.at ?? now })
    }
    for (const one of changed(data.attempts, next.attempts)) {
      const had = box.all('trainattempt').find((each) => each.staff === one.staff && each.lesson === one.lesson && each.version === one.version)
      box.put('trainattempt', { ...one, id: had?.id ?? newId(), by: box.me, at: had?.at ?? now })
    }
  })
}
