// origin: siso build. A page with nothing on it yet, nothing left to do, or a thing that is not here: one picture (a clay object, or `card`: a cut-paper scene), what is true, one line on why or what to do, and the one button.
// Only where the whole page is empty or missing; a list or a panel that has nothing says so in a line (`ws-none`).
import { useContext, type ReactNode } from 'react'
import type { CardPicture } from '@siso-blocks/bos/cards'
import type { ClaySpotName, SceneryName } from '@siso-blocks/bos/scenery'
import { Button } from '@siso-blocks/bos/ui'
import { ClaySpot, PaperScene, Scenery } from './art.tsx'
import { BarContext } from './bar.ts'
import { useHouse } from './box.ts'
import { go, words } from './words.ts'
import './nothing.css'

const useT = words(
  {
    goneLine: 'It was taken out, or it is not for you.',
    lockedLine: 'Your role does not open this page.',
    movedLine: 'It was moved or thrown away, or the address has a slip in it.',
    back: 'Go back',
  },
  {
    goneLine: 'Mục này đã bị bỏ đi, hoặc không dành cho bạn.',
    lockedLine: 'Vai trò của bạn không mở trang này.',
    movedLine: 'Mục đã được chuyển đi, đã bị xoá, hoặc địa chỉ viết sai.',
    back: 'Quay lại',
  },
)

type Picture = keyof typeof import('@siso-blocks/bos/scenery').PAPER
// Some pages specify a subject more precise than the scene (orders on a customer's page, for example).
const clayPicture: Record<Picture, ClaySpotName> = {
  agents: 'control-desk', calendar: 'desk-calendar', chat: 'speech-bubbles', customers: 'team',
  delivery: 'parcel', inbox: 'empty-tray', money: 'wallet-coins', newsletters: 'invitation',
  orders: 'order-bag', reports: 'report-bars', search: 'magnifier', shop: 'shopfront',
}
const clayFor: Record<SceneryName, ClaySpotName> = {
  welcome: 'home',
  'first-sale': 'wallet-coins',
  'all-done': 'checklist-board',
  'evening-close': 'recap-phone',
  payday: 'ledger-coins',
  'out-for-delivery': 'location-pin',
  'goods-arriving': 'parcel',
  'stock-room': 'filing-cabinet',
  'workshop-bench': 'toolkit-box',
  'market-stall': 'shopfront',
  'reading-room': 'star-folder',
  'team-table': 'team',
  'stage-before-show': 'megaphone',
  'studio-set': 'voice-mic',
  'call-floor': 'headset-calendar',
  'night-desk': 'control-desk',
  'sorting-letters': 'empty-tray',
  'finding-nothing': 'magnifier',
  offline: 'server-stack',
  'page-not-found': 'window-stack',
  locked: 'vault-shield',
  celebration: 'target',
  'road-map': 'calendar-hourglass',
  'moving-in': 'first-key',
}

// Head can put its primary action in the frame, outside the sheet. Only suppress a single matching
// command while the empty state is mounted. The header may survive a change of tab or the first row.
function hideRepeatedAction(actions: HTMLDivElement | null, bar: HTMLElement | null | undefined) {
  if (!actions || actions.closest('[hidden], [inert], [role=dialog]')) return
  const head = bar ?? actions.closest('.ws-sheet')?.querySelector(':scope > .ws-head')
  if (!head) return
  const buttons = actions.querySelectorAll(':scope > button:enabled:not([hidden], [aria-disabled="true"])')
  const labels = [...buttons].map(button => (button.getAttribute('aria-label') ?? button.textContent)?.trim())
  const commands = head.querySelectorAll<HTMLElement>('.ws-head-do > .ws-do[title]:is(button:enabled, a[href]):not([data-quiet], [aria-disabled="true"])')
  const matches = [...commands].filter(command => command.title && labels.includes(command.title))
  const [same] = matches
  if (!same || matches.length !== 1) return
  same.dataset.inEmpty = ''
  return () => { delete same.dataset.inEmpty }
}

/** The paper picture of a moment; a house that asked for plain line drawings keeps the clay object. */
function Paper({ card, instead }: { card: CardPicture; instead: ReactNode }) {
  const { icons } = useHouse()
  return icons === 'line' ? instead : <PaperScene className="ws-paper-scene" name={card} />
}

/** `under`: the page has a head of its own above, so this is not its title. `card`: only for a first or a finished moment that is known for sure; a refusal, a missing record or a search without results keeps its clay object. */
export function Nothing({ scene, card, picture, spot, dim, title, line, under, children, role }: { scene: SceneryName; card?: CardPicture; picture?: Picture; spot?: ClaySpotName; dim?: boolean; title: string; line?: string; under?: boolean; children?: ReactNode; role?: 'alert' | 'status' }) {
  const bar = useContext(BarContext)
  const Title = under ? 'h2' : 'h1'
  const clay = spot ?? (picture ? clayPicture[picture] : clayFor[scene])
  return <div className="ws-nothing" data-under={under || undefined} data-scene={scene} role={role}>{card ? <Paper card={card} instead={<ClaySpot className="ws-clay-scene" name={clay} size={184} dim={dim} />} /> : <ClaySpot className="ws-clay-scene" name={clay} size={184} dim={dim} />}<Title>{title}</Title>{line ? <p>{line}</p> : null}{children ? <div ref={node => hideRepeatedAction(node, bar?.does)}>{children}</div> : null}</div>
}

export type NotHereWhy = 'gone' | 'locked' | 'moved'
export interface NotHereProps {
  /** What is true in one line ("This customer is not here"). */
  title: string
  /** One line on why, when known. Left out: picks a safe line for `why` (never reveals whether a hidden record exists). */
  line?: string
  /** `gone`: missing or hidden record (default); `locked`: role/state refusal; `moved`: unknown address. */
  why?: NotHereWhy
  /** Calm scene that fits the state. Defaults to `locked` when why='locked', else `page-not-found`. */
  scene?: SceneryName
  /** Path segments back to the list (`go(...back)`). */
  back?: readonly string[]
  /** Label of the one button back to the list. */
  backLabel?: string
  /** Custom action instead of `go(...back)` (for example closing an Opened overlay). */
  onBack?: () => void
  /** Already inside a `.ws-sheet` or `<Opened>` body: omits the outer `.ws-sheet` wrapper. */
  bare?: boolean
  /** Extra buttons beside the main back button (rare; e.g. Search on an unknown address). */
  children?: ReactNode
}

/** The one shared page state for a record that is not here, a page nobody may see, or an address that names nothing. */
export function NotHere({ title, line, why = 'gone', scene, back, backLabel, onBack, bare, children }: NotHereProps) {
  const t = useT()
  const chosenScene: SceneryName = scene ?? (why === 'locked' ? 'locked' : 'page-not-found')
  const chosenLine = line ?? (why === 'locked' ? t.lockedLine : why === 'moved' ? t.movedLine : t.goneLine)
  const action = onBack ? <Button onClick={onBack}>{backLabel ?? t.back}</Button> : back ? <Button onClick={() => go(...back)}>{backLabel ?? t.back}</Button> : null
  const body = (
    <div className="ws-nothing ws-not-here" data-not-here={why} data-bare={bare || undefined} data-scene={chosenScene} role="status">
      <Scenery name={chosenScene} width={320} />
      <h1>{title}</h1>
      {chosenLine ? <p>{chosenLine}</p> : null}
      {action || children ? <div>{action}{children}</div> : null}
    </div>
  )
  return bare ? body : <div className="ws-sheet ws-not-here-sheet">{body}</div>
}
