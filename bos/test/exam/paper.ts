// Lays the papers of the exam (`paper.json`) before the module: a business as each case has it, and the paper it asks for.
import { readFileSync } from 'node:fs'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../../workspace/src/bare.ts'
import { Box } from '../../workspace/src/base/box.ts'
import { memorySource } from '../../workspace/src/base/browser.ts'
import { write } from '../../workspace/src/docs/write.ts'
import { openFace, type Faces, type Letters, type Weight } from '../../workspace/src/print/face.ts'
import type { Wish } from '../../workspace/src/print/papers.ts'

type Any = Record<string, unknown>
export interface Case { name: string; house: Any; held: Record<string, Any[]>; wish: Wish; /** It has to run over more than one page. */ pages?: boolean }
export const cases = JSON.parse(readFileSync(new URL('./paper.json', import.meta.url), 'utf8')) as Case[]
export const NOW = Date.parse('2026-12-24T10:00:00Z')

const lines = (all: Any[]) => all.flatMap(({ times, ...one }) => Array.from({ length: Number(times ?? 1) }, (_, n) => ({ ...one, words: String(one.words).replace('{n}', String(n + 1)) }))).map((one, n) => ({ id: `l${n}`, ...one }))
export function boxOf({ house, held }: Case): Box {
  const start = bare(), base = start.house![0]!, me = base.me, money = { currency: house.currency, by: me, at: NOW }, own: Record<string, (one: Any, n: number) => Any> = {
    bill: (one) => ({ ...money, ...one, lines: lines(one.lines as Any[]) }),
    order: (one) => ({ ...money, steps: [], ...one, lines: lines(one.lines as Any[]) }),
    payment: ({ day, ...one }) => ({ ...money, for: 'part', ...one, at: Date.parse(`${String(day)}T09:00:00Z`) }),
    doc: ({ words, ...one }, n) => ({ parent: null, order: n, by: me, at: NOW, made: NOW, body: write(String(words)), ...one }),
    table: (one, n) => ({ icon: 'Table2:info', one: 'row', order: n, by: me, at: NOW, views: [{ id: 'v', name: String(one.name), kind: 'grid', tests: [], sort: [], hidden: [] }], ...one }),
    row: (one, n) => ({ order: n, by: me, at: NOW, made: NOW, ...one }),
  }
  setLocale(house.lang as 'en' | 'vi')
  const all = { ...start, ...Object.fromEntries(Object.entries(held).map(([kind, some]) => [kind, some.map(own[kind]!)])), house: [{ ...base, ...house, zone: 'UTC' }] }
  return new Box(memorySource(), all as never)
}
const FILES: Record<Weight, string> = { plain: '400Regular/BeVietnamPro_400Regular', bold: '600SemiBold/BeVietnamPro_600SemiBold', slant: '400Regular_Italic/BeVietnamPro_400Regular_Italic' }
const from = (file: string) => new Uint8Array(readFileSync(new URL(`../../../node_modules/@expo-google-fonts/be-vietnam-pro/${file}.ttf`, import.meta.url)))
export const letters = Object.fromEntries(Object.entries(FILES).map(([as, file]) => [as, from(file)])) as Letters
export const faces = Object.fromEntries(Object.entries(letters).map(([as, bytes]) => [as, openFace(bytes)])) as Faces
