// The looks an Agency OS can wear. Each is a hue, how much of it tints the greys, an action colour and a display face;
// looks.css turns that into the kit's whole palette, light and dark. A spec names one (`look`), so a law firm and a
// scooter shop share every screen and still look like their own.
export const LOOKS = ['harbour', 'sky', 'tide', 'lagoon', 'moss', 'olive', 'brass', 'clay', 'claret', 'rose', 'plum', 'ink', 'iris'] as const
export type Look = (typeof LOOKS)[number]
export const isLook = (value: unknown): value is Look => (LOOKS as readonly unknown[]).includes(value)
/** The face headings are set in. `lively` is the kit's own; a few looks bring their own when nothing is said. */
export const LETTERS = ['lively', 'plain', 'bookish', 'round', 'tall', 'wide', 'editorial'] as const
export type Letters = (typeof LETTERS)[number]
export const isLetters = (value: unknown): value is Letters => (LETTERS as readonly unknown[]).includes(value)
/** The frame round the page: the look's colour at night, that colour itself, or pale. `side`: no frame, the places stand in a bar
 *  beside the page. */
export const FRAMES = ['night', 'colour', 'pale', 'side'] as const
export type Frame = (typeof FRAMES)[number]
export const isFrame = (value: unknown): value is Frame => (FRAMES as readonly unknown[]).includes(value)
/** How the icons are drawn: two tones of their own colour, the second tone in the look's colour, or lines alone. */
export const ICONS = ['tone', 'colour', 'line'] as const
export type Icons = (typeof ICONS)[number]
export const isIcons = (value: unknown): value is Icons => (ICONS as readonly unknown[]).includes(value)
/** The corners of everything: a button, a field, a sheet. */
export const CORNERS = ['sharp', 'soft', 'round'] as const
export type Corners = (typeof CORNERS)[number]
export const isCorners = (value: unknown): value is Corners => (CORNERS as readonly unknown[]).includes(value)
/** How much air there is. `close` is for people who live in long lists; a phone keeps its own sizes in all three. */
export const SPACINGS = ['close', 'normal', 'open'] as const
export type Spacing = (typeof SPACINGS)[number]
export const isSpacing = (value: unknown): value is Spacing => (SPACINGS as readonly unknown[]).includes(value)
/** The sheet a page is written on: white, or a breath of the business's own colour. */
export const SHEETS = ['white', 'tint'] as const
export type SheetOf = (typeof SHEETS)[number]
export const isSheet = (value: unknown): value is SheetOf => (SHEETS as readonly unknown[]).includes(value)
/** Whether the five lit surfaces (ambient room, frosted bar hairline, active nav/tab indicator, primary CTA depth glow, hover row wash) are turned on. */
export const GLOWS = ['plain', 'lit'] as const
export type Glow = (typeof GLOWS)[number]
export const isGlow = (value: unknown): value is Glow => (GLOWS as readonly unknown[]).includes(value)
/** The side nav's ground: the page's own grey, or the look's hue taken deep. */
export const SIDES = ['soft', 'deep'] as const
export type Side = (typeof SIDES)[number]
/** The ground a logo in the frame stands on. A side bar is the page's own, and a deep one is night. */
export const groundOf = ({ frame, side }: { frame?: Frame; side?: Side }): Frame | undefined => (frame === 'side' && side === 'deep' ? 'night' : frame)
/** Somebody without a photo: drawn as the kit draws them, drawn in the business's own colours with its people in its shirt, or two letters. */
export const FACES = ['drawn', 'house', 'letters'] as const
export type Faces = (typeof FACES)[number]
/** Everything of a look that is not its colour. */
export interface Cut { frame?: Frame; letters?: Letters; icons?: Icons; corners?: Corners; spacing?: Spacing; sheet?: SheetOf; glow?: Glow; /** Of the frame `side`. */ side?: Side }
/** Whole styles, each good as it stands and none with a colour in it: a business brings its own, so any style goes with any brand. */
export const STYLES = {
  night: { frame: 'night', letters: 'lively', icons: 'tone', corners: 'soft', spacing: 'normal', sheet: 'white' },
  bright: { frame: 'colour', letters: 'lively', icons: 'colour', corners: 'round', spacing: 'normal', sheet: 'white' },
  studio: { frame: 'side', letters: 'plain', icons: 'line', corners: 'sharp', spacing: 'close', sheet: 'white' },
  paper: { frame: 'pale', letters: 'bookish', icons: 'line', corners: 'sharp', spacing: 'open', sheet: 'tint' },
  gentle: { frame: 'pale', letters: 'round', icons: 'tone', corners: 'round', spacing: 'open', sheet: 'white' },
  press: { frame: 'colour', letters: 'tall', icons: 'line', corners: 'sharp', spacing: 'close', sheet: 'white' },
  gallery: { frame: 'side', letters: 'wide', icons: 'line', corners: 'sharp', spacing: 'open', sheet: 'white' },
  club: { frame: 'night', letters: 'bookish', icons: 'tone', corners: 'soft', spacing: 'normal', sheet: 'tint' },
} as const satisfies Record<string, Required<Omit<Cut, 'glow' | 'side'>>>
export type Style = keyof typeof STYLES
export const isStyle = (value: unknown): value is Style => typeof value === 'string' && Object.hasOwn(STYLES, value)
/** The style somebody wears, when what they picked is one of ours to the last part. */
export const styleOf = (cut: Cut): Style | undefined => (Object.keys(STYLES) as Style[]).find((one) => (Object.keys(STYLES[one]) as (keyof typeof STYLES.night)[]).every((part) => (cut[part] ?? STYLES.night[part]) === STYLES[one][part]))
/** Light, dark, or whatever the person's device says. */
export const MODES = ['system', 'light', 'dark'] as const
export type Mode = (typeof MODES)[number]
export function wearMode(mode: Mode | undefined): void {
  const root = document.documentElement
  if (mode === 'light' || mode === 'dark') root.dataset.mode = mode
  else delete root.dataset.mode
}
export const SHUTS = ['icons', 'away'] as const
export type Shut = (typeof SHUTS)[number]
