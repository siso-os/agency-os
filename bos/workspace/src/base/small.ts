// origin: siso build. The small pictures of the lists somebody chooses from, each about 5 KB. bos/bin/small-pictures.mjs makes them. Fetched with the first list that opens (art-late.ts).
import type { Hour } from './sky/plates.ts'

const FILES = import.meta.glob<string>('./small/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })
const file = (name: string) => FILES[`./small/${name}.webp`]
/** The small picture of a ground, by the name `Ground` takes. A place is painted at the hour it is; an hour with no painting of its own shows noon. Undefined: it has none, because it is drawn. */
export function smallOf(cover: string, hour: Hour): string | undefined {
  if (cover.startsWith('world:')) return file(`world-${cover.slice(6)}-${hour}`) ?? file(`world-${cover.slice(6)}-noon`)
  if (cover.startsWith('clay:')) return file(`clay-${cover.slice(5)}`)
  return cover.startsWith('master:') ? file(`cover-${cover.slice(7)}`) : file(`kit-${cover.replaceAll(' ', '-')}`)
}
