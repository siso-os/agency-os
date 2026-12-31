// origin: siso build
// Sculpted 48x48 relief drawings for the first twenty universal business awards (multi-layer, real object proportions).
import type { AwardSpec } from './types.ts'

export const RELIEFS_A: readonly AwardSpec[] = [
  // 1. First sale — crisp die-struck price tag with punched eyelet, tie cord & bevel facet
  {
    name: 'first-sale',
    shape: 'disc',
    mounting: 'ribbon',
    defaultTier: 'bronze',
    parts: [
      { t: 'line-soft', d: 'M34 10C38 6 42 8 41 12', w: 2.2, detail: true },
      { t: 'deep', d: 'M24.5 11.5H36.5A3 3 0 0 1 39.5 14.5V26.5L23 43A3.2 3.2 0 0 1 18.5 43L8.5 33A3.2 3.2 0 0 1 8.5 28.5Z' },
      { t: 'main', d: 'M23.5 9.5H35.5A3 3 0 0 1 38.5 12.5V24.5L22 41A3.2 3.2 0 0 1 17.5 41L7.5 31A3.2 3.2 0 0 1 7.5 26.5Z' },
      { t: 'soft', d: 'M25.5 13.5H34.5V22.5L20 37L12 29Z', detail: true },
      { t: 'cut', d: 'M31.5 14.5A2.8 2.8 0 1 0 31.6 14.5Z', w: 2.4 },
      { t: 'accent', d: 'M31.5 13.6A2 2 0 1 0 31.6 13.6Z' },
      { t: 'line-deep', d: 'M16 28.5L21 33.5M19 24.5L25 30.5', w: 2.4, detail: true },
    ],
  },
  // 2. Ten sales in a day — fanned stack of receipts pinned under a bold "10" coin medallion
  {
    name: 'ten-sales-day',
    shape: 'octagon',
    mounting: 'none',
    defaultTier: 'silver',
    stamp: { text: '10', x: 24, y: 28, size: 16, tone: 'deep' },
    parts: [
      { t: 'soft', d: 'M10 13L24 9L31 35L17 39Z', detail: true },
      { t: 'deep', d: 'M16 11H34A3 3 0 0 1 37 14V39L33 36.5L29 39L25 36.5L21 39L16 36Z', detail: true },
      { t: 'main', d: 'M24 14.5A13.5 13.5 0 1 0 24.1 14.5Z' },
      { t: 'soft', d: 'M24 17.5A10.5 10.5 0 1 0 24.1 17.5Z' },
      { t: 'accent', d: 'M24 4.5L25.4 7.5L28.6 8L26.2 10.1L26.8 13.3L24 11.7L21.2 13.3L21.8 10.1L19.4 8L22.6 7.5Z' },
    ],
  },
  // 3. No return all month — sealed shipping parcel with unbroken centre tape & check shield
  {
    name: 'no-return-month',
    shape: 'shield',
    mounting: 'none',
    defaultTier: 'gold',
    parts: [
      { t: 'soft', d: 'M24 8L39 15.5L24 23L9 15.5Z' },
      { t: 'main', d: 'M9 15.5L24 23V40L10.5 33.2A3 3 0 0 1 9 30.6Z' },
      { t: 'deep', d: 'M39 15.5L24 23V40L37.5 33.2A3 3 0 0 0 39 30.6Z' },
      { t: 'accent', d: 'M19.5 10.2L34 17.5V26.5L30.5 28.2V19.3L16 12Z' },
      { t: 'line-deep', d: 'M14 27L18 29', w: 2, detail: true },
      { t: 'main', d: 'M31.5 25A7.5 7.5 0 1 0 31.6 25Z' },
      { t: 'line-deep', d: 'M27.8 32.5L30.4 35.1L35.4 29.8', w: 2.6 },
    ],
  },
  // 4. Answered within the hour — crisp stopwatch with crown plunger, side pusher & sweep wedge
  {
    name: 'answered-hour',
    shape: 'disc',
    mounting: 'banner',
    defaultTier: 'silver',
    parts: [
      { t: 'main', d: 'M20 6H28V10H20Z' },
      { t: 'soft', d: 'M33 10.5L37 14.5L34.5 17L30.5 13Z', detail: true },
      { t: 'deep', d: 'M24 12.5A14.5 14.5 0 1 0 24.1 12.5Z' },
      { t: 'main', d: 'M24 11A14.5 14.5 0 1 0 24.1 11Z' },
      { t: 'cut', d: 'M24 14.5A11 11 0 1 0 24.1 14.5Z' },
      { t: 'accent', d: 'M24 16A9.5 9.5 0 0 1 33.5 25.5H24Z' },
      { t: 'line-deep', d: 'M24 25.5V19M24 25.5L29.5 25.5', w: 2.4 },
      { t: 'main', d: 'M24 23.8A1.7 1.7 0 1 0 24.1 23.8Z' },
      { t: 'fine', d: 'M24 16V17.5M24 33.5V35M14.5 25.5H16M32 25.5H33.5', w: 1.6, detail: true },
    ],
  },
  // 5. Week without a late job — calendar plaque with twin rings & seven checked day beads
  {
    name: 'clean-week',
    shape: 'hex',
    mounting: 'none',
    defaultTier: 'silver',
    parts: [
      { t: 'deep', d: 'M9.5 15.5H38.5A3 3 0 0 1 41.5 18.5V36.5A3.5 3.5 0 0 1 38 40H10A3.5 3.5 0 0 1 6.5 36.5V18.5A3 3 0 0 1 9.5 15.5Z' },
      { t: 'main', d: 'M9.5 13H38.5A3 3 0 0 1 41.5 16V34.5A3.5 3.5 0 0 1 38 38H10A3.5 3.5 0 0 1 6.5 34.5V16A3 3 0 0 1 9.5 13Z' },
      { t: 'deep', d: 'M6.5 16A3 3 0 0 1 9.5 13H38.5A3 3 0 0 1 41.5 16V20.5H6.5Z' },
      { t: 'accent', d: 'M15 9.5A2 2 0 0 1 19 9.5V15.5A2 2 0 0 1 15 15.5ZM29 9.5A2 2 0 0 1 33 9.5V15.5A2 2 0 0 1 29 15.5Z' },
      { t: 'soft', d: 'M11 24H15V28H11ZM18 24H22V28H18ZM25 24H29V28H25ZM32 24H36V28H32Z', detail: true },
      { t: 'line-deep', d: 'M16 32L21.5 35.5L32.5 25', w: 3 },
      { t: 'accent', d: 'M16 30.8L21.5 34.3L32.5 23.8', w: 2.2 },
    ],
  },
  // 6. Stock counted to the piece — architectural clipboard with top brass clip & neat tally rows
  {
    name: 'exact-stock',
    shape: 'octagon',
    mounting: 'none',
    defaultTier: 'bronze',
    parts: [
      { t: 'deep', d: 'M12 12H36A3.5 3.5 0 0 1 39.5 15.5V38A3.5 3.5 0 0 1 36 41.5H12A3.5 3.5 0 0 1 8.5 38V15.5A3.5 3.5 0 0 1 12 12Z' },
      { t: 'main', d: 'M12 10H36A3.5 3.5 0 0 1 39.5 13.5V36A3.5 3.5 0 0 1 36 39.5H12A3.5 3.5 0 0 1 8.5 36V13.5A3.5 3.5 0 0 1 12 10Z' },
      { t: 'soft', d: 'M13.5 15.5H34.5V34.5H13.5Z', detail: true },
      { t: 'accent', d: 'M19 6.5H29A2.5 2.5 0 0 1 31.5 9V13.5H16.5V9A2.5 2.5 0 0 1 19 6.5Z' },
      { t: 'line-deep', d: 'M16 21L18 23L21.5 19M16 29L18 31L21.5 27', w: 2.2 },
      { t: 'line-deep', d: 'M24.5 21H32M24.5 29H32', w: 2.2, detail: true },
    ],
  },
  // 7. Perfect shift — gleaming clock-sun disc with twin corner stars & spotless check
  {
    name: 'perfect-shift',
    shape: 'rosette',
    mounting: 'ribbon',
    defaultTier: 'gold',
    parts: [
      { t: 'soft', d: 'M10 34A14 14 0 0 1 38 34Z' },
      { t: 'deep', d: 'M24 11A13.5 13.5 0 1 0 24.1 11Z' },
      { t: 'main', d: 'M24 9.5A13.5 13.5 0 1 0 24.1 9.5Z' },
      { t: 'cut', d: 'M24 13A10 10 0 1 0 24.1 13Z' },
      { t: 'line-deep', d: 'M18.5 23L22.5 27L30.5 18.5', w: 3 },
      { t: 'accent', d: 'M11 10L12.1 12.6L14.8 13.2L12.8 15L13.4 17.7L11 16.3L8.6 17.7L9.2 15L7.2 13.2L9.9 12.6Z' },
      { t: 'accent', d: 'M37 10L38.1 12.6L40.8 13.2L38.8 15L39.4 17.7L37 16.3L34.6 17.7L35.2 15L33.2 13.2L35.9 12.6Z', detail: true },
      { t: 'line', d: 'M10 38H38', w: 2.8 },
    ],
  },
  // 8. Early bird — rising golden sun dome cresting layered dawn hills with crisp fan rays
  {
    name: 'early-bird',
    shape: 'disc',
    mounting: 'none',
    defaultTier: 'bronze',
    parts: [
      { t: 'line-accent', d: 'M24 8V13M13 13L16 16.5M35 13L32 16.5M8 23H12.5M35.5 23H40', w: 2.4 },
      { t: 'accent', d: 'M13 28A11 11 0 0 1 35 28Z' },
      { t: 'main', d: 'M6 31C11 26 17 26 24 30C31 26 37 26 42 31V35H6Z' },
      { t: 'deep', d: 'M6 35C14 31 21 32 28 35C34 32 39 33 42 35V38A3 3 0 0 1 39 41H9A3 3 0 0 1 6 38Z' },
      { t: 'fine', d: 'M18 22A6 6 0 0 1 24 19', w: 1.8, detail: true },
    ],
  },
  // 9. Night watch — sculpted brass lantern with warm lit flame core beside crescent moon
  {
    name: 'night-watch',
    shape: 'crest',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'soft', d: 'M34 9A6.5 6.5 0 1 0 38.5 18A5 5 0 0 1 34 9Z' },
      { t: 'line-soft', d: 'M20 11A4 4 0 0 1 28 11', w: 2.2 },
      { t: 'deep', d: 'M16 15H32L34 19H14Z' },
      { t: 'main', d: 'M15 19H33V35H15Z' },
      { t: 'cut', d: 'M18.5 21H29.5V33H18.5Z' },
      { t: 'accent', d: 'M24 22.5C26 25.5 27.5 27 27.5 29A3.5 3.5 0 0 1 20.5 29C20.5 27 22 25.5 24 22.5Z' },
      { t: 'deep', d: 'M13.5 35H34.5L36 39H12Z' },
      { t: 'line-deep', d: 'M24 19V35', w: 1.2, detail: true },
      { t: 'accent', d: 'M10 14L10.8 16L12.8 16.8L10.8 17.6L10 19.6L9.2 17.6L7.2 16.8L9.2 16Z', detail: true },
    ],
  },
  // 10. Five stars — proud arched trio + flanking pair of crisp faceted stars over laurel ribbon
  {
    name: 'five-stars',
    shape: 'seal',
    mounting: 'banner',
    defaultTier: 'gold',
    parts: [
      { t: 'accent', d: 'M24 8L26.2 12.8L31.4 13.4L27.6 17L28.6 22.2L24 19.6L19.4 22.2L20.4 17L16.6 13.4L21.8 12.8Z' },
      { t: 'main', d: 'M11.5 18L13.1 21.6L17 22.1L14.2 24.8L14.9 28.6L11.5 26.7L8.1 28.6L8.8 24.8L6 22.1L9.9 21.6Z' },
      { t: 'main', d: 'M36.5 18L38.1 21.6L42 22.1L39.2 24.8L39.9 28.6L36.5 26.7L33.1 28.6L33.8 24.8L31 22.1L34.9 21.6Z' },
      { t: 'soft', d: 'M16.5 29L17.9 32L21.2 32.4L18.8 34.7L19.4 38L16.5 36.4L13.6 38L14.2 34.7L11.8 32.4L15.1 32Z' },
      { t: 'soft', d: 'M31.5 29L32.9 32L36.2 32.4L33.8 34.7L34.4 38L31.5 36.4L28.6 38L29.2 34.7L26.8 32.4L30.1 32Z' },
    ],
  },
  // 11. Customer came back — curved twin return-loop arrows embracing a warm faceted heart
  {
    name: 'returning-customer',
    shape: 'disc',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'line', d: 'M11 22A13 13 0 0 1 35 16.5', w: 3.2 },
      { t: 'main', d: 'M36.5 10.5L36.5 19.5L28 18Z' },
      { t: 'line-soft', d: 'M37 26A13 13 0 0 1 13 31.5', w: 3.2 },
      { t: 'soft', d: 'M11.5 37.5L11.5 28.5L20 30Z' },
      { t: 'accent', d: 'M24 32.5C18.8 29 16.5 26 16.5 23A4.2 4.2 0 0 1 24 20.6A4.2 4.2 0 0 1 31.5 23C31.5 26 29.2 29 24 32.5Z' },
    ],
  },
  // 12. Team player — three interlocking heraldic chain rings with woven under-over depth
  {
    name: 'team-player',
    shape: 'hex',
    mounting: 'none',
    defaultTier: 'silver',
    parts: [
      { t: 'line-soft', d: 'M16.5 20.5A8.5 8.5 0 1 0 16.6 20.5Z', w: 3.8 },
      { t: 'line', d: 'M31.5 20.5A8.5 8.5 0 1 0 31.6 20.5Z', w: 3.8 },
      { t: 'cut', d: 'M24 10.5A8.5 8.5 0 1 1 23.9 10.5', w: 6.4 },
      { t: 'line-accent', d: 'M24 10.5A8.5 8.5 0 1 0 24.1 10.5Z', w: 3.8 },
      { t: 'accent', d: 'M24 22A2.2 2.2 0 1 0 24.1 22Z', detail: true },
    ],
  },
  // 13. Taught somebody — open bound folio book with rising golden spark flame above the spine
  {
    name: 'taught-somebody',
    shape: 'shield',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'deep', d: 'M7 19C13 17.5 19 19 24 22.5C29 19 35 17.5 41 19V37C35 35.5 29 37 24 40C19 37 13 35.5 7 37Z' },
      { t: 'main', d: 'M8.5 17.5C14 16.5 19.5 18 24 21.5V37.5C19.5 34.5 14 33 8.5 34Z' },
      { t: 'soft', d: 'M39.5 17.5C34 16.5 28.5 18 24 21.5V37.5C28.5 34.5 34 33 39.5 34Z' },
      { t: 'line-deep', d: 'M12.5 23.5L20 25M12.5 28.5L20 30M35.5 23.5L28 25M35.5 28.5L28 30', w: 1.6, detail: true },
      { t: 'accent', d: 'M24 7C26.6 10.5 28 12.2 28 14.5A4 4 0 0 1 20 14.5C20 12.2 21.4 10.5 24 7Z' },
      { t: 'main', d: 'M24 12.2C25.2 13.8 25.8 14.7 25.8 15.8A1.8 1.8 0 0 1 22.2 15.8C22.2 14.7 22.8 13.8 24 12.2Z', detail: true },
    ],
  },
  // 14. Cleared the inbox — sculptural desk tray holding a crisp check & rising glint stars
  {
    name: 'inbox-zero',
    shape: 'octagon',
    mounting: 'none',
    defaultTier: 'silver',
    parts: [
      { t: 'deep', d: 'M8 26H17.5L20 30.5H28L30.5 26H40V37A3.5 3.5 0 0 1 36.5 40.5H11.5A3.5 3.5 0 0 1 8 37Z' },
      { t: 'main', d: 'M8 24H17.5L20 28.5H28L30.5 24H40V35A3.5 3.5 0 0 1 36.5 38.5H11.5A3.5 3.5 0 0 1 8 35Z' },
      { t: 'soft', d: 'M12 16H17L10 24H8ZM36 16H31L38 24H40Z', detail: true },
      { t: 'line-accent', d: 'M16.5 16L22 21.5L32.5 10.5', w: 3.4 },
      { t: 'accent', d: 'M37.5 8L38.6 10.8L41.4 11.8L38.6 12.8L37.5 15.6L36.4 12.8L33.6 11.8L36.4 10.8Z', detail: true },
    ],
  },
  // 15. A hundred deliveries — crisp winged parcel badge with "100" stamped boldly across the box
  {
    name: 'hundred-deliveries',
    shape: 'rosette',
    mounting: 'wings',
    defaultTier: 'gold',
    stamp: { text: '100', x: 24, y: 27.5, size: 11.5, tone: 'deep' },
    parts: [
      { t: 'soft', d: 'M13 18L5 14L8 21L4 23L10 27L13 24ZM35 18L43 14L40 21L44 23L38 27L35 24Z', detail: true },
      { t: 'deep', d: 'M12 16H36A3 3 0 0 1 39 19V35A3.5 3.5 0 0 1 35.5 38.5H12.5A3.5 3.5 0 0 1 9 35V19A3 3 0 0 1 12 16Z' },
      { t: 'main', d: 'M12 14H36A3 3 0 0 1 39 17V33A3.5 3.5 0 0 1 35.5 36.5H12.5A3.5 3.5 0 0 1 9 33V17A3 3 0 0 1 12 14Z' },
      { t: 'accent', d: 'M20 14H28V19.5H20Z' },
      { t: 'line-deep', d: 'M9 20H39', w: 1.5, detail: true },
      { t: 'accent', d: 'M24 6.5L25.6 10L29.4 10.4L26.6 12.9L27.4 16.6L24 14.7L20.6 16.6L21.4 12.9L18.6 10.4L22.4 10Z', detail: true },
    ],
  },
  // 16. First show — spotlight beam illuminating a crisp hinged director clapperboard
  {
    name: 'first-show',
    shape: 'crest',
    mounting: 'ribbon',
    defaultTier: 'gold',
    parts: [
      { t: 'soft', d: 'M11 10L18 9L24 22L10 21Z', detail: true },
      { t: 'deep', d: 'M9 21H39V36.5A3 3 0 0 1 36 39.5H12A3 3 0 0 1 9 36.5Z' },
      { t: 'main', d: 'M9 19H39V34.5A3 3 0 0 1 36 37.5H12A3 3 0 0 1 9 34.5Z' },
      { t: 'deep', d: 'M8 14L37 8.5L38 14L9 19.5Z' },
      { t: 'accent', d: 'M14 12.8L18 12L17 18L13 18.8ZM24 11L28 10.2L27 16.2L23 17ZM33 9.2L36.5 8.6L35.5 14.5L32 15.2Z' },
      { t: 'cut', d: 'M20 24.5L30.5 29.5L20 34.5Z', w: 1 },
      { t: 'accent', d: 'M21 25.5L29 29.5L21 33.5Z' },
    ],
  },
  // 17. Longest show — sculpted endurance hourglass with flowing golden sand stream
  {
    name: 'longest-show',
    shape: 'diamond',
    mounting: 'none',
    defaultTier: 'gold',
    parts: [
      { t: 'deep', d: 'M14 9H34V12.5H14ZM14 35.5H34V39H14Z' },
      { t: 'main', d: 'M13 7.5H35V11H13ZM13 37H35V40.5H13Z' },
      { t: 'soft', d: 'M16.5 11H31.5V16.5C31.5 21.5 26 23 26 24C26 25 31.5 26.5 31.5 31.5V37H16.5V31.5C16.5 26.5 22 25 22 24C22 23 16.5 21.5 16.5 16.5Z' },
      { t: 'accent', d: 'M19 16.5H29C28.2 19.5 25.5 21 24 22C22.5 21 19.8 19.5 19 16.5Z' },
      { t: 'accent', d: 'M24 28L30 35.5H18Z' },
      { t: 'line-accent', d: 'M24 22.5V29', w: 1.8, detail: true },
    ],
  },
  // 18. Hit the goal — bullseye target pierced dead-centre by a feathered steel arrow
  {
    name: 'hit-goal',
    shape: 'disc',
    mounting: 'banner',
    defaultTier: 'house',
    parts: [
      { t: 'deep', d: 'M21 13A13.5 13.5 0 1 0 21.1 13Z' },
      { t: 'main', d: 'M21 11.5A13.5 13.5 0 1 0 21.1 11.5Z' },
      { t: 'cut', d: 'M21 15.8A9.2 9.2 0 1 1 20.9 15.8', w: 2.8 },
      { t: 'soft', d: 'M21 19.6A5.4 5.4 0 1 0 21.1 19.6Z' },
      { t: 'accent', d: 'M21 22A3 3 0 1 0 21.1 22Z' },
      { t: 'line-deep', d: 'M22 24L38 8', w: 3.4 },
      { t: 'line-accent', d: 'M22 23.2L38 7.2', w: 2.2 },
      { t: 'accent', d: 'M34 11.5V6.5L39 4.5L39.5 9.5L43.5 10L41 14L36.5 14Z' },
    ],
  },
  // 19. New talent signed — fountain pen nib inscribing a crisp signature ribbon above a seal
  {
    name: 'talent-signed',
    shape: 'shield',
    mounting: 'ribbon',
    defaultTier: 'gold',
    parts: [
      { t: 'line-soft', d: 'M10 37C14 33 17 37 21 34C25 31 28 36 37 33', w: 2.6 },
      { t: 'deep', d: 'M29.5 8L39.5 18L35 22.5L25 12.5Z', detail: true },
      { t: 'main', d: 'M25.5 12L35.5 22L22 33L11.5 34.5L13 24Z' },
      { t: 'accent', d: 'M27.5 10L37.5 20L35 22.5L25 12.5Z' },
      { t: 'line-deep', d: 'M13.5 32.5L22.5 23.5', w: 1.8 },
      { t: 'deep', d: 'M23.5 21A2.2 2.2 0 1 0 23.6 21Z' },
    ],
  },
  // 20. Script everybody uses — unfurled studio scroll with neat line bars & gold seal ribbon
  {
    name: 'shared-script',
    shape: 'seal',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'deep', d: 'M12 12A4 4 0 0 1 16 8H35A4 4 0 0 1 39 12V15H16V36A4 4 0 0 1 12 40Z' },
      { t: 'main', d: 'M13.5 11.5A3.5 3.5 0 0 1 17 8H36.5A3.5 3.5 0 0 1 40 11.5V14.5H33V36.5A3.5 3.5 0 0 1 29.5 40H13.5Z' },
      { t: 'soft', d: 'M9 33H29.5A3.5 3.5 0 0 1 33 36.5A3.5 3.5 0 0 1 29.5 40H12.5A3.5 3.5 0 0 1 9 36.5Z' },
      { t: 'line-deep', d: 'M17.5 18H28.5M17.5 23H28.5M17.5 28H24.5', w: 2.2 },
      { t: 'accent', d: 'M31.5 24A4.5 4.5 0 1 0 31.6 24Z' },
      { t: 'accent', d: 'M29 31L31.5 37L34 31Z', detail: true },
    ],
  },
]
