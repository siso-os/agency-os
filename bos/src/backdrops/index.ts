// What stands behind a page: drawn backgrounds in the look's colours, pictures, a person's own upload, and motion.
export { Backdrop, type BackdropProps } from './backdrop.tsx'
export { BackdropPicker, type BackdropPickerProps } from './backdrop-picker.tsx'
export { GreetingBanner, type GreetingBannerProps } from './greeting-banner.tsx'
export { EmptyGround, type EmptyGroundProps } from './empty-ground.tsx'
export { TRADES, autoBackdrop, dayPartOf, resolveTrade, useAutoBackdrop, type AutoBackdropInput, type DayPart, type TradeKey, type TradeProfile } from './auto-backdrop.ts'
export { keepBackdrop, openBackdrop, shrinkPicture, type KeptBackdrop } from './keep.ts'
export { contrastRatio, contrastScrim, fallbackScrim, relativeLuminance, sampleImageScrim, type ScrimResult } from './scrim.ts'
export { BACKDROP_TONES, DRAWN_GROUNDS, GROUND_SPECS, QUIET_GROUNDS, isDrawnGround, type BackdropCommon, type BackdropQuiet, type BackdropTone, type BackdropSide, type BackdropValue, type DrawnGroundName, type GroundSpec, type QuietGroundName } from './types.ts'
