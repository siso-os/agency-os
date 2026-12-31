// origin: siso build
// Data table for all 16 Atelier crew characters: silhouette traits, colour share, hat, collar, garment, and tool.
import type { ReactNode } from 'react'

export const CREW_ROLES = [
  'seller',
  'bookkeeper',
  'stock',
  'buyer',
  'support',
  'marketer',
  'planner',
  'researcher',
  'writer',
  'coach',
  'producer',
  'scout',
  'checker',
  'dispatcher',
  'cashier',
  'deputy',
] as const

export type CrewRole = (typeof CREW_ROLES)[number]

export const CREW_STATES = [
  'resting',
  'listening',
  'thinking',
  'working',
  'asking',
  'done',
  'stuck',
] as const

export type CrewState = (typeof CREW_STATES)[number]

export type CrewShare = 'main' | 'soft' | 'deep' | 'paper' | 'gold'
export type CrewMotion = 'bob' | 'tilt' | 'wave' | 'scan' | 'write' | 'stamp' | 'tick'

export interface CrewSpec {
  role: CrewRole
  title: string
  share: CrewShare
  motion: CrewMotion
  hat: ReactNode
  collar: ReactNode
  garment: ReactNode
  tool: ReactNode
}

/** Shared minimal light-sheen arc placed on hats/domes for top-left lighting. */
const shine = (d: string, o = 0.28) => (
  <path d={d} fill="none" stroke="var(--sys-sheen)" strokeWidth="2.2" strokeLinecap="round" opacity={o} />
)

/** Shared peg hand resting beside a tool. */
const hand = (cx: number, cy: number) => (
  <circle cx={cx} cy={cy} r="3.4" fill="var(--cr-face)" stroke="var(--cr-face-shade)" strokeWidth="1" />
)

export const CREW_SPECS: Record<CrewRole, CrewSpec> = {
  seller: {
    role: 'seller',
    title: 'Seller',
    share: 'main',
    motion: 'bob',
    garment: (
      <>
        <path d="M33 61 C37 59 59 59 63 61 L65 98.5 C59.5 100.8 53.5 101.5 48 101.5 C42.5 101.5 36.5 100.8 31 98.5 Z" fill="var(--cr-paper)" />
        <path d="M38 61 V68 M58 61 V68" stroke="var(--cr-gold)" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="38.5" y="77" width="19" height="12" rx="3" fill="var(--cr-tint)" />
        <path d="M41.5 81 H54.5" stroke="var(--cr-soft)" strokeWidth="1.4" strokeLinecap="round" />
      </>
    ),
    collar: (
      <>
        <path d="M31 53 C35 46.5 61 46.5 65 53 C63.5 60 32.5 60 31 53 Z" fill="var(--cr-gold)" />
        <path d="M33 55 C40 60 56 60 63 55" fill="none" stroke="var(--cr-gold-deep)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
        <circle cx="48" cy="58.5" r="2.6" fill="var(--cr-paper)" />
      </>
    ),
    hat: (
      <>
        <path d="M29.5 32.5 C29.5 19.5 38 13.5 49 13.5 C59.5 13.5 66.5 19.5 66.5 31 C59 27.8 37 27.8 29.5 32.5 Z" fill="var(--cr-hat-b)" />
        <path d="M28 31.5 C36 27 60 26.5 68.5 31 C63.5 34.8 36 35.8 28 31.5 Z" fill="var(--cr-main)" />
        <circle cx="48" cy="13.5" r="2.6" fill="var(--cr-gold)" />
        {shine('M34.5 22.5 C38 18 43 16.2 47.5 16.2')}
      </>
    ),
    tool: (
      <g transform="translate(61 63)">
        <path d="M6.5 7.5 C6.5 2 15.5 2 15.5 7.5" fill="none" stroke="var(--cr-gold-deep)" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M3 7.5 H19 L21.5 27 A3 3 0 0 1 18.5 30 H3.5 A3 3 0 0 1 0.5 27 Z" fill="var(--cr-paper)" />
        <path d="M3 7.5 H19 L19.8 12.5 H2.2 Z" fill="var(--cr-gold)" />
        <path d="M11 12.5 L12.5 30 H18.5 A3 3 0 0 0 21.5 27 L19.8 12.5 Z" fill="var(--cr-tint)" opacity="0.55" />
        <rect x="7" y="17.5" width="8" height="6" rx="1.6" fill="var(--cr-soft)" />
        {hand(4.5, 9)}
      </g>
    ),
  },

  bookkeeper: {
    role: 'bookkeeper',
    title: 'Bookkeeper',
    share: 'deep',
    motion: 'tilt',
    garment: (
      <>
        <path d="M40 56 H56 L58 100.5 C54.5 101.3 51.2 101.6 48 101.6 C44.8 101.6 41.5 101.3 38 100.5 Z" fill="var(--cr-paper)" />
        <path d="M48 61 V100" stroke="var(--cr-paper-line)" strokeWidth="1.3" />
        <circle cx="48" cy="70" r="1.8" fill="var(--cr-gold)" />
        <circle cx="48" cy="80" r="1.8" fill="var(--cr-gold)" />
        <circle cx="48" cy="90" r="1.8" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        <path d="M33 52.5 L48 61 L40 62 L31.5 55 Z" fill="var(--cr-paper)" />
        <path d="M63 52.5 L48 61 L56 62 L64.5 55 Z" fill="var(--cr-paper)" />
        <path d="M43.5 58 L48 61 L52.5 58 L52.5 64 L48 61 L43.5 64 Z" fill="var(--cr-gold)" />
        <circle cx="48" cy="61" r="2" fill="var(--cr-gold-deep)" />
      </>
    ),
    hat: (
      <>
        <path d="M32.5 29 C33 17 40 13 48 13 C56 13 63 17 63.5 29 Z" fill="var(--cr-hat-b)" />
        {/* Banker's curved shade visor band */}
        <path d="M29 29 C35 23.5 61 23.5 67 29 L67 31.5 C60 27.5 36 27.5 29 31.5 Z" fill="var(--cr-gold)" />
        <path d="M27.5 31 C36 27.5 60 27.5 68.5 31 C65 34.8 31 34.8 27.5 31 Z" fill="var(--cr-soft)" opacity="0.92" />
        <path d="M31.5 25 H64.5" stroke="var(--cr-gold-deep)" strokeWidth="1.2" opacity="0.5" />
        {shine('M36.5 21 C39.5 17 43.5 15.8 47.5 15.8')}
      </>
    ),
    tool: (
      <g transform="translate(60 64)">
        <rect x="1" y="4" width="22" height="20" rx="2.5" fill="var(--cr-deep)" />
        <path d="M3 2.5 C6.5 2.5 10.5 3.5 12 5 V21.5 C10 20 6.5 19.5 3 19.5 Z" fill="var(--cr-paper)" />
        <path d="M21 2.5 C17.5 2.5 13.5 3.5 12 5 V21.5 C14 20 17.5 19.5 21 19.5 Z" fill="var(--cr-tint)" />
        <path d="M5.5 8 H9.5 M5.5 12 H9.5 M5.5 16 H8.5 M14.5 8 H18.5 M14.5 12 H18.5" stroke="var(--cr-soft)" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M12 5 V21.5" stroke="var(--cr-gold)" strokeWidth="2" />
        {hand(4, 18)}
      </g>
    ),
  },

  stock: {
    role: 'stock',
    title: 'Stock keeper',
    share: 'soft',
    motion: 'bob',
    garment: (
      <>
        <path d="M31 61 C36 59 60 59 65 61 L67.5 98 C61.5 100.5 54.5 101.5 48 101.5 C41.5 101.5 34.5 100.5 28.5 98 Z" fill="var(--cr-deep)" />
        <path d="M37 60 V71 M59 60 V71" stroke="var(--cr-soft)" strokeWidth="3" strokeLinecap="round" />
        <circle cx="37" cy="71" r="2.2" fill="var(--cr-gold)" />
        <circle cx="59" cy="71" r="2.2" fill="var(--cr-gold)" />
        <rect x="37" y="79" width="22" height="11" rx="2.5" fill="var(--cr-main)" />
        <path d="M40 83 H56" stroke="var(--cr-paper)" strokeWidth="1.3" strokeDasharray="2 2.5" opacity="0.7" />
      </>
    ),
    collar: (
      <>
        <path d="M31 53 C36 47 60 47 65 53 C63.5 59.5 32.5 59.5 31 53 Z" fill="var(--cr-paper)" />
        <path d="M39 51 V57.5 M45 52 V58 M51 52 V58 M57 51 V57.5" stroke="var(--cr-soft)" strokeWidth="1.4" strokeLinecap="round" />
      </>
    ),
    hat: (
      <>
        {/* Folded knit watch cap */}
        <path d="M31 28 C31 15 39 10 48 10 C57 10 65 15 65 28 Z" fill="var(--cr-hat-b)" />
        <circle cx="48" cy="10" r="3" fill="var(--cr-gold)" />
        <rect x="28.5" y="23" width="39" height="9" rx="4.5" fill="var(--cr-main)" />
        <path d="M35 24.5 V30.5 M41.5 24 V31 M48 24 V31 M54.5 24 V31 M61 24.5 V30.5" stroke="var(--cr-deep)" strokeWidth="1.4" strokeLinecap="round" opacity="0.5" />
        {shine('M35 19 C38 14.8 42.5 13 46.5 13')}
      </>
    ),
    tool: (
      <g transform="translate(59 64)">
        <rect x="1" y="4" width="23" height="21" rx="3" fill="var(--cr-gold-soft)" stroke="var(--cr-gold-deep)" strokeWidth="1.2" />
        <path d="M1 12 H24 V22 A3 3 0 0 1 21 25 H4 A3 3 0 0 1 1 22 Z" fill="var(--cr-gold)" opacity="0.88" />
        <path d="M1 8.5 L12.5 4.2 L24 8.5" fill="none" stroke="var(--cr-paper)" strokeWidth="1.2" opacity="0.65" />
        <rect x="9.5" y="4" width="6" height="9" rx="1" fill="var(--cr-paper)" />
        <path d="M12.5 5 V12" stroke="var(--cr-gold-deep)" strokeWidth="1.2" strokeDasharray="1.8 1.8" />
        {hand(4.5, 19)}
      </g>
    ),
  },

  buyer: {
    role: 'buyer',
    title: 'Buyer',
    share: 'paper',
    motion: 'tilt',
    garment: (
      <>
        <path d="M31 61 C36 59 60 59 65 61 L69 96.5 C63 99.8 55.5 101.5 48 101.5 C40.5 101.5 33 99.8 27 96.5 Z" fill="var(--cr-deep)" opacity="0.14" />
        <path d="M27 79 H69" stroke="var(--cr-deep)" strokeWidth="3.5" />
        <rect x="44" y="76" width="8" height="6" rx="1.6" fill="var(--cr-gold)" />
        <circle cx="41" cy="68" r="1.8" fill="var(--cr-deep)" />
        <circle cx="55" cy="68" r="1.8" fill="var(--cr-deep)" />
        <circle cx="41" cy="89" r="1.8" fill="var(--cr-deep)" />
        <circle cx="55" cy="89" r="1.8" fill="var(--cr-deep)" />
      </>
    ),
    collar: (
      <>
        <path d="M30 53 L48 64 L48 53 Z" fill="var(--cr-deep)" />
        <path d="M66 53 L48 64 L48 53 Z" fill="var(--cr-main)" />
        <path d="M32 52 L43 59 L38 64 L29 56 Z" fill="var(--cr-soft)" />
        <path d="M64 52 L53 59 L58 64 L67 56 Z" fill="var(--cr-soft)" />
      </>
    ),
    hat: (
      <>
        {/* Tailored cloche / trilby brimmed hat */}
        <path d="M33 27 C33.5 14 40 11 48 11 C56 11 62.5 14 63 27 Z" fill="var(--cr-hat-b)" />
        <path d="M32 23.5 H64 V27.5 H32 Z" fill="var(--cr-gold)" />
        <path d="M23 28.5 C31 24.5 65 24.5 73 28.5 C67 32.5 29 32.5 23 28.5 Z" fill="var(--cr-main)" />
        {shine('M36.5 19 C39.5 14.5 43.5 13 47 13')}
      </>
    ),
    tool: (
      <g transform="translate(61 62)">
        {/* Sample swatch & price tag fan */}
        <g transform="rotate(14 10 22)">
          <rect x="4" y="2" width="13" height="22" rx="2.5" fill="var(--cr-soft)" />
        </g>
        <g transform="rotate(-2 10 22)">
          <path d="M4 5 H14 L18 9 V24 A2.5 2.5 0 0 1 15.5 26.5 H6.5 A2.5 2.5 0 0 1 4 24 Z" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.2" />
          <circle cx="11" cy="9.5" r="2" fill="var(--cr-gold)" />
          <path d="M7.5 15 H14.5 M7.5 19.5 H12.5" stroke="var(--cr-main)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        {hand(5.5, 19)}
      </g>
    ),
  },

  support: {
    role: 'support',
    title: 'Support agent',
    share: 'soft',
    motion: 'wave',
    garment: (
      <>
        <path d="M46 58 V101" stroke="var(--cr-paper)" strokeWidth="2.4" opacity="0.7" />
        <circle cx="48" cy="70" r="2" fill="var(--cr-gold)" />
        <circle cx="48" cy="80" r="2" fill="var(--cr-paper)" />
        <rect x="36" y="75" width="9" height="10" rx="2" fill="var(--cr-paper)" opacity="0.82" />
      </>
    ),
    collar: (
      <>
        <path d="M29 55 C35 46 61 46 67 55 C62 63.5 34 63.5 29 55 Z" fill="var(--cr-paper)" />
        <circle cx="48" cy="59.5" r="3" fill="var(--cr-gold)" />
      </>
    ),
    hat: (
      <>
        {/* Friendly studio headset arc with soft side cushions */}
        <path d="M30 35 C30 18.5 66 18.5 66 35" fill="none" stroke="var(--cr-hat-b)" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M34 24 C39 18 57 18 62 24" fill="none" stroke="var(--sys-sheen)" strokeWidth="1.6" strokeLinecap="round" opacity="0.35" />
        <rect x="26" y="30" width="7.5" height="12.5" rx="3.8" fill="var(--cr-main)" />
        <rect x="62.5" y="30" width="7.5" height="12.5" rx="3.8" fill="var(--cr-main)" />
        <rect x="27.5" y="33" width="2.2" height="6.5" rx="1.1" fill="var(--cr-gold)" />
        <rect x="66.3" y="33" width="2.2" height="6.5" rx="1.1" fill="var(--cr-gold)" />
        <path d="M30 41 C31 46.5 36.5 47.5 42 47" fill="none" stroke="var(--cr-deep)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="42.5" cy="47" r="2.1" fill="var(--cr-gold)" />
      </>
    ),
    tool: (
      <g transform="translate(61 63)">
        <rect x="2" y="5" width="22" height="16" rx="3.5" fill="var(--cr-paper)" stroke="var(--cr-main)" strokeWidth="1.4" />
        <path d="M3 19.5 L10 13 M23 19.5 L16 13" stroke="var(--cr-tint)" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M3.5 7 L13 14.5 L22.5 7" fill="none" stroke="var(--cr-main)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="21" cy="5.5" r="3.4" fill="var(--cr-gold)" />
        {hand(5, 19)}
      </g>
    ),
  },

  marketer: {
    role: 'marketer',
    title: 'Marketer',
    share: 'gold',
    motion: 'wave',
    garment: (
      <>
        <path d="M32 58 L66 96 L56 100 L27 65 Z" fill="var(--cr-deep)" opacity="0.92" />
        <circle cx="38" cy="72" r="2.4" fill="var(--cr-paper)" />
        <path d="M32 58 L66 96" stroke="var(--cr-soft)" strokeWidth="1.5" opacity="0.55" />
      </>
    ),
    collar: (
      <>
        <path d="M32 53 C36 47 60 47 64 53 C60 59.5 36 59.5 32 53 Z" fill="var(--cr-deep)" />
        <circle cx="48" cy="57.5" r="2.4" fill="var(--cr-paper)" />
      </>
    ),
    hat: (
      <>
        {/* Asymmetric high artist beret */}
        <path d="M27 29 C26 16 40 9 54 11 C66 13 70 21 66 29 C58 26.5 37 26.5 27 29 Z" fill="var(--cr-hat-b)" />
        <path d="M30 28 C37 25 57 25 65 28" stroke="var(--cr-main)" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M47 11 L49 6.5" stroke="var(--cr-gold)" strokeWidth="2.8" strokeLinecap="round" />
        {shine('M34 19 C39 14.2 46 13.5 52 14.5')}
      </>
    ),
    tool: (
      <g transform="translate(60 60)">
        <path d="M6 16 L8 25 H12 L10 17 Z" fill="var(--cr-deep)" />
        <path d="M3 11 H8 L21 4 V22 L8 16 H3 A2 2 0 0 1 1 14 V13 A2 2 0 0 1 3 11 Z" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.3" />
        <path d="M3 11 H8 V16 H3 A2 2 0 0 1 1 14 V13 A2 2 0 0 1 3 11 Z" fill="var(--cr-deep)" />
        <path d="M20 4.5 V21.5" stroke="var(--cr-main)" strokeWidth="3" strokeLinecap="round" />
        <path d="M24.5 9.5 C26.5 11.5 26.5 14.5 24.5 16.5" fill="none" stroke="var(--cr-gold-deep)" strokeWidth="1.8" strokeLinecap="round" />
        {hand(6, 20)}
      </g>
    ),
  },

  planner: {
    role: 'planner',
    title: 'Planner',
    share: 'paper',
    motion: 'write',
    garment: (
      <>
        <path d="M34 61 H62 L64 98 C58.5 100.5 53 101.5 48 101.5 C43 101.5 37.5 100.5 32 98 Z" fill="var(--cr-soft)" opacity="0.45" />
        <path d="M48 61 V100 M33 73 H63 M32 85 H64" stroke="var(--cr-paper)" strokeWidth="1.5" opacity="0.8" />
        <rect x="49.5" y="74.5" width="11" height="9" rx="1.8" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        <rect x="33" y="48.5" width="30" height="8.5" rx="4.2" fill="var(--cr-deep)" />
        <path d="M45 49 V56.5 M51 49 V56.5" stroke="var(--cr-gold)" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
    hat: (
      <>
        {/* Flat-top boater / conductor cap */}
        <path d="M33 27 V16 A3 3 0 0 1 36 13 H60 A3 3 0 0 1 63 16 V27 Z" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.2" />
        <rect x="32.5" y="21.5" width="31" height="4.5" fill="var(--cr-gold)" />
        <rect x="24" y="26.5" width="48" height="5" rx="2.5" fill="var(--cr-deep)" />
        {shine('M36 16.5 H50', 0.5)}
      </>
    ),
    tool: (
      <g transform="translate(61 63)">
        <rect x="2" y="5" width="21" height="20" rx="3" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.2" />
        <path d="M2 8 A3 3 0 0 1 5 5 H20 A3 3 0 0 1 23 8 V10.5 H2 Z" fill="var(--cr-main)" />
        <path d="M8 2.5 V7 M17 2.5 V7" stroke="var(--cr-deep)" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="6" y="13.5" width="4" height="4" rx="1" fill="var(--cr-soft)" />
        <rect x="12" y="13.5" width="4" height="4" rx="1" fill="var(--cr-gold)" />
        <rect x="6" y="19" width="4" height="3.5" rx="1" fill="var(--cr-tint)" />
        {hand(4.5, 19)}
      </g>
    ),
  },

  researcher: {
    role: 'researcher',
    title: 'Researcher',
    share: 'deep',
    motion: 'scan',
    garment: (
      <>
        <path d="M35 66 H61 L63 99 C58 100.8 53 101.5 48 101.5 C43 101.5 38 100.8 33 99 Z" fill="var(--cr-main)" opacity="0.5" />
        <path d="M48 62 V101" stroke="var(--cr-soft)" strokeWidth="1.5" opacity="0.55" />
        <rect x="37" y="75" width="8.5" height="9" rx="1.8" fill="var(--cr-paper)" opacity="0.88" />
        <path d="M40 72 V77" stroke="var(--cr-gold)" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
    collar: (
      <>
        {/* Scholar capelet */}
        <path d="M27 57 C32 47 64 47 69 57 C66 64 56 66 48 66 C40 66 30 64 27 57 Z" fill="var(--cr-soft)" />
        <path d="M48 54 V66" stroke="var(--cr-deep)" strokeWidth="1.6" />
        <circle cx="48" cy="57" r="2.8" fill="var(--cr-gold)" />
      </>
    ),
    hat: (
      <>
        {/* Peaked scholar flat cap with brass band pip */}
        <path d="M30 28 C31 15 41 11.5 52 12 C62 12.5 67 18.5 67 28 Z" fill="var(--cr-hat-a)" />
        <path d="M29 27 C37 24 59 24 69 27.5 C64 31.5 36 32.5 29 27 Z" fill="var(--cr-hat-b)" />
        <circle cx="59" cy="22" r="3.4" fill="var(--cr-gold)" />
        <circle cx="59" cy="22" r="1.5" fill="var(--cr-paper)" />
        {shine('M36 20 C40 15.8 46 14.5 52 14.8')}
      </>
    ),
    tool: (
      <g transform="translate(60 61)">
        <path d="M16 17 L23 25.5" stroke="var(--cr-deep)" strokeWidth="3.8" strokeLinecap="round" />
        <circle cx="11" cy="11.5" r="8.5" fill="var(--cr-paper)" stroke="var(--cr-gold)" strokeWidth="2.8" />
        <path d="M7.5 8.5 A5 5 0 0 1 12.5 6.8" fill="none" stroke="var(--cr-soft)" strokeWidth="1.6" strokeLinecap="round" />
        {hand(16, 20.5)}
      </g>
    ),
  },

  writer: {
    role: 'writer',
    title: 'Writer',
    share: 'paper',
    motion: 'write',
    garment: (
      <>
        <path d="M40 60 H56 L58 100.5 C54.5 101.2 51.2 101.5 48 101.5 C44.8 101.5 41.5 101.2 38 100.5 Z" fill="var(--cr-tint)" />
        <path d="M43 72 H53 M43 78 H53 M43 84 H50" stroke="var(--cr-soft)" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
    collar: (
      <>
        {/* Draped cozy scarf with hanging tail */}
        <path d="M35 58 L38 78 L45 75 L42 58 Z" fill="var(--cr-gold-deep)" />
        <path d="M29 54 C35 46 61 46 67 54 C65 62.5 31 62.5 29 54 Z" fill="var(--cr-gold)" />
        <path d="M33 56.5 C41 60.5 55 60.5 63 56.5" fill="none" stroke="var(--cr-paper)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
      </>
    ),
    hat: (
      <>
        {/* Soft cuffed cap with tucked quill feather */}
        <path d="M60.5 24.5 C64.5 17 68 10.5 70.5 7.8 C69.5 14 66.5 20.5 63 26 Z" fill="var(--cr-gold)" />
        <path d="M59.8 25 L68.8 10" stroke="var(--cr-paper)" strokeWidth="1.2" strokeLinecap="round" opacity="0.72" />
        <path d="M29.5 30 C30 16.5 38.5 12 48.5 12 C58 12 66 17 66.5 30 Z" fill="var(--cr-hat-b)" />
        <rect x="28" y="25.5" width="40" height="6.5" rx="3.2" fill="var(--cr-main)" />
        {shine('M35 20 C38.5 15.8 43 14.5 47.5 14.5')}
      </>
    ),
    tool: (
      <g transform="translate(61 59)">
        <path d="M8 22 L17 4 C19 6 20.5 8 19.5 11 L12 24 Z" fill="var(--cr-deep)" />
        <path d="M8 22 L6.5 28 L12 24 Z" fill="var(--cr-gold)" />
        <path d="M8 25.5 L10 22" stroke="var(--cr-deep)" strokeWidth="1" strokeLinecap="round" />
        <path d="M2 27.5 H20" stroke="var(--cr-soft)" strokeWidth="2.2" strokeLinecap="round" />
        {hand(11.5, 19.5)}
      </g>
    ),
  },

  coach: {
    role: 'coach',
    title: 'Coach',
    share: 'main',
    motion: 'tick',
    garment: (
      <>
        <path d="M44.5 60 H51.5 V101.5 H44.5 Z" fill="var(--cr-paper)" opacity="0.88" />
        {/* Whistle lanyard + gold whistle on chest */}
        <path d="M40 53 L48 73 L56 53" fill="none" stroke="var(--cr-gold-soft)" strokeWidth="1.6" />
        <path d="M45 72 H52.5 A3 3 0 1 1 49.5 76.5 L45 75 Z" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        <path d="M31 52 L48 62.5 L65 52 L66 57 L48 67 L30 57 Z" fill="var(--cr-deep)" />
        <path d="M34 53 L48 61.5 L62 53" fill="none" stroke="var(--cr-paper)" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
    hat: (
      <>
        {/* Clean curved-bill track cap */}
        <path d="M31 28 C31 15 39 11 48 11 C57 11 65 15 65 28 Z" fill="var(--cr-hat-b)" />
        <path d="M48 11 V26" stroke="var(--cr-soft)" strokeWidth="1.6" opacity="0.45" />
        <path d="M31 26 H69.5 C71 26 71.5 28.5 68 30 C59 32.5 39 32.5 30 30 Z" fill="var(--cr-gold)" />
        <circle cx="48" cy="11.5" r="2.1" fill="var(--cr-gold)" />
        {shine('M35 20.5 C38.5 16 42.5 14 46.5 14')}
      </>
    ),
    tool: (
      <g transform="translate(61 63)">
        <rect x="9.5" y="1" width="5" height="3.5" rx="1.2" fill="var(--cr-gold-deep)" />
        <path d="M18 5 L20.5 3" stroke="var(--cr-gold-deep)" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="12" cy="14" r="9.5" fill="var(--cr-paper)" stroke="var(--cr-gold)" strokeWidth="2.5" />
        <circle cx="12" cy="14" r="1.6" fill="var(--cr-deep)" />
        <path d="M12 14 V8.5 M12 14 L15.5 16" stroke="var(--cr-deep)" strokeWidth="1.8" strokeLinecap="round" />
        {hand(5.5, 20)}
      </g>
    ),
  },

  producer: {
    role: 'producer',
    title: 'Producer',
    share: 'deep',
    motion: 'wave',
    garment: (
      <>
        <path d="M33 60 L62 98" stroke="var(--cr-main)" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
        <rect x="52" y="79" width="11" height="9" rx="2" fill="var(--cr-soft)" />
        <circle cx="57.5" cy="83.5" r="1.8" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        <rect x="31" y="49" width="34" height="10" rx="5" fill="var(--cr-main)" />
        <path d="M36 54 H60" stroke="var(--cr-deep)" strokeWidth="1.4" opacity="0.45" />
        <circle cx="38" cy="54" r="2.2" fill="var(--cr-gold)" />
      </>
    ),
    hat: (
      <>
        {/* Studio stage cap with monitor ear-cup & live cue dot */}
        <path d="M31 28 C31.5 15.5 39.5 11.5 48.5 11.5 C57.5 11.5 65 16 65.5 28 Z" fill="var(--cr-hat-b)" />
        <path d="M27 28 C35 24 61 24 68 28 C64 31.5 34 32 27 28 Z" fill="var(--cr-main)" />
        <rect x="61.5" y="29" width="8.5" height="13.5" rx="4" fill="var(--cr-main)" stroke="var(--cr-deep)" strokeWidth="1.2" />
        <circle cx="65.8" cy="35.8" r="2.3" fill="var(--cr-gold)" />
        <circle cx="37" cy="22.5" r="2.4" fill="var(--cr-crit)" />
        {shine('M36 18 C39.5 14.5 44 13.5 48.5 13.5')}
      </>
    ),
    tool: (
      <g transform="translate(59 62)">
        {/* Show clapperboard */}
        <rect x="2" y="10" width="22" height="16" rx="2.5" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.4" />
        <path d="M5.5 16 H18.5 M5.5 20.5 H14" stroke="var(--cr-soft)" strokeWidth="1.6" strokeLinecap="round" />
        <g transform="rotate(-12 3 10)">
          <rect x="2" y="4.5" width="22" height="5.5" rx="1.6" fill="var(--cr-deep)" />
          <path d="M7 4.5 L10 10 M13 4.5 L16 10 M19 4.5 L21.5 9.5" stroke="var(--cr-gold)" strokeWidth="2.2" />
        </g>
        {hand(5, 22)}
      </g>
    ),
  },

  scout: {
    role: 'scout',
    title: 'Scout',
    share: 'soft',
    motion: 'scan',
    garment: (
      <>
        <path d="M63 59 L31 97" stroke="var(--cr-gold-deep)" strokeWidth="4" strokeLinecap="round" />
        <rect x="35" y="79" width="8" height="6" rx="1.5" fill="var(--cr-gold)" />
        <rect x="46" y="76" width="12" height="10" rx="2" fill="var(--cr-deep)" opacity="0.22" />
      </>
    ),
    collar: (
      <>
        <path d="M31 53 C36 47 60 47 65 53 L60 61 L48 64 L36 61 Z" fill="var(--cr-gold)" />
        <path d="M44 61 L48 69 L52 61 Z" fill="var(--cr-gold-deep)" />
        <circle cx="48" cy="59.5" r="2.6" fill="var(--cr-paper)" />
      </>
    ),
    hat: (
      <>
        {/* Wide-brimmed field hat with pinched crown */}
        <path d="M34 26 C35 16 40 11 45 12 C47 12.5 47 14 48 14 C49 14 49 12.5 51 12 C56 11 61 16 62 26 Z" fill="var(--cr-hat-b)" />
        <rect x="33.5" y="22.5" width="29" height="4" fill="var(--cr-gold)" />
        <path d="M19 28 C29 24.5 67 24.5 77 28 C69 32.5 27 32.5 19 28 Z" fill="var(--cr-main)" />
        {shine('M38 18 C40.5 15 43.5 14 46 14.5')}
      </>
    ),
    tool: (
      <g transform="translate(62 56)">
        {/* Brass pocket spyglass */}
        <g transform="rotate(-26 12 18)">
          <rect x="3" y="12.5" width="16" height="6.5" rx="2" fill="var(--cr-gold-deep)" />
          <rect x="10" y="11" width="11" height="9.5" rx="2.2" fill="var(--cr-gold)" />
          <rect x="18" y="9.5" width="6.5" height="12.5" rx="2.2" fill="var(--cr-deep)" />
          <line x1="24" y1="12" x2="24" y2="19.5" stroke="var(--cr-paper)" strokeWidth="1.8" strokeLinecap="round" />
        </g>
        {hand(9, 21.5)}
      </g>
    ),
  },

  checker: {
    role: 'checker',
    title: 'Quality checker',
    share: 'main',
    motion: 'stamp',
    garment: (
      <>
        <path d="M41 62 H55 L56.5 101 H39.5 Z" fill="var(--cr-deep)" opacity="0.34" />
        <path d="M48 62 V100.5" stroke="var(--cr-paper)" strokeWidth="1.4" opacity="0.65" />
        <circle cx="48" cy="72" r="1.9" fill="var(--cr-gold)" />
        <circle cx="48" cy="83" r="1.9" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        <path d="M31 53 C36 47 60 47 65 53 L64 59 L48 62 L32 59 Z" fill="var(--cr-paper)" />
        <path d="M43 53.5 L48 58 L53 53.5" fill="none" stroke="var(--cr-deep)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    hat: (
      <>
        {/* Crisp peaked inspector cap with shield pip */}
        <path d="M29 25 L34 12 C42 9.5 54 9.5 62 12 L67 25 Z" fill="var(--cr-hat-b)" />
        <rect x="29" y="23.5" width="38" height="4.5" fill="var(--cr-main)" />
        <path d="M27.5 28 C36 25 60 25 68.5 28 C64 32 32 32 27.5 28 Z" fill="var(--cr-deep)" />
        <path d="M48 13.5 L52 15.5 V19 C52 21 48 23 48 23 C48 23 44 21 44 19 V15.5 Z" fill="var(--cr-gold)" />
        {shine('M36 17 C39.5 14 42.5 13 45 12.8')}
      </>
    ),
    tool: (
      <g transform="translate(61 61)">
        <rect x="2" y="5" width="19" height="23" rx="3" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.4" />
        <rect x="7" y="2.5" width="9" height="4.5" rx="1.6" fill="var(--cr-gold)" />
        <path d="M6 12 H17 M6 16.5 H12.5" stroke="var(--cr-soft)" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="15.5" cy="21" r="4.2" fill="var(--cr-gold)" />
        <path d="M13.5 21 L15 22.4 L17.6 19.6" fill="none" stroke="var(--cr-deep)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        {hand(4.5, 19.5)}
      </g>
    ),
  },

  dispatcher: {
    role: 'dispatcher',
    title: 'Dispatcher',
    share: 'soft',
    motion: 'tilt',
    garment: (
      <>
        <path d="M30 62 L66 96" stroke="var(--cr-deep)" strokeWidth="4.2" strokeLinecap="round" />
        <rect x="44" y="75" width="8" height="6" rx="1.5" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        {/* High-visibility gold courier yoke */}
        <path d="M27.5 58 C32 47 64 47 68.5 58 C65 65 55 62.5 48 62.5 C41 62.5 31 65 27.5 58 Z" fill="var(--cr-gold)" />
        <path d="M40 50.5 L48 58 L56 50.5" fill="none" stroke="var(--cr-paper)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M48 58 V62.5" stroke="var(--cr-gold-deep)" strokeWidth="1.4" opacity="0.6" />
      </>
    ),
    hat: (
      <>
        {/* Rounded courier cap with swept visor & wing pin */}
        <path d="M30.5 29 C30.5 16 38.5 11.5 48 11.5 C57.5 11.5 65.5 16 65.5 29 Z" fill="var(--cr-hat-b)" />
        <path d="M29.5 28 C37 24.5 61 24.5 69.5 28.5 C64 32 36 33 29.5 28 Z" fill="var(--cr-main)" />
        <path d="M42.5 20.5 L48 18 L53.5 20.5 L48 22 Z" fill="var(--cr-gold)" />
        {shine('M35 20 C38.5 15.5 43 14 47 14')}
      </>
    ),
    tool: (
      <g transform="translate(60 63)">
        <g transform="rotate(-6 12 14)">
          <rect x="1" y="5" width="23" height="17" rx="3" fill="var(--cr-paper)" stroke="var(--cr-deep)" strokeWidth="1.3" />
          <path d="M5 17 C8 11 13 15 17.5 9.5" fill="none" stroke="var(--cr-main)" strokeWidth="1.7" strokeDasharray="2 2.4" strokeLinecap="round" />
          <circle cx="5" cy="17" r="2.2" fill="var(--cr-main)" />
          <circle cx="18" cy="9" r="2.5" fill="var(--cr-gold)" />
        </g>
        {hand(4.5, 19.5)}
      </g>
    ),
  },

  cashier: {
    role: 'cashier',
    title: 'Cashier',
    share: 'gold',
    motion: 'bob',
    garment: (
      <>
        <path d="M31 64 C37 62 59 62 65 64 L67 98.5 C61 100.8 54.5 101.5 48 101.5 C41.5 101.5 35 100.8 29 98.5 Z" fill="var(--cr-deep)" />
        <rect x="38.5" y="75" width="19" height="12" rx="3" fill="var(--cr-main)" />
        <circle cx="48" cy="81" r="2.6" fill="var(--cr-gold)" />
      </>
    ),
    collar: (
      <>
        <path d="M32 53 L48 64 L64 53 C60 48.5 36 48.5 32 53 Z" fill="var(--cr-paper)" />
        <path d="M43 56.5 L48 59.5 L53 56.5 L53 62.5 L48 59.5 L43 62.5 Z" fill="var(--cr-deep)" />
        <circle cx="48" cy="59.5" r="1.9" fill="var(--cr-gold)" />
      </>
    ),
    hat: (
      <>
        {/* Neat pillbox counter cap with coin badge */}
        <path d="M32 28 V19.5 C32 16 39 14 48 14 C57 14 64 16 64 19.5 V28 Z" fill="var(--cr-hat-b)" />
        <path d="M31 27 C37 24.5 59 24.5 65 27 V29.5 C59 27 37 27 31 29.5 Z" fill="var(--cr-paper)" />
        <circle cx="48" cy="21" r="3.4" fill="var(--cr-gold)" />
        <path d="M48 19.2 V22.8" stroke="var(--cr-gold-deep)" strokeWidth="1.4" strokeLinecap="round" />
        {shine('M35 19.5 C38 17 42 16 45 16')}
      </>
    ),
    tool: (
      <g transform="translate(61 63)">
        <rect x="3" y="21" width="19" height="4.5" rx="2.2" fill="var(--cr-deep)" />
        <rect x="4.5" y="15" width="12" height="6" rx="3" fill="var(--cr-gold)" stroke="var(--cr-gold-deep)" strokeWidth="1" />
        <rect x="6" y="10" width="12" height="5.5" rx="2.7" fill="var(--cr-gold-soft)" stroke="var(--cr-gold-deep)" strokeWidth="1" />
        <circle cx="17.5" cy="10.5" r="4.8" fill="var(--cr-gold)" stroke="var(--cr-gold-deep)" strokeWidth="1.2" />
        <path d="M17.5 8.2 V12.8" stroke="var(--cr-paper)" strokeWidth="1.5" strokeLinecap="round" />
        {hand(5.5, 22)}
      </g>
    ),
  },

  deputy: {
    role: 'deputy',
    title: "Owner's right hand",
    share: 'deep',
    motion: 'tilt',
    garment: (
      <>
        <path d="M33 58 L61 100 H51 L28 65 Z" fill="var(--cr-gold)" opacity="0.92" />
        <circle cx="52" cy="70" r="2.2" fill="var(--cr-gold)" />
        <circle cx="55" cy="80" r="2.2" fill="var(--cr-gold)" />
        <circle cx="44" cy="70" r="2.2" fill="var(--cr-paper)" />
        <circle cx="47" cy="80" r="2.2" fill="var(--cr-paper)" />
      </>
    ),
    collar: (
      <>
        <path d="M29 55 C34 46.5 62 46.5 67 55 C64 62 56 64 48 64 C40 64 32 62 29 55 Z" fill="var(--cr-paper)" />
        <path d="M32 54 C39 60.5 57 60.5 64 54" fill="none" stroke="var(--cr-gold)" strokeWidth="3" strokeLinecap="round" />
        <path d="M48 52 L50.5 56 L54 57 L50.5 58 L48 62 L45.5 58 L42 57 L45.5 56 Z" fill="var(--cr-gold)" />
      </>
    ),
    hat: (
      <>
        {/* Sculpted dome cap with subtle stepped brass circlet band */}
        <path d="M30.5 29 C31 15 39 10.5 48 10.5 C57 10.5 65 15 65.5 29 Z" fill="var(--cr-hat-b)" />
        <path d="M29.5 29 L31 22 L38 25 L48 19.5 L58 25 L65 22 L66.5 29 Z" fill="var(--cr-gold)" />
        <circle cx="48" cy="19.5" r="2" fill="var(--cr-paper)" />
        {shine('M36 19 C39.5 15 43.5 13.2 47.5 13.2')}
      </>
    ),
    tool: (
      <g transform="translate(61 59)">
        {/* Ornamental brass key echoing bos-scene key */}
        <g transform="rotate(18 11 16)">
          <circle cx="11" cy="7" r="5.5" fill="none" stroke="var(--cr-gold)" strokeWidth="3.2" />
          <path d="M11 12.5 V29 M11 22.5 H16 M11 27 H17.5" stroke="var(--cr-gold)" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="11" cy="14" r="2.2" fill="var(--cr-gold-deep)" />
        </g>
        {hand(9, 19.5)}
      </g>
    ),
  },
}
