// origin: siso build. What may stand behind the greeting, as the studio offers it: the places that know the hour first, then a few quiet grounds.
import { GROUNDS } from '@siso-blocks/bos'
import { useHouse } from '../base/box.ts'
import { WORLDS } from '../base/sky/worlds.ts'

/** Every place there is by then: a new one is a folder in base/worlds, and nothing here has to know of it. */
export function usePlaces(): { ground: string; name: string }[] {
  const vi = useHouse().lang === 'vi'
  return [
    ...WORLDS.map((one) => ({ ground: `world:${one.id}`, name: vi ? one.vi : one.en })),
    ...GROUNDS.slice(0, 5).map((one) => ({ ground: one.name as string, name: vi && 'vi' in one.about ? String(one.about.vi) : one.about.en })),
  ]
}
