// @vitest-environment node
// The made-up shop has its four teams as departments, and it teaches: a course for everybody, one for the counters and one for the back store. Every go at a lesson is by somebody it is for, in the
// past, and finished only where every step is ticked; and the four ways a lesson can stand are all there to see.
import { describe, expect, it } from 'vitest'
import { DEPT_ROOM_IDS } from '../workspace/src/departments/engine.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { trainingShop } from '../workspace/src/sample/shop/training.ts'
import { assigned, trainingView } from '../workspace/src/training/rules.ts'

describe.each(['en', 'vi'] as const)('the shop’s lessons in %s', (lang) => {
  it.each([new Date(2027, 0, 1, 0, 20), new Date(2026, 6, 14, 16, 5)])('stand as they should on %s', async (when) => {
    const now = when.getTime(), held = await shop({ house: { lang }, now, orders: 40 }), { traintrack: tracks, trainlesson: lessons, trainattempt: attempts } = trainingShop(held, now, lang) as Required<ReturnType<typeof trainingShop>>
    expect(held.traintrack?.map((one) => one.code)).toEqual(tracks.map((one) => one.code)); expect(tracks.length).toBe(3)
    for (const one of lessons) { expect(tracks.map((each) => each.code)).toContain(one.track); expect(one.steps.length, one.code).toBeGreaterThan(1) }
    for (const go of attempts) {
      const lesson = lessons.find((one) => one.code === go.lesson)!, person = held.person!.find((one) => one.id === go.staff)!
      expect(assigned(person, lesson), go.id).toBe(true); expect(go.version).toBeLessThanOrEqual(lesson.version); expect(go.startedAt).toBeLessThanOrEqual(go.at); expect(go.at, go.id).toBeLessThanOrEqual(now)
      expect(go.completedAt != null, go.id).toBe(go.checked.length === lesson.steps.length)
    }
    expect(new Set(attempts.map((go) => go.id)).size).toBe(attempts.length)
    const { matrix } = trainingView({ tracks, lessons, attempts }, held.person!, 'nora')
    expect([...new Set(matrix.flatMap((one) => one.cells.flatMap((cell) => cell.result?.state ?? [])))].sort()).toEqual(['complete', 'new', 'refresh', 'started'])
  })
  it('puts everybody but the owner in one department, led by somebody of it', async () => {
    const now = Date.UTC(2026, 6, 14, 16), held = await shop({ house: { lang }, now, orders: 40 }), crew = held.person!.filter((one) => !one.agent && !one.left && one.access !== 'owner').map((one) => one.id)
    expect(held.department!.flatMap((one) => one.people).sort()).toEqual(crew.sort())
    for (const one of held.department!) { expect(one.people, one.id).toContain(one.head); expect(DEPT_ROOM_IDS as readonly string[]).toContain(one.room); expect(one.name).toBe(one.teams[0]) }
  })
})
