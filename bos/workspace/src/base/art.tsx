// origin: siso build. The drawn families a page sets in by name, with the props they have in the blocks: scenes, grounds, moments, awards, the agents as
// characters, the company as a building. Each family comes when a page first shows one of it, and its room is kept until then, so nothing on the page moves.
import { useSyncExternalStore, type ComponentProps, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { Live } from '@siso-blocks/bos/ui'
import { family, hears, type Families } from './art-late.ts'
import { useHouse } from './box.ts'

const never = () => undefined, deaf = () => never
/** With no name nothing is fetched: for whoever only sometimes needs one. */
export const useFamily = <K extends keyof Families>(name: K | undefined): Families[K] | undefined => useSyncExternalStore(name ? hears[name] : deaf, () => (name ? family(name) : undefined), never)
const Room = ({ style, className }: { style?: CSSProperties; className?: string }) => <span aria-hidden="true" className={['ws-art-room', className].filter(Boolean).join(' ')} style={{ display: 'inline-block', flex: 'none', ...style }} />

/** One part of a family under its own name. `room`: what stands there until it has come, of the same size. */
function late<K extends keyof Families, P extends object>(name: K, of: (all: Families[K]) => ComponentType<P>, room: (props: P) => ReactNode) {
  return function Late(props: P) {
    const all = useFamily(name)
    if (!all) return room(props)
    const Part = of(all)
    return <Part {...props} />
  }
}
type Of<K extends keyof Families, N extends keyof Families[K]> = Families[K][N] extends ComponentType<infer P> ? P & object : never
const square = (size: number) => ({ className, style }: { size?: number | string; className?: string; style?: CSSProperties } & Record<string, unknown>, given?: number | string) => <Room className={className} style={{ inlineSize: given ?? size, blockSize: given ?? size, ...style }} />
const box = (size: number) => (props: { size?: number | string; className?: string; style?: CSSProperties }) => square(size)({ className: props.className, style: props.style }, props.size)

/** A place, 480 × 300. It plays its one movement when it comes. */
export const Scenery = late<'scenery', Of<'scenery', 'Scenery'>>('scenery', (all) => all.Scenery, ({ width = 480, className }) => <Room className={['sc-scenery', className].filter(Boolean).join(' ')} style={{ inlineSize: width, aspectRatio: '480 / 300' }} />)
/** A brand-tinted soft-3D clay spot hosted outside the app bundle. */
export const ClaySpot = late<'scenery', Of<'scenery', 'ClaySpot'>>('scenery', (all) => all.ClaySpot, (props) => box(160)({ size: props.size, className: props.className, style: props.style }))
/** The scene of a cut-paper card, in a room of its own size. */
export const PaperScene = late<'cards', Of<'cards', 'PaperScene'>>('cards', (all) => all.PaperScene, ({ className, small }) => <Room className={['lv-scene', className].filter(Boolean).join(' ')} style={{ aspectRatio: '4 / 3', ...(small ? { inlineSize: 104 } : {}) }} />)
/** A machined isometric object (12 system + 6 business) drawn in the look's tokens. */
export const MachinedObject = late<'scenery', Of<'scenery', 'MachinedObject'>>('scenery', (all) => all.MachinedObject, (props) => box(96)({ size: props.size, className: props.className, style: props.style }))
/** What lies under a cover, a head or a whole page. Stands behind everything in the box it is put in. */
export const Ground = late<'grounds', Of<'grounds', 'Ground'>>('grounds', (all) => all.Ground, () => null)

/** Something that has just happened: sent, paid, packed, late, … Plays once and rests as a clear mark. */
export const Moment = late<'moments', Of<'moments', 'Moment'>>('moments', (all) => all.Moment, box(96))
/** Progress ring with a light lap on each step and burst warmth glow. */
export const RingLap = late<'moments', Of<'moments', 'RingLap'>>('moments', (all) => all.RingLap, (props) => box(84)({ size: props.size, className: props.className, style: props.style }))
/** One light sweep round a sheet's edge when a goal is reached. */
export const EdgeLight = late<'moments', Of<'moments', 'EdgeLight'>>('moments', (all) => all.EdgeLight, () => null)
/** What is still going on. */
export const Waiting = late<'moments', Of<'moments', 'Waiting'>>('moments', (all) => all.Waiting, box(44))
export const Pulse = late<'moments', Of<'moments', 'Pulse'>>('moments', (all) => all.Pulse, box(10))
/** A figure that rolls when it becomes another. `plain`: the figure as the page writes it, and that is what stands there; the rest says what it is of. */
export function Rolling({ plain, className, style }: ComponentProps<Families['moments']['Rolling']> & { plain: string | number }) {
  return <Live className={className} style={style}>{String(plain)}</Live>
}

export const Award = late<'awards', Of<'awards', 'Award'>>('awards', (all) => all.Award, (props) => box(96)({ size: props.size }))
export const AwardCard = late<'awards', Of<'awards', 'AwardCard'>>('awards', (all) => all.AwardCard, () => <Room style={{ inlineSize: 240, blockSize: 300 }} />)
export const AwardWall = late<'awards', Of<'awards', 'AwardWall'>>('awards', (all) => all.AwardWall, () => <Room style={{ inlineSize: '100%', blockSize: 320 }} />)
export const Cabinet = late<'awards', Of<'awards', 'Cabinet'>>('awards', (all) => all.Cabinet, () => <Room style={{ inlineSize: '100%', blockSize: 232 }} />)
export const TrophyArt = late<'awards', Of<'awards', 'TrophyArt'>>('awards', (all) => all.TrophyArt, () => <Room style={{ inlineSize: 'var(--aw-size, 104px)', aspectRatio: '1' }} />)
export const LiftOut = late<'awards', Of<'awards', 'LiftOut'>>('awards', (all) => all.LiftOut, () => <Room style={{ inlineSize: 340, maxInlineSize: '100%', aspectRatio: '1' }} />)
export const TurningTrophy = late<'awards', Of<'awards', 'TurningTrophy'>>('awards', (all) => all.TurningTrophy, () => <Room style={{ inlineSize: 340, maxInlineSize: '100%', aspectRatio: '1' }} />)
export const Level = late<'awards', Of<'awards', 'Level'>>('awards', (all) => all.Level, (props) => box(72)({ size: props.size }))
export const Streak = late<'awards', Of<'awards', 'Streak'>>('awards', (all) => all.Streak, (props) => box(64)({ size: props.size }))
export const Rank = late<'awards', Of<'awards', 'Rank'>>('awards', (all) => all.Rank, (props) => box(48)({ size: props.size }))
export const QuestBar = late<'awards', Of<'awards', 'QuestBar'>>('awards', (all) => all.QuestBar, () => <Room style={{ inlineSize: '100%', blockSize: 56 }} />)

/** An agent as a character, and how it is doing. */
export const Crew = late<'crew', Of<'crew', 'Crew'>>('crew', (all) => all.Crew, ({ size = 96, bust, className }) => <Room className={className} style={{ inlineSize: size, blockSize: bust ? size : Math.round((size * 112) / 96) }} />)
export const CrewLine = late<'crew', Of<'crew', 'CrewLine'>>('crew', (all) => all.CrewLine, ({ size = 44, bust, className }) => <Room className={className} style={{ blockSize: bust ? size : Math.round((size * 112) / 96) }} />)

/** The company, one room for each department, with what is going on in it. */
export const Building = late<'rooms', Of<'rooms', 'Building'>>('rooms', (all) => all.Building, () => <Room style={{ inlineSize: '100%', aspectRatio: '16 / 9' }} />)
/** One department's room, for the head of its page. */
export const DeptRoom = late<'rooms', Of<'rooms', 'Room'>>('rooms', (all) => all.Room, () => <Room style={{ inlineSize: '100%', aspectRatio: '8 / 5' }} />)

/** An icon that turns into another (copy into done, menu into close). */
export const TurnIcon = late<'turns', Of<'turns', 'TurnIcon'>>('turns', (all) => all.TurnIcon, box(20))

/** A page choice only, glazed in the business's colour. A business's own page keeps its own drawing, and one that wears line icons keeps those. */
export function PagePicture({ id, icon, size = 32 }: { id: string; icon?: ReactNode; size?: number }) {
  const all = useFamily('ceramic'), lines = useHouse().icons === 'line', url = lines && icon ? undefined : all?.pagePicture(id)
  return all && url ? <img src={url} alt="" width={size} height={size} style={{ flex: 'none', filter: all.GLAZED }} draggable={false} /> : icon
}
