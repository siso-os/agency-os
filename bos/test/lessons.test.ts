// origin: siso build. Validates the lessons ledger against real test files and unique planted-fault anchors.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseLessons, queryLessonsByArea, validateLessons } from './lessons.ts'

const BOS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

describe('lessons ledger', () => {
  it('validates every entry in lessons.json against the repo', () => {
    const lessons = parseLessons(readFileSync(join(BOS_ROOT, 'test/lessons.json'), 'utf8'))
    expect(lessons.length).toBeGreaterThanOrEqual(25)
    expect(validateLessons(lessons, BOS_ROOT)).toEqual([])
    expect(queryLessonsByArea(lessons, 'money').length).toBeGreaterThanOrEqual(10)
    expect(queryLessonsByArea(lessons, 'money/fx').map((l) => l.id)).toEqual(['LESSON-001', 'LESSON-005', 'LESSON-006'])
  })

  it('rejects bad guards, duplicate ids, and missing plant anchors', () => {
    const bad = parseLessons(JSON.stringify({
      lessons: [{
        id: 'BAD-1',
        area: 'money',
        category: 'test',
        symptom: 's',
        rootCause: 'r',
        invariant: 'i',
        machineGuard: 'workspace/src/server/rates.ts',
        safeToDeleteWhen: 'never',
        plant: { file: 'workspace/src/server/rates.ts', search: 'DOES_NOT_EXIST', replace: 'x' },
      }],
    }))
    const issues = validateLessons(bad, BOS_ROOT).map((x) => x.problem)
    expect(issues.some((p) => p.includes('LESSON-001'))).toBe(true)
    expect(issues.some((p) => p.includes('.test.ts'))).toBe(true)
    expect(issues.some((p) => p.includes('plant.search not found'))).toBe(true)
  })
})
