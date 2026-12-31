// origin: siso build. Self-proving lessons ledger: each recorded lesson names its guard test, optional exact fault to plant,
// and when the rule may safely be removed. Pure, zero external deps.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, sep } from 'node:path'

const FIELDS = ['id', 'area', 'category', 'symptom', 'rootCause', 'invariant', 'machineGuard', 'safeToDeleteWhen'] as const
type Field = (typeof FIELDS)[number]
export interface Plant { readonly file: string; readonly search: string; readonly replace: string }
export type Lesson = { readonly [K in Field]: string } & { readonly sourceFile?: string; readonly plant?: Plant }
export interface LessonIssue { readonly id: string; readonly problem: string }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const ID_RE = /^LESSON-\d{3,}$/

function readPlant(raw: unknown, index: number): Plant {
  const { file, search, replace } = isRecord(raw) ? raw : {}
  if (typeof file !== 'string' || typeof search !== 'string' || typeof replace !== 'string' || !file || !search || search === replace) {
    throw new Error(`lessons[${index}].plant: want { file, search, replace }, with replace differing from search`)
  }
  return { file, search, replace }
}

export function parseLessons(text: string): Lesson[] {
  const doc: unknown = JSON.parse(text)
  if (!isRecord(doc) || !Array.isArray(doc['lessons'])) throw new Error('lessons ledger: want { "lessons": [...] }')
  return doc['lessons'].map((raw: unknown, index: number): Lesson => {
    if (!isRecord(raw)) throw new Error(`lessons[${index}]: want an object`)
    const out: Partial<Record<Field, string>> = {}
    for (const f of FIELDS) {
      if (typeof raw[f] !== 'string') throw new Error(`lessons[${index}].${f}: want a string`)
      out[f] = raw[f]
    }
    const sourceFile = raw['sourceFile']
    if (sourceFile !== undefined && typeof sourceFile !== 'string') throw new Error(`lessons[${index}].sourceFile: want a string`)
    const plant = raw['plant'] === undefined ? undefined : readPlant(raw['plant'], index)
    return {
      ...(out as Record<Field, string>),
      ...(sourceFile === undefined ? {} : { sourceFile }),
      ...(plant === undefined ? {} : { plant }),
    }
  })
}

export function repoFileProblem(path: string, root: string): string | null {
  if (!path.trim()) return 'is empty'
  if (path.includes('\\')) return `${path} has a backslash`
  if (isAbsolute(path)) return `${path} is absolute`
  if (path.split('/').includes('..')) return `${path} leaves the repo`
  const full = join(root, path)
  if (!existsSync(full)) return `${path} does not exist`
  const real = realpathSync(full), top = realpathSync(root)
  if (real === top || !real.startsWith(`${top}${sep}`)) return `${path} resolves outside the repo`
  if (!statSync(real).isFile()) return `${path} is not a file`
  return null
}

export function validateLessons(lessons: readonly Lesson[], root: string): LessonIssue[] {
  const issues: LessonIssue[] = [], seen = new Set<string>()
  lessons.forEach((l, i) => {
    const id = l.id.trim() || `#${i}`
    for (const f of FIELDS) if (!l[f].trim()) issues.push({ id, problem: `${f} is empty` })
    if (l.id.trim() && !ID_RE.test(l.id)) issues.push({ id, problem: 'id must look like LESSON-001' })
    if (seen.has(l.id)) issues.push({ id, problem: 'duplicate id' })
    seen.add(l.id)
    if (l.machineGuard.trim() && !l.machineGuard.endsWith('.test.ts')) issues.push({ id, problem: `machineGuard ${l.machineGuard} must end with .test.ts` })
    const g = repoFileProblem(l.machineGuard, root); if (g) issues.push({ id, problem: `machineGuard ${g}` })
    if (l.sourceFile !== undefined) { const s = repoFileProblem(l.sourceFile, root); if (s) issues.push({ id, problem: `sourceFile ${s}` }) }
    if (l.plant) {
      const p = repoFileProblem(l.plant.file, root)
      if (p) issues.push({ id, problem: `plant.file ${p}` })
      else {
        const text = readFileSync(join(root, l.plant.file), 'utf8')
        const idx = text.indexOf(l.plant.search)
        if (idx < 0) issues.push({ id, problem: 'plant.search not found in file' })
        else if (text.indexOf(l.plant.search, idx + l.plant.search.length) >= 0) issues.push({ id, problem: 'plant.search matches more than once' })
      }
    }
  })
  return issues
}

export function queryLessonsByArea(lessons: readonly Lesson[], area: string): Lesson[] {
  const want = area.trim().toLowerCase()
  if (!want) return []
  return lessons.filter((l) => { const a = l.area.toLowerCase(); return a === want || a.startsWith(`${want}/`) })
}
