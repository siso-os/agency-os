// origin: siso build. The book and open roster record share the same photos, in the same order.
import type { Talent } from './kinds.ts'

export function portfolio(one: Pick<Talent, 'photo' | 'photos'>) {
  const all = [...new Set([one.photo, ...(one.photos ?? [])].filter((each): each is string => !!each))]
  const without = (src: string) => all.filter(other => other !== src)
  return { all, without, first: (src: string) => [src, ...without(src)], other: one.photo ? without(one.photo) : all }
}
