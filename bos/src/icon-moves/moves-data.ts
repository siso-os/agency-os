// origin: siso build
// Table of the 90 most-used kit icons and the one-shot CSS move each performs on pointer hover, focus or press.

export type MoveKind =
  | 'tick' | 'pop' | 'turn-45' | 'turn-90' | 'turn-180' | 'spin-once' | 'gear-tooth'
  | 'swing-bell' | 'drive' | 'lid-lift' | 'fly-diag' | 'fly-right' | 'clock-hand'
  | 'search-look' | 'print-out' | 'lock-click' | 'unlock-pop' | 'coin-flip' | 'page-turn'
  | 'nudge-right' | 'nudge-left' | 'nudge-up' | 'nudge-down' | 'nudge-ur' | 'nudge-dr'
  | 'copy-split' | 'write' | 'drop-in' | 'lift-out' | 'blink' | 'mail-flap' | 'ring-phone'
  | 'shake' | 'pulse' | 'bounce' | 'rock' | 'open-flap' | 'slide-knobs' | 'pin-drop'
  | 'float' | 'spark' | 'zap' | 'wave' | 'sweep' | 'orbit' | 'tilt-l' | 'tilt-r'

export type IconGroup = 'arrows' | 'actions' | 'states' | 'people' | 'goods' | 'money' | 'papers' | 'media' | 'places'

export interface IconMoveSpec {
  /** Exact export name in bos/src/icons. */
  readonly name: string
  /** Kebab-case data-icon / lucide class slug. */
  readonly slug: string
  /** Source icon category. */
  readonly group: IconGroup
  /** Movement archetype in icon-moves.css. */
  readonly move: MoveKind
  /** Duration in ms (250–600). */
  readonly duration: number
  /** Plain description of what moves. */
  readonly note: string
  /** Optional part-split request for S/ask.md when one path merges two moving parts. */
  readonly split?: string
}

export const ICON_MOVES: readonly IconMoveSpec[] = [
  // Arrows & marks (22)
  { name: 'Check', slug: 'check', group: 'arrows', move: 'tick', duration: 300, note: 'Draws itself left to right' },
  { name: 'CheckCheck', slug: 'check-check', group: 'arrows', move: 'tick', duration: 340, note: 'Double tick draws cleanly across' },
  { name: 'Plus', slug: 'plus', group: 'arrows', move: 'turn-90', duration: 280, note: 'Crisp quarter turn' },
  { name: 'Minus', slug: 'minus', group: 'arrows', move: 'pop', duration: 250, note: 'Taut press pulse' },
  { name: 'X', slug: 'x', group: 'arrows', move: 'turn-90', duration: 280, note: 'Crisp quarter turn' },
  { name: 'ChevronRight', slug: 'chevron-right', group: 'arrows', move: 'nudge-right', duration: 280, note: 'Steps forward right' },
  { name: 'ChevronLeft', slug: 'chevron-left', group: 'arrows', move: 'nudge-left', duration: 280, note: 'Steps back left' },
  { name: 'ChevronDown', slug: 'chevron-down', group: 'arrows', move: 'nudge-down', duration: 280, note: 'Tucks down once' },
  { name: 'ChevronUp', slug: 'chevron-up', group: 'arrows', move: 'nudge-up', duration: 280, note: 'Lifts up once' },
  { name: 'ArrowRight', slug: 'arrow-right', group: 'arrows', move: 'nudge-right', duration: 300, note: 'Darts right and returns' },
  { name: 'ArrowLeft', slug: 'arrow-left', group: 'arrows', move: 'nudge-left', duration: 300, note: 'Darts left and returns' },
  { name: 'ArrowUp', slug: 'arrow-up', group: 'arrows', move: 'nudge-up', duration: 300, note: 'Darts up and returns' },
  { name: 'ArrowDown', slug: 'arrow-down', group: 'arrows', move: 'nudge-down', duration: 300, note: 'Darts down and returns' },
  { name: 'ArrowUpRight', slug: 'arrow-up-right', group: 'arrows', move: 'nudge-ur', duration: 300, note: 'Reaches out diagonally' },
  { name: 'ArrowLeftRight', slug: 'arrow-left-right', group: 'arrows', move: 'shake', duration: 360, note: 'Swaps left and right' },
  { name: 'ExternalLink', slug: 'external-link', group: 'arrows', move: 'nudge-ur', duration: 320, note: 'Arrow nudges out of box', split: 'arrow' },
  { name: 'Undo2', slug: 'undo-2', group: 'arrows', move: 'tilt-l', duration: 340, note: 'Rewinds back left' },
  { name: 'RotateCcw', slug: 'rotate-ccw', group: 'arrows', move: 'spin-once', duration: 480, note: 'Sweeps back one full turn' },
  { name: 'RefreshCw', slug: 'refresh-cw', group: 'arrows', move: 'spin-once', duration: 520, note: 'Spins one smooth turn' },
  { name: 'Ellipsis', slug: 'ellipsis', group: 'arrows', move: 'pulse', duration: 380, note: 'Dots swell subtly', split: 'dots' },
  { name: 'GripVertical', slug: 'grip-vertical', group: 'arrows', move: 'bounce', duration: 320, note: 'Slight lift ready to drag' },
  { name: 'Move', slug: 'move', group: 'arrows', move: 'pop', duration: 300, note: 'Expands ready to shift' },

  // Actions (22)
  { name: 'Search', slug: 'search', group: 'actions', move: 'search-look', duration: 540, note: 'Lens glides left, right and back' },
  { name: 'Trash2', slug: 'trash-2', group: 'actions', move: 'lid-lift', duration: 440, note: 'Lid lifts and tilts open over bin' },
  { name: 'Copy', slug: 'copy', group: 'actions', move: 'copy-split', duration: 340, note: 'Top sheet lifts clear of bottom' },
  { name: 'ClipboardCopy', slug: 'clipboard-copy', group: 'actions', move: 'lift-out', duration: 360, note: 'Arrow pulls upward off board' },
  { name: 'Pencil', slug: 'pencil', group: 'actions', move: 'write', duration: 440, note: 'Tips down and writes one stroke' },
  { name: 'PencilLine', slug: 'pencil-line', group: 'actions', move: 'write', duration: 440, note: 'Pencil writes along the baseline', split: 'pencil' },
  { name: 'SquarePen', slug: 'square-pen', group: 'actions', move: 'write', duration: 400, note: 'Pen nib dips into the sheet' },
  { name: 'Printer', slug: 'printer', group: 'actions', move: 'print-out', duration: 520, note: 'Paper slides out and LED blinks', split: 'paper-out' },
  { name: 'Send', slug: 'send', group: 'actions', move: 'fly-diag', duration: 560, note: 'Paper plane flies off and returns' },
  { name: 'SendHorizontal', slug: 'send-horizontal', group: 'actions', move: 'fly-right', duration: 520, note: 'Plane shoots right and returns' },
  { name: 'Settings', slug: 'settings', group: 'actions', move: 'gear-tooth', duration: 420, note: 'Gear turns crisply by one tooth' },
  { name: 'SlidersHorizontal', slug: 'sliders-horizontal', group: 'actions', move: 'slide-knobs', duration: 420, note: 'Knobs slide along their tracks', split: 'knob-1,knob-2' },
  { name: 'Wrench', slug: 'wrench', group: 'actions', move: 'tilt-r', duration: 420, note: 'Tightens a quarter bolt turn' },
  { name: 'Download', slug: 'download', group: 'actions', move: 'drop-in', duration: 420, note: 'Arrow drops into tray and settles', split: 'arrow' },
  { name: 'Upload', slug: 'upload', group: 'actions', move: 'lift-out', duration: 420, note: 'Arrow lifts out of tray', split: 'arrow' },
  { name: 'Link2', slug: 'link-2', group: 'actions', move: 'tilt-r', duration: 340, note: 'Chain settles with a tight click' },
  { name: 'Archive', slug: 'archive', group: 'actions', move: 'drop-in', duration: 380, note: 'Box settles down onto shelf' },
  { name: 'Pin', slug: 'pin', group: 'actions', move: 'pin-drop', duration: 380, note: 'Pin tacks down firmly' },
  { name: 'Save', slug: 'save', group: 'actions', move: 'drop-in', duration: 340, note: 'Disk slots into place' },
  { name: 'Funnel', slug: 'funnel', group: 'actions', move: 'tilt-l', duration: 340, note: 'Funnel tips to pour' },
  { name: 'Share2', slug: 'share-2', group: 'actions', move: 'pop', duration: 340, note: 'Nodes spring outward slightly' },
  { name: 'Scissors', slug: 'scissors', group: 'actions', move: 'rock', duration: 360, note: 'Snips with a quick rock', split: 'blade-1,blade-2' },

  // States (18)
  { name: 'Bell', slug: 'bell', group: 'states', move: 'swing-bell', duration: 540, note: 'Bell swings and clapper follows' },
  { name: 'BellRing', slug: 'bell-ring', group: 'states', move: 'swing-bell', duration: 560, note: 'Bell chimes with ringing clapper', split: 'wave-l,wave-r' },
  { name: 'Lock', slug: 'lock', group: 'states', move: 'lock-click', duration: 380, note: 'Shackle snaps down into lock body' },
  { name: 'LockOpen', slug: 'lock-open', group: 'states', move: 'unlock-pop', duration: 380, note: 'Shackle pops upward and tilts' },
  { name: 'KeyRound', slug: 'key-round', group: 'states', move: 'turn-45', duration: 400, note: 'Key turns like opening a lock' },
  { name: 'Clock', slug: 'clock', group: 'states', move: 'clock-hand', duration: 560, note: 'Clock hand sweeps round once', split: 'hand-h,hand-m' },
  { name: 'Clock3', slug: 'clock-3', group: 'states', move: 'clock-hand', duration: 560, note: 'Clock hand sweeps round once', split: 'hand-h,hand-m' },
  { name: 'History', slug: 'history', group: 'states', move: 'spin-once', duration: 520, note: 'Rewinds back around the dial', split: 'hand' },
  { name: 'Eye', slug: 'eye', group: 'states', move: 'blink', duration: 360, note: 'Eyelid blinks shut and opens' },
  { name: 'EyeOff', slug: 'eye-off', group: 'states', move: 'shake', duration: 340, note: 'Gentle shake for hidden state' },
  { name: 'TriangleAlert', slug: 'triangle-alert', group: 'states', move: 'shake', duration: 380, note: 'Quick warning nudge' },
  { name: 'CircleAlert', slug: 'circle-alert', group: 'states', move: 'pulse', duration: 360, note: 'Alert mark taps for notice' },
  { name: 'ShieldAlert', slug: 'shield-alert', group: 'states', move: 'rock', duration: 380, note: 'Shield braces subtly' },
  { name: 'CircleSlash', slug: 'circle-slash', group: 'states', move: 'shake', duration: 320, note: 'Refusal shake' },
  { name: 'LoaderCircle', slug: 'loader-circle', group: 'states', move: 'spin-once', duration: 540, note: 'Spins one smooth turn' },
  { name: 'Target', slug: 'target', group: 'states', move: 'pop', duration: 360, note: 'Bullseye locks on' },
  { name: 'Star', slug: 'star', group: 'states', move: 'spark', duration: 420, note: 'Turns a fifth and pops' },
  { name: 'Heart', slug: 'heart', group: 'states', move: 'pulse', duration: 420, note: 'Single crisp double beat' },

  // People & talk (9)
  { name: 'UserRound', slug: 'user-round', group: 'people', move: 'bounce', duration: 340, note: 'Slight welcoming lift' },
  { name: 'Users', slug: 'users', group: 'people', move: 'pop', duration: 360, note: 'Team steps closer' },
  { name: 'UserPlus', slug: 'user-plus', group: 'people', move: 'pop', duration: 360, note: 'Plus pops beside person', split: 'plus' },
  { name: 'MessageCircle', slug: 'message-circle', group: 'people', move: 'bounce', duration: 380, note: 'Bubble hops to greet' },
  { name: 'Phone', slug: 'phone', group: 'people', move: 'ring-phone', duration: 460, note: 'Handset vibrates like a ring' },
  { name: 'Mail', slug: 'mail', group: 'people', move: 'mail-flap', duration: 420, note: 'Envelope flap lifts open' },
  { name: 'Bot', slug: 'bot', group: 'people', move: 'rock', duration: 420, note: 'Head tilts curiously' },
  { name: 'Hand', slug: 'hand', group: 'people', move: 'wave', duration: 480, note: 'Waves hello twice' },
  { name: 'Sparkles', slug: 'sparkles', group: 'people', move: 'spark', duration: 460, note: 'Main star twists and glints', split: 'small-star' },

  // Goods (6)
  { name: 'Truck', slug: 'truck', group: 'goods', move: 'drive', duration: 580, note: 'Drives forward a little and brakes', split: 'wheel-1,wheel-2' },
  { name: 'Package', slug: 'package', group: 'goods', move: 'bounce', duration: 380, note: 'Parcel hops onto the counter' },
  { name: 'PackageCheck', slug: 'package-check', group: 'goods', move: 'pop', duration: 380, note: 'Checked box stamps firm' },
  { name: 'ShoppingBag', slug: 'shopping-bag', group: 'goods', move: 'rock', duration: 400, note: 'Bag sways from its handles' },
  { name: 'ShoppingCart', slug: 'shopping-cart', group: 'goods', move: 'drive', duration: 520, note: 'Cart rolls forward and stops', split: 'wheel-1,wheel-2' },
  { name: 'Store', slug: 'store', group: 'goods', move: 'pop', duration: 360, note: 'Shopfront lifts softly' },

  // Money (3)
  { name: 'Coins', slug: 'coins', group: 'money', move: 'coin-flip', duration: 540, note: 'Coin hops up and flips round', split: 'back-coin' },
  { name: 'Receipt', slug: 'receipt', group: 'money', move: 'print-out', duration: 420, note: 'Receipt feeds downward' },
  { name: 'Wallet', slug: 'wallet', group: 'money', move: 'tilt-r', duration: 380, note: 'Wallet tilts slightly open' },

  // Papers (6)
  { name: 'Calendar', slug: 'calendar', group: 'papers', move: 'page-turn', duration: 460, note: 'Calendar page tilts to turn', split: 'page' },
  { name: 'CalendarDays', slug: 'calendar-days', group: 'papers', move: 'page-turn', duration: 460, note: 'Page lifts with day dots shifting', split: 'page' },
  { name: 'CalendarClock', slug: 'calendar-clock', group: 'papers', move: 'page-turn', duration: 460, note: 'Schedule sheet lifts slightly', split: 'clock' },
  { name: 'FileText', slug: 'file-text', group: 'papers', move: 'open-flap', duration: 380, note: 'Page rises lightly off stack' },
  { name: 'FileSpreadsheet', slug: 'file-spreadsheet', group: 'papers', move: 'pop', duration: 340, note: 'Sheet focuses forward' },
  { name: 'Table2', slug: 'table-2', group: 'papers', move: 'pop', duration: 320, note: 'Grid settles crisp' },

  // Media (4)
  { name: 'Play', slug: 'play', group: 'media', move: 'nudge-right', duration: 300, note: 'Triangle leans forward to start' },
  { name: 'Pause', slug: 'pause', group: 'media', move: 'pop', duration: 280, note: 'Twin bars press firm' },
  { name: 'Camera', slug: 'camera', group: 'media', move: 'blink', duration: 380, note: 'Shutter clicks on the lens' },
  { name: 'Palette', slug: 'palette', group: 'media', move: 'tilt-l', duration: 400, note: 'Palette tilts lightly in hand' },
]

export const MOVE_NAMES = ICON_MOVES.map((m) => m.name)
export const MOVE_SLUGS = ICON_MOVES.map((m) => m.slug)

/** Convert PascalCase export name (e.g. Trash2, SendHorizontal) to kebab-case slug (trash-2, send-horizontal). */
export function iconSlug(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Za-z])([0-9])/g, '$1-$2')
    .toLowerCase()
}
