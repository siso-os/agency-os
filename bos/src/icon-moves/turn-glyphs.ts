// origin: siso build
// Path data and pair definitions for the 24 morphing TurnIcon pairs, drawn in the 24-unit kit hand.

export interface GlyphParts {
  /** Primary filled/two-tone body path. */
  readonly body?: string
  /** Inner line marks drawn over the body. */
  readonly cut?: string
  /** Outer line path. */
  readonly line?: string
  /** Solid filled path. */
  readonly solid?: string
  /** Small filled dot path. */
  readonly dot?: string
}

/** Canonical glyph names supported by TurnIcon. */
export type TurnGlyphName =
  | 'plus' | 'x' | 'check' | 'menu' | 'play' | 'pause' | 'copy' | 'done'
  | 'eye' | 'eye-off' | 'lock' | 'unlock' | 'sun' | 'moon'
  | 'bell' | 'bell-off' | 'heart' | 'heart-full' | 'star' | 'star-full'
  | 'mic' | 'mic-off' | 'camera' | 'camera-off' | 'chevron-down' | 'chevron-up'
  | 'send' | 'spinner' | 'wifi' | 'wifi-off' | 'thumb' | 'thumb-full'
  | 'bookmark' | 'bookmark-full' | 'pin' | 'pin-off' | 'expand' | 'shrink'
  | 'volume' | 'volume-off' | 'filter' | 'filter-off' | 'save' | 'saved'
  | 'cart' | 'cart-full' | 'live' | 'off-air'

/** Friendly aliases accepted by `from` and `to`. */
export const GLYPH_ALIASES: Readonly<Record<string, TurnGlyphName>> = {
  close: 'x',
  tick: 'check',
  'done': 'check',
  'lock-open': 'unlock',
  'maximize': 'expand',
  'maximize-2': 'expand',
  'minimize': 'shrink',
  'minimize-2': 'shrink',
  'volume-2': 'volume',
  'volume-x': 'volume-off',
  'funnel': 'filter',
  'filter-x': 'filter-off',
  'thumbs-up': 'thumb',
  'thumbs-up-full': 'thumb-full',
  'shopping-cart': 'cart',
  'shopping-cart-full': 'cart-full',
  'arrow': 'send',
  'radio': 'live',
  'loader': 'spinner',
}

export const TURN_GLYPHS: Readonly<Record<TurnGlyphName, GlyphParts>> = {
  plus: { line: 'M12 4.5V19.5M4.5 12H19.5' },
  x: { line: 'M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5' },
  check: { line: 'M4 12.5L9.5 18L20 6' },
  done: { line: 'M4 12.5L9.5 18L20 6' },
  menu: { line: 'M3.75 6.75H20.25M3.75 12H20.25M3.75 17.25H20.25' },
  play: { body: 'M6.5 4.25L19.25 12L6.5 19.75Z' },
  pause: { body: 'M6.5 4.5H8.75A1.25 1.25 0 0 1 10 5.75V18.25A1.25 1.25 0 0 1 8.75 19.5H6.5A1.25 1.25 0 0 1 5.25 18.25V5.75A1.25 1.25 0 0 1 6.5 4.5ZM15.25 4.5H17.5A1.25 1.25 0 0 1 18.75 5.75V18.25A1.25 1.25 0 0 1 17.5 19.5H15.25A1.25 1.25 0 0 1 14 18.25V5.75A1.25 1.25 0 0 1 15.25 4.5Z' },
  copy: {
    body: 'M10.5 8.25H18.75A2.25 2.25 0 0 1 21 10.5V18.75A2.25 2.25 0 0 1 18.75 21H10.5A2.25 2.25 0 0 1 8.25 18.75V10.5A2.25 2.25 0 0 1 10.5 8.25Z',
    line: 'M15.75 8.25V5.25A2.25 2.25 0 0 0 13.5 3H5.25A2.25 2.25 0 0 0 3 5.25V13.5A2.25 2.25 0 0 0 5.25 15.75H8.25',
  },
  eye: {
    body: 'M2 12C4.25 7.5 7.75 5.25 12 5.25C16.25 5.25 19.75 7.5 22 12C19.75 16.5 16.25 18.75 12 18.75C7.75 18.75 4.25 16.5 2 12Z',
    dot: 'M9.25 12A2.75 2.75 0 1 0 14.75 12A2.75 2.75 0 1 0 9.25 12Z',
  },
  'eye-off': {
    line: 'M6.75 6.75C4.75 7.75 3.25 9.5 2 12C4.25 16.5 7.75 18.75 12 18.75C14 18.75 15.75 18.25 17.25 17.5M10.25 5.5C10.75 5.25 11.5 5.25 12 5.25C16.25 5.25 19.75 7.5 22 12C21.5 13.25 20.5 14.25 19.75 15.25M10 10A2.75 2.75 0 0 0 14 14',
    cut: 'M3.75 3.75L20.25 20.25',
  },
  lock: {
    body: 'M7.5 11.25H16.5A2.25 2.25 0 0 1 18.75 13.5V18A2.25 2.25 0 0 1 16.5 20.25H7.5A2.25 2.25 0 0 1 5.25 18V13.5A2.25 2.25 0 0 1 7.5 11.25Z',
    cut: 'M12 15V16.5',
    line: 'M8.25 11.25V7.5A3.75 3.75 0 0 1 15.75 7.5V11.25',
  },
  unlock: {
    body: 'M7.5 11.25H16.5A2.25 2.25 0 0 1 18.75 13.5V18A2.25 2.25 0 0 1 16.5 20.25H7.5A2.25 2.25 0 0 1 5.25 18V13.5A2.25 2.25 0 0 1 7.5 11.25Z',
    cut: 'M12 15V16.5',
    line: 'M8.25 11.25V6.75A3.75 3.75 0 0 1 15.5 5.75',
  },
  sun: {
    body: 'M8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12Z',
    line: 'M18.75 12H21.5M16.75 16.75L18.25 18.25M12 18.75V21.5M7.25 16.75L5.75 18.25M5.25 12H2.5M7.25 7.25L5.75 5.75M12 5.25V2.5M16.75 7.25L18.25 5.75',
  },
  moon: { body: 'M21 14A9 9 0 1 1 10 3A7.25 7.25 0 0 0 21 14Z' },
  bell: {
    body: 'M5.25 16.25V9.5A6.75 6.75 0 0 1 18.75 9.5V16.25Z',
    line: 'M3.25 16.25H20.75',
    solid: 'M9.5 18.25H14.5A2.5 2.5 0 0 1 9.5 18.25Z',
  },
  'bell-off': {
    line: 'M8.25 4A6.75 6.75 0 0 1 18.75 9.5V13.75M5.25 16.25V9.5A6.75 6.75 0 0 1 5.5 7.25M3.25 16.25H15.25',
    solid: 'M9.5 18.25H14.5A2.5 2.5 0 0 1 9.5 18.25Z',
    cut: 'M3.75 2.75L20.25 19.25',
  },
  heart: { body: 'M12 20.25C6.5 16.5 3 13 3 8.75A5 5 0 0 1 12 6.5A5 5 0 0 1 21 8.75C21 13 17.5 16.5 12 20.25Z' },
  'heart-full': { solid: 'M12 20.25C6.5 16.5 3 13 3 8.75A5 5 0 0 1 12 6.5A5 5 0 0 1 21 8.75C21 13 17.5 16.5 12 20.25Z' },
  star: { body: 'M12 3L14.5 9.25L21.25 9.75L16 14L17.75 20.75L12 17L6.25 20.75L8 14L2.75 9.75L9.5 9.25Z' },
  'star-full': { solid: 'M12 3L14.5 9.25L21.25 9.75L16 14L17.75 20.75L12 17L6.25 20.75L8 14L2.75 9.75L9.5 9.25Z' },
  mic: {
    body: 'M12 2.25A3.75 3.75 0 0 1 15.75 6V10.25A3.75 3.75 0 0 1 12 14A3.75 3.75 0 0 1 8.25 10.25V6A3.75 3.75 0 0 1 12 2.25Z',
    line: 'M4.75 11A7.25 7.25 0 0 0 19.25 11M12 18.25V21.5M8.5 21.5H15.5',
  },
  'mic-off': {
    line: 'M8.25 8.25V10.5A3.75 3.75 0 0 0 14.5 13.25M8.75 4.25A3.75 3.75 0 0 1 15.75 6V10.25M4.75 11.25A7.25 7.25 0 0 0 17 16.5M19.25 11.25A7.25 7.25 0 0 1 18.75 13.75M12 18.5V21.5M8.5 21.5H15.5',
    cut: 'M3.75 3.75L20.25 20.25',
  },
  camera: {
    body: 'M2.25 9A2.25 2.25 0 0 1 4.5 6.75H7.5L9 3.75H15L16.5 6.75H19.5A2.25 2.25 0 0 1 21.75 9V18A2.25 2.25 0 0 1 19.5 20.25H4.5A2.25 2.25 0 0 1 2.25 18Z',
    cut: 'M8.5 13.25A3.5 3.5 0 1 0 15.5 13.25A3.5 3.5 0 1 0 8.5 13.25Z',
  },
  'camera-off': {
    line: 'M2.25 9A2.25 2.25 0 0 1 4.5 6.75H7.5M11 3.75H15L16.5 6.75H19.5A2.25 2.25 0 0 1 21.75 9V18M19.5 20.25H4.5A2.25 2.25 0 0 1 2.25 18V9M9.5 15.5A3.5 3.5 0 0 1 10 10.5',
    cut: 'M3.75 3.75L20.25 20.25',
  },
  'chevron-down': { line: 'M5.5 9L12 15.5L18.5 9' },
  'chevron-up': { line: 'M5.5 15L12 8.5L18.5 15' },
  send: {
    body: 'M21 3L3 9.75L10.5 13.5L14.25 21Z',
    cut: 'M21 3L10.5 13.5',
  },
  spinner: { line: 'M12 3.25A8.75 8.75 0 1 1 3.75 9' },
  wifi: {
    line: 'M2.25 8.25A14 14 0 0 1 21.75 8.25M5.5 12A9.25 9.25 0 0 1 18.5 12M9 15.5A4.5 4.5 0 0 1 15 15.5',
    solid: 'M10.5 18.5A1.5 1.5 0 1 0 13.5 18.5A1.5 1.5 0 1 0 10.5 18.5Z',
  },
  'wifi-off': {
    line: 'M2.25 8.25A14 14 0 0 1 6.5 5.5M10.5 4.25A14 14 0 0 1 21.75 8.25M5.5 12A9.25 9.25 0 0 1 10 9.5M15 9.75A9.25 9.25 0 0 1 18.5 12M9 15.5A4.5 4.5 0 0 1 13.75 14.5',
    solid: 'M10.5 18.25A1.5 1.5 0 1 0 13.5 18.25A1.5 1.5 0 1 0 10.5 18.25Z',
    cut: 'M3.75 3.75L20.25 20.25',
  },
  thumb: {
    body: 'M7.5 10.5L11.25 3.75A2.25 2.25 0 0 1 13.5 6V9.75H18A2.25 2.25 0 0 1 20.25 12.5L19 18.5A2.25 2.25 0 0 1 16.75 20.25H3.75V10.5Z',
    cut: 'M7.5 10.5V20.25',
  },
  'thumb-full': {
    solid: 'M7.5 10.5L11.25 3.75A2.25 2.25 0 0 1 13.5 6V9.75H18A2.25 2.25 0 0 1 20.25 12.5L19 18.5A2.25 2.25 0 0 1 16.75 20.25H3.75V10.5Z',
    cut: 'M7.5 10.5V20.25',
  },
  bookmark: { body: 'M6 4.75A2 2 0 0 1 8 2.75H16A2 2 0 0 1 18 4.75V21.25L12 17L6 21.25Z' },
  'bookmark-full': { solid: 'M6 4.75A2 2 0 0 1 8 2.75H16A2 2 0 0 1 18 4.75V21.25L12 17L6 21.25Z' },
  pin: {
    body: 'M9.25 3H14.75V9.5L18.5 13.25V15H5.5V13.25L9.25 9.5Z',
    line: 'M7.25 3H16.75M12 15V21',
  },
  'pin-off': {
    line: 'M8.25 3H16.75M14.5 3V9.5L18.5 13.5M9.25 10L5.5 13.75V15H15M12 15V21',
    cut: 'M3.5 3.5L20.5 20.5',
  },
  expand: { line: 'M14.25 3.75H20.25V9.75M20 4L13.75 10.25M9.75 20.25H3.75V14.25M4 20L10.25 13.75' },
  shrink: { line: 'M20.5 9.5H14.5V3.5M14.5 9.5L21 3M3.5 14.5H9.5V20.5M9.5 14.5L3 21' },
  volume: {
    body: 'M2.75 9H6.5L11.75 4.5V19.5L6.5 15H2.75Z',
    line: 'M15.25 8.5A5 5 0 0 1 15.25 15.5M18 5.5A9.25 9.25 0 0 1 18 18.5',
  },
  'volume-off': {
    body: 'M2.75 9H6.5L11.75 4.5V19.5L6.5 15H2.75Z',
    line: 'M15.5 9.25L21 14.75M21 9.25L15.5 14.75',
  },
  filter: { body: 'M3 4.25H21L14.25 12.25V17.75L9.75 20V12.25Z' },
  'filter-off': {
    body: 'M3 4.25H18L12.5 12V18L8.5 20V12Z',
    line: 'M15.25 14.75L20.75 20.25M20.75 14.75L15.25 20.25',
  },
  save: {
    body: 'M5.25 3H16.5L21 7.5V18.75A2.25 2.25 0 0 1 18.75 21H5.25A2.25 2.25 0 0 1 3 18.75V5.25A2.25 2.25 0 0 1 5.25 3Z',
    cut: 'M7.5 3V8.25H14.5V3M6.75 21V13.5H17.25V21',
  },
  saved: {
    body: 'M5.25 3H16.5L21 7.5V18.75A2.25 2.25 0 0 1 18.75 21H5.25A2.25 2.25 0 0 1 3 18.75V5.25A2.25 2.25 0 0 1 5.25 3Z',
    cut: 'M7.5 3V8.25H14.5V3M8.5 16L11 18.5L15.75 13.5',
  },
  cart: {
    body: 'M6.75 7.25H21.25L19.25 14.75H8.25Z',
    line: 'M2.75 3.5H6L6.75 7.25',
    solid: 'M8 19A1.75 1.75 0 1 0 11.5 19A1.75 1.75 0 1 0 8 19ZM16 19A1.75 1.75 0 1 0 19.5 19A1.75 1.75 0 1 0 16 19Z',
  },
  'cart-full': {
    body: 'M6.75 7.25H21.25L19.25 14.75H8.25Z',
    line: 'M2.75 3.5H6L6.75 7.25',
    solid: 'M8 19A1.75 1.75 0 1 0 11.5 19A1.75 1.75 0 1 0 8 19ZM16 19A1.75 1.75 0 1 0 19.5 19A1.75 1.75 0 1 0 16 19Z',
    dot: 'M10.5 2.5H16.5A1 1 0 0 1 17.5 3.5V7.25H9.5V3.5A1 1 0 0 1 10.5 2.5Z',
  },
  live: {
    line: 'M8 8A5.75 5.75 0 0 0 8 16M16 8A5.75 5.75 0 0 1 16 16M5 5A10 10 0 0 0 5 19M19 5A10 10 0 0 1 19 19',
    solid: 'M10 12A2 2 0 1 0 14 12A2 2 0 1 0 10 12Z',
  },
  'off-air': {
    line: 'M8 8A5.75 5.75 0 0 0 8 16M16 8A5.75 5.75 0 0 1 16 16',
    solid: 'M10 12A2 2 0 1 0 14 12A2 2 0 1 0 10 12Z',
    cut: 'M3.75 3.75L20.25 20.25',
  },
}

export interface TurnPairSpec {
  readonly id: string
  readonly label: string
  readonly from: TurnGlyphName
  readonly to: TurnGlyphName
  /** Optional third middle state (send -> spinner -> check). */
  readonly busy?: TurnGlyphName
  readonly group: 'core' | 'media' | 'state' | 'social' | 'shop'
  readonly note: string
}

/** The 24 canonical morphing pairs. */
export const TURN_PAIRS: readonly TurnPairSpec[] = [
  { id: 'plus-close', label: 'Plus / Close', from: 'plus', to: 'x', group: 'core', note: 'Rotates 45° with spring settle' },
  { id: 'menu-close', label: 'Menu / Close', from: 'menu', to: 'x', group: 'core', note: 'Outer bars cross, center bar collapses' },
  { id: 'play-pause', label: 'Play / Pause', from: 'play', to: 'pause', group: 'media', note: 'Triangle pivots and splits into bars' },
  { id: 'copy-done', label: 'Copy / Done', from: 'copy', to: 'check', group: 'core', note: 'Sheets tuck back, tick writes itself' },
  { id: 'eye-shut', label: 'Eye / Shut', from: 'eye', to: 'eye-off', group: 'state', note: 'Lid squints closed as slash draws' },
  { id: 'lock-unlock', label: 'Lock / Unlock', from: 'lock', to: 'unlock', group: 'state', note: 'Shackle lifts and clicks open' },
  { id: 'sun-moon', label: 'Sun / Moon', from: 'sun', to: 'moon', group: 'state', note: 'Rays retract, crescent rotates in' },
  { id: 'bell-off', label: 'Bell / Muted', from: 'bell', to: 'bell-off', group: 'state', note: 'Bell pauses, diagonal slash draws' },
  { id: 'heart-fill', label: 'Heart / Full', from: 'heart', to: 'heart-full', group: 'social', note: 'Beat pop, solid fill and four sparks' },
  { id: 'star-fill', label: 'Star / Full', from: 'star', to: 'star-full', group: 'social', note: 'Turns one fifth, fills warm gold' },
  { id: 'mic-off', label: 'Mic / Off', from: 'mic', to: 'mic-off', group: 'media', note: 'Capsule dims as slash draws across' },
  { id: 'camera-off', label: 'Camera / Off', from: 'camera', to: 'camera-off', group: 'media', note: 'Iris closes as slash draws across' },
  { id: 'chevron-flip', label: 'Down / Up', from: 'chevron-down', to: 'chevron-up', group: 'core', note: 'Flips cleanly round horizontal hinge' },
  { id: 'send-flow', label: 'Send / Wait / Done', from: 'send', busy: 'spinner', to: 'check', group: 'core', note: 'Plane launches, spinner turns, tick draws' },
  { id: 'wifi-off', label: 'Wi-Fi / Off', from: 'wifi', to: 'wifi-off', group: 'state', note: 'Arcs retract as slash draws across' },
  { id: 'thumb-fill', label: 'Thumb / Liked', from: 'thumb', to: 'thumb-full', group: 'social', note: 'Tilts up, fills solid, two sparks' },
  { id: 'bookmark-fill', label: 'Bookmark / Saved', from: 'bookmark', to: 'bookmark-full', group: 'social', note: 'Hops slightly and fills top-down' },
  { id: 'pin-off', label: 'Pin / Unpin', from: 'pin', to: 'pin-off', group: 'state', note: 'Tilts upright or crosses off' },
  { id: 'expand-shrink', label: 'Expand / Shrink', from: 'expand', to: 'shrink', group: 'core', note: 'Corner arrows invert inward' },
  { id: 'volume-off', label: 'Volume / Muted', from: 'volume', to: 'volume-off', group: 'media', note: 'Waves collapse and X pops in' },
  { id: 'filter-off', label: 'Filter / Clear', from: 'filter', to: 'filter-off', group: 'core', note: 'Funnel shifts as X badge pops in' },
  { id: 'save-saved', label: 'Save / Saved', from: 'save', to: 'saved', group: 'core', note: 'Disk dips and checkmark draws inside' },
  { id: 'cart-full', label: 'Cart / Full', from: 'cart', to: 'cart-full', group: 'shop', note: 'Parcel drops into basket with bounce' },
  { id: 'live-off', label: 'Live / Off air', from: 'live', to: 'off-air', group: 'media', note: 'Broadcast arcs pulse or slash off' },
]

export function resolveGlyphName(name: string): TurnGlyphName {
  if (name in TURN_GLYPHS) return name as TurnGlyphName
  return GLYPH_ALIASES[name] ?? 'plus'
}
