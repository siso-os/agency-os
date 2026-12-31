// origin: siso build
// Metadata for the 24 large 480x300 scenery illustrations: name, label, motion cue, and target workspace page.

export type SceneryName =
  | 'welcome'
  | 'first-sale'
  | 'all-done'
  | 'evening-close'
  | 'payday'
  | 'out-for-delivery'
  | 'goods-arriving'
  | 'stock-room'
  | 'workshop-bench'
  | 'market-stall'
  | 'reading-room'
  | 'team-table'
  | 'stage-before-show'
  | 'studio-set'
  | 'call-floor'
  | 'night-desk'
  | 'sorting-letters'
  | 'finding-nothing'
  | 'offline'
  | 'page-not-found'
  | 'locked'
  | 'celebration'
  | 'road-map'
  | 'moving-in'

export interface SceneryMeta {
  readonly name: SceneryName
  readonly title: string
  readonly motion: string
  readonly page: string
}

export const SCENERY_META: readonly SceneryMeta[] = [
  { name: 'welcome', title: 'Welcome shop front', motion: 'shutter rolls up', page: 'home / begin.tsx' },
  { name: 'first-sale', title: 'First sale', motion: 'receipt prints and coin lands', page: 'till / orders' },
  { name: 'all-done', title: 'All done for today', motion: 'check draws and steam rises', page: 'today / daily' },
  { name: 'evening-close', title: 'Evening close', motion: 'window lights settle warm', page: 'evening' },
  { name: 'payday', title: 'Payday', motion: 'envelope lifts and seal lands', page: 'pay / profit' },
  { name: 'out-for-delivery', title: 'Out for delivery', motion: 'van rolls in', page: 'deliver' },
  { name: 'goods-arriving', title: 'Goods arriving', motion: 'parcel glides onto the bay', page: 'goods / supply' },
  { name: 'stock-room', title: 'Stock room', motion: 'crate settles on the shelf', page: 'stock' },
  { name: 'workshop-bench', title: 'Workshop bench', motion: 'bench lamp comes on', page: 'trade / sample-work' },
  { name: 'market-stall', title: 'Market stall', motion: 'awning pendant lights up', page: 'shop / store' },
  { name: 'reading-room', title: 'Reading room', motion: 'bookmark ribbon settles', page: 'docs / paper' },
  { name: 'team-table', title: 'Team table from above', motion: 'notes slide into place', page: 'people / talk' },
  { name: 'stage-before-show', title: 'Stage before the show', motion: 'curtains part for the beam', page: 'story / live' },
  { name: 'studio-set', title: 'Studio set', motion: 'key light sweeps on', page: 'marketing / screens' },
  { name: 'call-floor', title: 'Call floor', motion: 'signal rings pulse softly', page: 'calls / chat' },
  { name: 'night-desk', title: 'Night desk by the window', motion: 'desk lamp switches on', page: 'evening / focus' },
  { name: 'sorting-letters', title: 'Sorting letters', motion: 'letter drops into tray', page: 'inbox / send' },
  { name: 'finding-nothing', title: 'Finding nothing', motion: 'loupe slides over empty sheet', page: 'find.tsx / found' },
  { name: 'offline', title: 'Offline', motion: 'cloud drifts gently', page: 'snags / watch' },
  { name: 'page-not-found', title: 'Page not found', motion: 'signpost tile nudges in', page: 'where / all.tsx' },
  { name: 'locked', title: 'Locked', motion: 'key clicks toward the door', page: 'door.tsx / logins' },
  { name: 'celebration', title: 'Celebration', motion: 'sparkles pop above the arch', page: 'wins' },
  { name: 'road-map', title: 'Road map with stops', motion: 'route line draws along stops', page: 'tour / then / flow' },
  { name: 'moving-in', title: 'Moving in', motion: 'box and lamp settle in place', page: 'begin.tsx / ready' },
] as const

export const SCENERY_NAMES: readonly SceneryName[] = SCENERY_META.map((m) => m.name)

export const isScenery = (value: string): value is SceneryName =>
  SCENERY_NAMES.includes(value as SceneryName)
