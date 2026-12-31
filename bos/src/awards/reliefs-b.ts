// origin: siso build
// Sculpted 48x48 relief drawings for twenty more universal business awards (craft, finance, ops, leadership, launches).
import type { AwardSpec } from './types.ts'

export const RELIEFS_B: readonly AwardSpec[] = [
  // 21. First kind review — crisp speech plaque holding a glowing five-point star
  {
    name: 'first-review',
    shape: 'disc',
    mounting: 'none',
    defaultTier: 'bronze',
    parts: [
      { t: 'deep', d: 'M11 12H37A4.5 4.5 0 0 1 41.5 16.5V30A4.5 4.5 0 0 1 37 34.5H20L12.5 41V34.5H11A4.5 4.5 0 0 1 6.5 30V16.5A4.5 4.5 0 0 1 11 12Z' },
      { t: 'main', d: 'M11 10H37A4.5 4.5 0 0 1 41.5 14.5V28A4.5 4.5 0 0 1 37 32.5H20L12.5 39V32.5H11A4.5 4.5 0 0 1 6.5 28V14.5A4.5 4.5 0 0 1 11 10Z' },
      { t: 'accent', d: 'M24 13.5L26.2 18.2L31.4 18.8L27.6 22.3L28.6 27.4L24 24.9L19.4 27.4L20.4 22.3L16.6 18.8L21.8 18.2Z' },
      { t: 'fine', d: 'M12 15H15', w: 1.8, detail: true },
    ],
  },
  // 22. Zero waste — sculpted twin leaves rising from a crisp single dewdrop stem
  {
    name: 'zero-waste',
    shape: 'hex',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'line-deep', d: 'M24 40V22', w: 2.8 },
      { t: 'main', d: 'M24 26C13 25 8 19 8 11C17 11 23 16 24 26Z' },
      { t: 'soft', d: 'M24 23C25 14 31 9 40 9C40 17 34 23 24 23Z' },
      { t: 'line-deep', d: 'M13.5 16L22 23.5M34.5 14L26 21', w: 1.6, detail: true },
      { t: 'accent', d: 'M24 28C26.5 31.5 28 33.5 28 36A4 4 0 0 1 20 36C20 33.5 21.5 31.5 24 28Z' },
    ],
  },
  // 23. Fastest close — die-struck lightning bolt slicing forward with speed streaks
  {
    name: 'fastest-close',
    shape: 'diamond',
    mounting: 'wings',
    defaultTier: 'silver',
    parts: [
      { t: 'line-soft', d: 'M6 19H14M5 25H12M8 31H15', w: 2.2, detail: true },
      { t: 'deep', d: 'M27 8L14 27H23.5L20 41L36 21H26.5Z' },
      { t: 'main', d: 'M26 6.5L13 25.5H22.5L19 39.5L35 19.5H25.5Z' },
      { t: 'accent', d: 'M25.5 9L17 22.5H24L22 33L31.5 21.5H24.5Z', detail: true },
    ],
  },
  // 24. Biggest order yet — multi-faceted crown diamond above crisp pedestal ticks
  {
    name: 'big-ticket',
    shape: 'octagon',
    mounting: 'banner',
    defaultTier: 'gold',
    parts: [
      { t: 'deep', d: 'M14 14H34L42 23L24 41L6 23Z' },
      { t: 'main', d: 'M14 12H34L41.5 21L24 39L6.5 21Z' },
      { t: 'accent', d: 'M14 12H24L18 21H6.5Z' },
      { t: 'soft', d: 'M34 12H24L30 21H41.5Z' },
      { t: 'soft', d: 'M18 21H30L24 39Z' },
      { t: 'line-deep', d: 'M6.5 21H41.5', w: 1.5, detail: true },
      { t: 'accent', d: 'M38 7L39 9.5L41.5 10.5L39 11.5L38 14L37 11.5L34.5 10.5L37 9.5Z', detail: true },
    ],
  },
  // 25. Steady hand — balanced brass scales with dual hanging pans, level beam & finial
  {
    name: 'steady-hand',
    shape: 'disc',
    mounting: 'none',
    defaultTier: 'silver',
    parts: [
      { t: 'line-deep', d: 'M24 10V36', w: 3 },
      { t: 'main', d: 'M16 36H32L34 40H14Z' },
      { t: 'accent', d: 'M24 7.5A3 3 0 1 0 24.1 7.5Z' },
      { t: 'line', d: 'M10 15H38', w: 3 },
      { t: 'line-soft', d: 'M11 16L7 25.5M11 16L15 25.5M37 16L33 25.5M37 16L41 25.5', w: 1.8, detail: true },
      { t: 'main', d: 'M6 25.5H16A5 5 0 0 1 6 25.5Z' },
      { t: 'soft', d: 'M32 25.5H42A5 5 0 0 1 32 25.5Z' },
    ],
  },
  // 26. First hire — ornate brass door key with notched teeth & bow hole
  {
    name: 'first-hire',
    shape: 'seal',
    mounting: 'none',
    defaultTier: 'bronze',
    parts: [
      { t: 'deep', d: 'M15 26A9.5 9.5 0 1 0 15.1 26Z', detail: true },
      { t: 'main', d: 'M16.5 15.5A9 9 0 1 0 16.6 15.5Z' },
      { t: 'cut', d: 'M16.5 21A3.5 3.5 0 1 0 16.6 21Z' },
      { t: 'main', d: 'M24.5 22.5H41A2 2 0 0 1 43 24.5V26.5H39V32H35V27.5H32V31H28V26.5H24.5Z' },
      { t: 'line-deep', d: 'M27 24.5H39', w: 1.2, detail: true },
    ],
  },
  // 27. Saved the day — bold maritime lighthouse tower sending a crisp beacon across waves
  {
    name: 'saved-the-day',
    shape: 'shield',
    mounting: 'ribbon',
    defaultTier: 'gold',
    parts: [
      { t: 'accent', d: 'M27 14L43 8V22L27 18Z' },
      { t: 'soft', d: 'M21 14L5 8V22L21 18Z', detail: true },
      { t: 'deep', d: 'M24 7L29 12.5H19Z' },
      { t: 'main', d: 'M19.5 12.5H28.5V19H19.5Z' },
      { t: 'accent', d: 'M22 13.5H26V18H22Z' },
      { t: 'main', d: 'M19 19H29L31.5 35H16.5Z' },
      { t: 'deep', d: 'M18.2 24.5H29.8L30.5 29H17.5Z' },
      { t: 'soft', d: 'M7 35C11 33 15 37 19 35C23 33 27 37 31 35C35 33 39 37 41 35V40H7Z' },
    ],
  },
  // 28. Caught a mistake early — crisp brass magnifying glass with diagonal glint & handle
  {
    name: 'sharp-eye',
    shape: 'hex',
    mounting: 'none',
    defaultTier: 'silver',
    parts: [
      { t: 'line-deep', d: 'M29 30L39.5 40.5', w: 5.5 },
      { t: 'line-accent', d: 'M29.5 29.5L39 39', w: 3.4 },
      { t: 'deep', d: 'M20.5 9.5A12 12 0 1 0 20.6 9.5Z' },
      { t: 'main', d: 'M20.5 8A12 12 0 1 0 20.6 8Z' },
      { t: 'cut', d: 'M20.5 11.8A8.2 8.2 0 1 0 20.6 11.8Z' },
      { t: 'line-accent', d: 'M16 17A5.5 5.5 0 0 1 22 14.5', w: 2.2 },
    ],
  },
  // 29. Clean books — hardcover bound ledger spine with gold clasp & tidy tick emblem
  {
    name: 'clean-books',
    shape: 'octagon',
    mounting: 'none',
    defaultTier: 'bronze',
    parts: [
      { t: 'deep', d: 'M12 8H35A3 3 0 0 1 38 11V37A3 3 0 0 1 35 40H12A3.5 3.5 0 0 1 8.5 36.5V11.5A3.5 3.5 0 0 1 12 8Z' },
      { t: 'main', d: 'M15.5 8H36A2.5 2.5 0 0 1 38.5 10.5V35.5A2.5 2.5 0 0 1 36 38H15.5Z' },
      { t: 'accent', d: 'M11 8H15.5V40H11A2.5 2.5 0 0 1 8.5 37.5V10.5A2.5 2.5 0 0 1 11 8Z' },
      { t: 'line-deep', d: 'M21 21L25 25L33 17', w: 2.8 },
      { t: 'soft', d: 'M15.5 34.5H36V37.5H15.5Z', detail: true },
      { t: 'line-deep', d: 'M20 30H31', w: 1.6, detail: true },
    ],
  },
  // 30. Came in on budget — precision gauge arc with steady centred needle & brass cap
  {
    name: 'on-budget',
    shape: 'disc',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'line-deep', d: 'M10 31A15 15 0 0 1 38 31', w: 6 },
      { t: 'line-soft', d: 'M10 31A15 15 0 0 1 19 17.5', w: 4.4 },
      { t: 'line-accent', d: 'M19 17.5A15 15 0 0 1 29 17.5', w: 4.4 },
      { t: 'line', d: 'M29 17.5A15 15 0 0 1 38 31', w: 4.4 },
      { t: 'main', d: 'M22.5 31L24 14L25.5 31Z' },
      { t: 'accent', d: 'M24 27.5A4 4 0 1 0 24.1 27.5Z' },
      { t: 'line-deep', d: 'M12 37H36', w: 2.6 },
    ],
  },
  // 31. Paid in full — embossed circular sovereign coin with stamped inner wreath & check
  {
    name: 'paid-in-full',
    shape: 'seal',
    mounting: 'banner',
    defaultTier: 'gold',
    parts: [
      { t: 'deep', d: 'M24 9.5A16 16 0 1 0 24.1 9.5Z' },
      { t: 'main', d: 'M24 8A16 16 0 1 0 24.1 8Z' },
      { t: 'soft', d: 'M24 11.8A12.2 12.2 0 1 0 24.1 11.8Z' },
      { t: 'cut', d: 'M24 14.5A9.5 9.5 0 1 0 24.1 14.5Z', w: 1.5, detail: true },
      { t: 'line-deep', d: 'M18 24.5L22.2 28.5L30.5 19.5', w: 3.2 },
      { t: 'accent', d: 'M18 23.4L22.2 27.4L30.5 18.4', w: 2.2 },
    ],
  },
  // 32. A hundred orders — structured shopping tote with curved brass handle & "100" crest
  {
    name: 'hundred-orders',
    shape: 'rosette',
    mounting: 'none',
    defaultTier: 'gold',
    stamp: { text: '100', x: 24, y: 29, size: 11.5, tone: 'deep' },
    parts: [
      { t: 'line-accent', d: 'M17 18V13A7 7 0 0 1 31 13V18', w: 3.2 },
      { t: 'deep', d: 'M10 18H38L40 37A3.5 3.5 0 0 1 36.5 40.5H11.5A3.5 3.5 0 0 1 8 37Z' },
      { t: 'main', d: 'M10 16H38L40 35A3.5 3.5 0 0 1 36.5 38.5H11.5A3.5 3.5 0 0 1 8 35Z' },
      { t: 'soft', d: 'M10 16H38L38.6 21.5H9.4Z', detail: true },
    ],
  },
  // 33. A thousand customers — crowned globe crossed by clean meridian arcs
  {
    name: 'thousand-customers',
    shape: 'rosette',
    mounting: 'wings',
    defaultTier: 'gold',
    parts: [
      { t: 'accent', d: 'M17 12L19.5 6.5L24 10L28.5 6.5L31 12Z' },
      { t: 'deep', d: 'M24 13.5A13.5 13.5 0 1 0 24.1 13.5Z' },
      { t: 'main', d: 'M24 12A13.5 13.5 0 1 0 24.1 12Z' },
      { t: 'line-deep', d: 'M10.8 25.5H37.2M24 12C17.5 17 17.5 34 24 39M24 12C30.5 17 30.5 34 24 39', w: 1.8 },
      { t: 'soft', d: 'M13.5 19H34.5M13.5 32H34.5', detail: true },
      { t: 'line-deep', d: 'M13.5 19H34.5M13.5 32H34.5', w: 1.2, detail: true },
    ],
  },
  // 34. Founding member — heavy bevelled cornerstone block anchored by a gold compass star
  {
    name: 'founding-member',
    shape: 'crest',
    mounting: 'banner',
    defaultTier: 'gold',
    parts: [
      { t: 'deep', d: 'M8 29L24 21L40 29L24 38Z' },
      { t: 'main', d: 'M8 18L24 10L40 18L24 26Z' },
      { t: 'soft', d: 'M8 18L24 26V38L8 30Z' },
      { t: 'deep', d: 'M40 18L24 26V38L40 30Z' },
      { t: 'accent', d: 'M24 13L25.8 17L30 18L25.8 19L24 23L22.2 19L18 18L22.2 17Z' },
      { t: 'line-deep', d: 'M12 24.5L20 28.5', w: 1.6, detail: true },
    ],
  },
  // 35. Opened a new place — scalloped storefront awning with open arched door & flag
  {
    name: 'opened-branch',
    shape: 'hex',
    mounting: 'none',
    defaultTier: 'house',
    parts: [
      { t: 'deep', d: 'M10 21H38V39H10Z' },
      { t: 'main', d: 'M10 19H38V37H10Z' },
      { t: 'soft', d: 'M13 24H22V32H13Z' },
      { t: 'deep', d: 'M26 37V25A3.5 3.5 0 0 1 33 25V37Z' },
      { t: 'accent', d: 'M29.5 31.5A1.2 1.2 0 1 0 29.6 31.5Z', detail: true },
      { t: 'accent', d: 'M8 19L11.5 10.5H36.5L40 19A4 4 0 0 1 32 19A4 4 0 0 1 24 19A4 4 0 0 1 16 19A4 4 0 0 1 8 19Z' },
      { t: 'line-deep', d: 'M16 10.5V19M24 10.5V19M32 10.5V19', w: 1.4, detail: true },
    ],
  },
  // 36. Launched something new — ascending rocket lifting cleanly through a twin cloud ring
  {
    name: 'launched-product',
    shape: 'diamond',
    mounting: 'ribbon',
    defaultTier: 'house',
    parts: [
      { t: 'accent', d: 'M24 31C26.5 34.5 27.5 37 24 41.5C20.5 37 21.5 34.5 24 31Z' },
      { t: 'soft', d: 'M18 24L11 30L17 31ZM30 24L37 30L31 31Z' },
      { t: 'deep', d: 'M24 7C30 13 31.5 21 29.5 30H18.5C16.5 21 18 13 24 7Z' },
      { t: 'main', d: 'M23.5 6C29 12 30.5 20 28.5 29H19.5C17.5 20 19 12 23.5 6Z' },
      { t: 'cut', d: 'M24 15A3.2 3.2 0 1 0 24.1 15Z' },
      { t: 'accent', d: 'M24 16A2.2 2.2 0 1 0 24.1 16Z' },
      { t: 'soft', d: 'M8 38C8 35 12 34 15 35C18 33 22 36 22 39H8Z', detail: true },
      { t: 'soft', d: 'M26 39C26 36 30 33 33 35C36 34 40 35 40 38V39H26Z', detail: true },
    ],
  },
  // 37. Best month yet — rising four-bar chart plinth crowned by a bright peak arrow & star
  {
    name: 'top-month',
    shape: 'octagon',
    mounting: 'banner',
    defaultTier: 'gold',
    parts: [
      { t: 'soft', d: 'M8 30H14V39H8Z' },
      { t: 'soft', d: 'M16 25H22V39H16Z' },
      { t: 'main', d: 'M24 20H30V39H24Z' },
      { t: 'accent', d: 'M32 13H39V39H32Z' },
      { t: 'line-deep', d: 'M8 23L19 15L26 17L35.5 7.5', w: 2.2 },
      { t: 'accent', d: 'M35.5 4L36.8 6.8L39.8 7.2L37.6 9.3L38.2 12.2L35.5 10.7L32.8 12.2L33.4 9.3L31.2 7.2L34.2 6.8Z' },
      { t: 'line-deep', d: 'M6 39H42', w: 2.4 },
    ],
  },
  // 38. Taught five people — five-branched botanical laurel tree rooted in a golden seed
  {
    name: 'mentor-five',
    shape: 'seal',
    mounting: 'none',
    defaultTier: 'silver',
    parts: [
      { t: 'line-deep', d: 'M24 40V16', w: 2.8 },
      { t: 'line-deep', d: 'M24 31L13 24M24 31L35 24M24 23L15 16M24 23L33 16', w: 2, detail: true },
      { t: 'accent', d: 'M24 7C27.5 10.5 27.5 15 24 18C20.5 15 20.5 10.5 24 7Z' },
      { t: 'main', d: 'M11 13C15.5 12.5 18 15 18.5 19.5C14 20 11.5 17.5 11 13Z' },
      { t: 'main', d: 'M37 13C32.5 12.5 30 15 29.5 19.5C34 20 36.5 17.5 37 13Z' },
      { t: 'soft', d: 'M8 23C12.5 22 15.5 24 16.5 28C12 29 9 27 8 23Z' },
      { t: 'soft', d: 'M40 23C35.5 22 32.5 24 31.5 28C36 29 39 27 40 23Z' },
    ],
  },
  // 39. Held the weekend — crenellated fortress keep shield warmed by an arched lantern gate
  {
    name: 'weekend-hero',
    shape: 'shield',
    mounting: 'none',
    defaultTier: 'bronze',
    parts: [
      { t: 'deep', d: 'M10 15H16V19H21V15H27V19H32V15H38V39H10Z' },
      { t: 'main', d: 'M10 13H16V17H21V13H27V17H32V13H38V37H10Z' },
      { t: 'deep', d: 'M19 37V27A5 5 0 0 1 29 27V37Z' },
      { t: 'accent', d: 'M21 37V28A3 3 0 0 1 27 28V37Z' },
      { t: 'line-deep', d: 'M14 23H16M32 23H34', w: 2, detail: true },
      { t: 'line-accent', d: 'M24 11V7M24 7H29L27.5 9L29 11H24', w: 1.6, detail: true },
    ],
  },
  // 40. Calm in a rush — precision compass rose suspended over still concentric rings
  {
    name: 'calm-crisis',
    shape: 'disc',
    mounting: 'ribbon',
    defaultTier: 'house',
    parts: [
      { t: 'line-soft', d: 'M24 7.5A16.5 16.5 0 1 0 24.1 7.5Z', w: 1.6, detail: true },
      { t: 'line-deep', d: 'M24 11A13 13 0 1 0 24.1 11Z', w: 2.2 },
      { t: 'main', d: 'M24 6L28.5 24L24 42L19.5 24Z' },
      { t: 'soft', d: 'M6 24L24 19.5L42 24L24 28.5Z' },
      { t: 'accent', d: 'M24 6L28.5 24H24Z' },
      { t: 'deep', d: 'M24 42L19.5 24H24Z' },
      { t: 'accent', d: 'M24 20.5A3.5 3.5 0 1 0 24.1 20.5Z' },
    ],
  },
]
