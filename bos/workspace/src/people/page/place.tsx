// origin: siso build. Somebody's place: the painting they chose, lit by the hour it is where they are. Whoever chose none has one of the
// places by their name, always the same one, and never a town: beside "Dubai, 3 h behind" a town reads as theirs.
import { WORLD_FILES, type WorldName } from '@siso-blocks/bos/scenery'
import { useHouse } from '../../base/box.ts'
import { Ground } from '../../base/parts.tsx'
import { skyOf } from '../../base/sky/hour.ts'
import { mixOf, type Hour } from '../../base/sky/plates.ts'
import { WORLDS, isWorld } from '../../base/sky/worlds.ts'
import { Toned } from '../../base/toned.tsx'
import './page.css'

type Links = Record<Hour, string>
const PLACES: ReadonlyMap<string, Links> = new Map<string, Links>([...WORLDS.map((one) => [one.id, one.links] as const), ...(Object.keys(WORLD_FILES) as WorldName[]).filter((id) => !WORLDS.some((one) => one.id === id)).map((id) => [id, WORLD_FILES[id]] as const)])
const NAMES = [...PLACES.keys()], TOWNS = new Set<string>(['city', 'street'] satisfies WorldName[]), LANDS = NAMES.filter((id) => !TOWNS.has(id))
const byName = (who: string) => { const sum = [...who].reduce((all, one) => (all * 31 + one.charCodeAt(0)) % 9973, 7), id = NAMES[sum % NAMES.length]!; return TOWNS.has(id) ? LANDS[sum % LANDS.length] : id }
export const placeFor = (cover: string | undefined, who: string): string | undefined => (isWorld(cover) ? cover!.slice(6) : cover ? undefined : byName(who))

export function PlaceOf({ cover, who, zone, now }: { cover?: string; who: string; zone: string; now: number }) {
  const { look } = useHouse(), place = placeFor(cover, who), links = place ? PLACES.get(place) ?? PLACES.get(NAMES[0]!)! : undefined
  if (!links) return <Ground cover={cover} deep />
  const mix = mixOf(skyOf(now, zone), now)
  return look === 'harbour'
    ? <span className="ws-person-place" data-photo="light" data-hour={mix.near} aria-hidden="true"><img src={links[mix.near]} alt="" draggable={false} />{mix.share > .04 ? <img src={links[mix.far]} alt="" draggable={false} style={{ opacity: mix.share }} /> : null}</span>
    : <Toned master={links[mix.near]} className="ws-person-place" />
}
