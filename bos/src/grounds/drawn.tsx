// origin: siso build
// Ten architectural, tactile SVG grounds coloured strictly from the look's tokens.
import { useId, type ReactElement } from 'react'
import type { DrawnGroundName } from './types.ts'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10

interface TerrazzoChip {
  pts: string
  tone: 'main' | 'soft' | 'deep' | 'gold' | 'ink'
}

const TERRAZZO_CHIPS: readonly TerrazzoChip[] = (() => {
  const rng = mulberry32(2801)
  const tones: TerrazzoChip['tone'][] = ['soft', 'main', 'deep', 'ink', 'gold']
  const list: TerrazzoChip[] = []
  // Placed inside a 240x240 seamless tile; wraps only near edges via offset check.
  for (let i = 0; i < 62; i++) {
    const cx = rng() * 240
    const cy = rng() * 240
    const rad = i < 12 ? 9 + rng() * 8 : i < 34 ? 4.5 + rng() * 4.8 : 1.8 + rng() * 2.4
    const sides = i < 34 ? 4 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 2)
    const rot = rng() * Math.PI * 2
    const pts: string[] = []
    for (let s = 0; s < sides; s++) {
      const a = rot + (s * Math.PI * 2) / sides + (rng() - 0.5) * 0.5
      const rr = rad * (0.58 + rng() * 0.52)
      pts.push(`${r1(cx + Math.cos(a) * rr)},${r1(cy + Math.sin(a) * rr)}`)
    }
    const pick = rng()
    const tone: TerrazzoChip['tone'] =
      pick < 0.14 ? 'gold' : pick < 0.34 ? 'main' : pick < 0.58 ? 'soft' : pick < 0.8 ? 'deep' : tones[i % 4]!
    list.push({ pts: pts.join(' '), tone })
  }
  return list
})()

interface CityBuilding {
  x: number
  w: number
  h: number
  roof: 'flat' | 'step' | 'gable' | 'spire'
  windows: readonly [number, number, boolean][]
}

const CITY_LAYERS = (() => {
  const rng = mulberry32(5113)
  const build = (count: number, minW: number, maxW: number, minH: number, maxH: number, withWin: boolean): CityBuilding[] => {
    const arr: CityBuilding[] = []
    let x = -20
    for (let i = 0; i < count && x < 840; i++) {
      const w = Math.round(minW + rng() * (maxW - minW))
      const h = Math.round(minH + rng() * (maxH - minH))
      const rf = rng()
      const roof: CityBuilding['roof'] = rf > 0.82 ? 'spire' : rf > 0.62 ? 'step' : rf > 0.45 ? 'gable' : 'flat'
      const windows: [number, number, boolean][] = []
      if (withWin && w >= 42 && h >= 88) {
        const cols = Math.max(2, Math.floor((w - 16) / 14))
        const rows = Math.min(4, Math.floor((h - 32) / 22))
        for (let rr = 0; rr < rows; rr++) {
          for (let cc = 0; cc < cols; cc++) {
            if (rng() > 0.46) {
              windows.push([x + 10 + cc * 13, 480 - h + 18 + rr * 18, rng() > 0.68])
            }
          }
        }
      }
      arr.push({ x, w, h, roof, windows })
      x += w + Math.round(rng() * 14) - 4
    }
    return arr
  }
  return {
    far: build(18, 34, 66, 95, 225, false),
    mid: build(14, 44, 82, 70, 175, true),
    near: build(10, 56, 108, 40, 108, true),
  }
})()

function buildingPath(b: CityBuilding): string {
  const top = 480 - b.h
  const x2 = b.x + b.w
  if (b.roof === 'step') {
    const s1 = r1(b.w * 0.22)
    const s2 = r1(b.w * 0.56)
    return `M${b.x} 480V${top}h${s1}v-16h${s2}v16h${r1(b.w - s1 - s2)}V480Z`
  }
  if (b.roof === 'gable') {
    return `M${b.x} 480V${top + 14}L${r1(b.x + b.w * 0.5)} ${top - 6}L${x2} ${top + 14}V480Z`
  }
  if (b.roof === 'spire') {
    const x1 = r1(b.x + b.w * 0.28)
    const x2s = r1(b.x + b.w * 0.42)
    const cx = r1(b.x + b.w * 0.5)
    const x3 = r1(b.x + b.w * 0.58)
    const x4 = r1(b.x + b.w * 0.72)
    return `M${b.x} 480V${top}H${x1}V${top - 16}H${x2s}L${cx} ${top - 52}L${x3} ${top - 16}H${x4}V${top}H${x2}V480Z`
  }
  return `M${b.x} 480V${top}h${b.w}V480Z`
}

function LayeredHills(): ReactElement {
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx="632" cy="112" r="46" className="gr-f-gold-soft" />
      <circle cx="632" cy="112" r="76" className="gr-s-gold-faint" fill="none" strokeWidth="1" />
      <path d="M-20 226 C110 162 240 168 370 218 C510 272 640 176 820 198 V480 H-20 Z" className="gr-f-tint-1" />
      <path d="M-20 226 C110 162 240 168 370 218 C510 272 640 176 820 198" className="gr-s-rim" fill="none" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <path d="M-20 282 C130 228 280 284 440 242 C580 205 690 246 820 232 V480 H-20 Z" className="gr-f-tint-2" />
      <path d="M-20 282 C130 228 280 284 440 242 C580 205 690 246 820 232" className="gr-s-rim" fill="none" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <path d="M-20 338 C160 284 310 356 490 318 C640 286 730 314 820 294 V480 H-20 Z" className="gr-f-tint-3" />
      <path d="M-20 338 C160 284 310 356 490 318 C640 286 730 314 820 294" className="gr-s-rim" fill="none" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      <path d="M-20 396 C140 352 290 410 470 382 C620 358 720 374 820 356 V480 H-20 Z" className="gr-f-tint-4" />
      <path d="M-20 442 C180 416 360 446 560 426 C680 414 750 424 820 418 V480 H-20 Z" className="gr-f-tint-5" />
    </svg>
  )
}

function TopoMap(): ReactElement {
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" className="gr-s-line" strokeWidth="1">
        <path vectorEffect="non-scaling-stroke" d="M-40 388 C70 356 146 286 248 294 C354 302 418 202 522 186 C638 168 724 224 840 194" />
        <path vectorEffect="non-scaling-stroke" d="M-40 422 C88 388 162 322 268 328 C374 334 434 236 538 220 C650 202 742 256 840 232" />
        <path vectorEffect="non-scaling-stroke" d="M-40 456 C104 422 184 360 288 364 C394 368 456 274 556 258 C668 240 760 292 840 270" />
        <path vectorEffect="non-scaling-stroke" d="M-40 118 C64 156 164 114 252 132 C348 152 412 42 526 38 C648 34 742 84 840 52" />
        <path vectorEffect="non-scaling-stroke" d="M-40 82 C72 118 168 78 260 94 C352 110 420 12 528 6 C650 0 746 46 840 16" />
        <path vectorEffect="non-scaling-stroke" d="M74 268 C102 182 222 152 296 196 C370 240 352 346 262 372 C172 398 46 354 74 268 Z" />
        <path vectorEffect="non-scaling-stroke" d="M112 268 C134 202 226 178 282 212 C338 246 324 324 254 344 C184 364 90 334 112 268 Z" />
        <path vectorEffect="non-scaling-stroke" d="M150 268 C164 222 226 206 266 230 C306 254 294 304 246 318 C198 332 136 314 150 268 Z" />
        <path vectorEffect="non-scaling-stroke" d="M188 268 C196 244 228 236 250 248 C272 260 266 284 240 292 C214 300 180 292 188 268 Z" />
        <path vectorEffect="non-scaling-stroke" d="M476 308 C520 220 644 192 718 242 C792 292 778 408 688 436 C598 464 432 396 476 308 Z" />
        <path vectorEffect="non-scaling-stroke" d="M518 312 C552 246 644 224 700 262 C756 300 744 386 676 408 C608 430 484 378 518 312 Z" />
        <path vectorEffect="non-scaling-stroke" d="M562 316 C586 270 648 256 686 282 C724 308 714 364 668 380 C622 396 538 362 562 316 Z" />
        <path vectorEffect="non-scaling-stroke" d="M604 322 C618 298 650 290 670 304 C690 318 684 344 660 352 C636 360 590 346 604 322 Z" />
      </g>
      <g fill="none" className="gr-s-action-soft" strokeWidth="1.5">
        <path vectorEffect="non-scaling-stroke" d="M-40 350 C62 318 136 248 234 256 C338 264 404 166 508 150 C628 132 714 190 840 160" />
        <path vectorEffect="non-scaling-stroke" d="M132 268 C150 212 226 192 274 221 C322 250 310 314 250 331 C190 348 114 324 132 268 Z" />
        <path vectorEffect="non-scaling-stroke" d="M540 314 C570 258 646 240 693 272 C740 304 730 375 672 394 C614 413 510 370 540 314 Z" />
      </g>
      <path vectorEffect="non-scaling-stroke" d="M36 446 C158 382 226 286 240 268 C298 206 382 238 446 276 C524 322 612 326 648 328 C708 332 752 292 786 238" fill="none" className="gr-s-gold" strokeWidth="1.2" strokeDasharray="4 6" strokeLinecap="round" />
      <g className="gr-f-action-mark">
        <circle cx="228" cy="268" r="2.8" />
        <circle cx="644" cy="326" r="2.8" />
      </g>
      <g className="gr-s-muted" fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke">
        <path d="M140 60h12M146 54v12M416 112h12M422 106v12M684 82h12M690 76v12M368 416h12M374 410v12" />
      </g>
      <path d="M32 456h72M32 451v10M56 453v6M80 453v6M104 451v10" fill="none" className="gr-s-muted" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Terrazzo(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="gr-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`tz-${id}`} width="240" height="240" patternUnits="userSpaceOnUse">
          <rect width="240" height="240" fill="transparent" />
          {TERRAZZO_CHIPS.map((chip, i) => (
            <polygon key={i} points={chip.pts} className={`gr-tz-${chip.tone}`} />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#tz-${id})`} />
    </svg>
  )
}

function WovenCloth(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="gr-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`wc-${id}`} width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="transparent" />
          <path d="M0 3h24M0 9h24M0 15h24M0 21h24" className="gr-wc-warp" strokeWidth="2.4" />
          <path d="M3 0v24M9 0v24M15 0v24M21 0v24" className="gr-wc-weft" strokeWidth="2.4" />
          {/* Twill over-under highlights falling from top left */}
          <rect x="1.8" y="1.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-hi" />
          <rect x="7.8" y="7.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-hi" />
          <rect x="13.8" y="13.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-hi" />
          <rect x="19.8" y="19.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-hi" />
          <rect x="13.8" y="1.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-sh" />
          <rect x="19.8" y="7.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-sh" />
          <rect x="1.8" y="13.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-sh" />
          <rect x="7.8" y="19.8" width="2.4" height="2.4" rx="0.6" className="gr-wc-sh" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#wc-${id})`} />
    </svg>
  )
}

function PaperWaves(): ReactElement {
  const waves = [
    { d: 'M-20 120 C160 66 340 162 520 108 C650 68 740 106 820 92', cls: 'gr-f-tint-1' },
    { d: 'M-20 206 C150 258 320 154 500 208 C650 254 740 184 820 204', cls: 'gr-f-tint-2' },
    { d: 'M-20 294 C180 232 340 340 530 284 C670 242 745 292 820 278', cls: 'gr-f-tint-3', gold: true },
    { d: 'M-20 374 C160 420 340 324 540 378 C675 414 750 364 820 376', cls: 'gr-f-tint-4' },
    { d: 'M-20 438 C190 402 380 456 590 428 C710 412 770 434 820 426', cls: 'gr-f-tint-5' },
  ]
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {waves.map((w, i) => (
        <g key={i}>
          {/* Crisp die-cut paper edge thickness shadow (top-left light casts downward offset) */}
          <path d={`${w.d} V480 H-20 Z`} transform="translate(0 -4)" className="gr-pw-shadow" />
          <path d={`${w.d} V480 H-20 Z`} className={w.cls} />
          <path d={w.d} fill="none" className={w.gold ? 'gr-s-gold' : 'gr-s-rim'} strokeWidth={w.gold ? 1.8 : 1.3} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
  )
}

function DuskCity(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`dc-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="gr-dc-sky-top" />
          <stop offset="68%" className="gr-dc-sky-mid" />
          <stop offset="100%" className="gr-dc-sky-low" />
        </linearGradient>
        <mask id={`mn-${id}`}>
          <rect width="800" height="480" fill="white" />
          <circle cx="570" cy="96" r="21" fill="black" />
        </mask>
      </defs>
      <rect width="800" height="480" fill={`url(#dc-${id})`} />
      {/* Crescent moon */}
      <circle cx="558" cy="102" r="22" className="gr-dc-moon" mask={`url(#mn-${id})`} />
      {/* Subtle dusk stars */}
      <g className="gr-dc-star">
        <circle cx="118" cy="76" r="1.4" />
        <circle cx="246" cy="54" r="1.1" />
        <circle cx="388" cy="88" r="1.6" />
        <circle cx="512" cy="62" r="1.2" />
        <circle cx="584" cy="134" r="1.1" />
        <circle cx="744" cy="72" r="1.3" />
      </g>
      {/* Distant haze skyline */}
      <g className="gr-dc-far">
        {CITY_LAYERS.far.map((b, i) => (
          <path key={i} d={buildingPath(b)} />
        ))}
      </g>
      {/* Mid skyline with warm lit slit windows */}
      <g className="gr-dc-mid">
        {CITY_LAYERS.mid.map((b, i) => (
          <path key={i} d={buildingPath(b)} />
        ))}
      </g>
      <g>
        {CITY_LAYERS.mid.flatMap((b, bi) =>
          b.windows.map(([wx, wy, warm], wi) => (
            <rect key={`${bi}-${wi}`} x={wx} y={wy} width="5" height="9" rx="1" className={warm ? 'gr-dc-win-gold' : 'gr-dc-win'} />
          )),
        )}
      </g>
      {/* Low arched bridge viaduct */}
      <path
        d="M-10 426 H810 V480 H-10 Z M50 480 V448 a38 30 0 0 1 76 0 V480 Z M170 480 V448 a38 30 0 0 1 76 0 V480 Z M290 480 V448 a38 30 0 0 1 76 0 V480 Z M410 480 V448 a38 30 0 0 1 76 0 V480 Z M530 480 V448 a38 30 0 0 1 76 0 V480 Z M650 480 V448 a38 30 0 0 1 76 0 V480 Z"
        fillRule="evenodd"
        className="gr-dc-bridge"
      />
      {/* Near foreground blocks */}
      <g className="gr-dc-near">
        {CITY_LAYERS.near.map((b, i) => (
          <path key={i} d={buildingPath(b)} />
        ))}
      </g>
    </svg>
  )
}

function PlusFade(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="gr-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`pf-${id}`} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M16 11v10M11 16h10" className="gr-pf-cross" strokeWidth="1.2" strokeLinecap="round" />
        </pattern>
        <pattern id={`pfa-${id}`} width="128" height="128" patternUnits="userSpaceOnUse">
          <path d="M16 9v14M9 16h14" className="gr-pf-major" strokeWidth="1.6" strokeLinecap="round" />
        </pattern>
        <radialGradient id={`pfg-${id}`} cx="50%" cy="46%" r="58%" fx="44%" fy="38%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="56%" stopColor="white" stopOpacity="0.58" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`pfm-${id}`}>
          <rect width="100%" height="100%" fill={`url(#pfg-${id})`} />
        </mask>
      </defs>
      <g mask={`url(#pfm-${id})`}>
        <rect width="100%" height="100%" fill={`url(#pf-${id})`} />
        <rect width="100%" height="100%" fill={`url(#pfa-${id})`} />
      </g>
    </svg>
  )
}

function SoftLeaves(): ReactElement {
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {/* Top-left botanical frond */}
      <g transform="translate(-38 -36) scale(1.22) rotate(24 120 120)">
        <path d="M0 190 C-6 82 54 10 144 -14 C164 80 122 170 0 190 Z" className="gr-f-tint-2" />
        <path d="M0 190 C-6 82 54 10 144 -14 C72 64 42 126 0 190 Z" className="gr-f-tint-1" />
        <path d="M2 188 C44 122 86 58 142 -12" fill="none" className="gr-s-vein" strokeWidth="1.4" />
        <path d="M40 132 C22 108 18 86 20 68M68 92 C48 70 46 48 52 34M96 54 C118 56 132 68 136 84M60 104 C88 106 108 118 118 134" fill="none" className="gr-s-vein" strokeWidth="1" />
      </g>
      <g transform="translate(88 -48) scale(1.18) rotate(56 80 80)">
        <path d="M0 120 C-10 52 24 8 82 -8 C102 48 74 102 0 120 Z" className="gr-f-tint-3" opacity="0.65" />
        <path d="M2 118 C28 74 54 34 80 -6" fill="none" className="gr-s-vein" strokeWidth="1.1" />
      </g>
      {/* Bottom-right botanical pair */}
      <g transform="translate(566 196) scale(1.26) rotate(-18 120 120)">
        <path d="M196 260 C210 112 136 18 28 -12 C-6 108 48 214 196 260 Z" className="gr-f-tint-3" />
        <path d="M196 260 C210 112 136 18 28 -12 C110 82 146 164 196 260 Z" className="gr-f-tint-2" />
        <path d="M194 256 C140 168 88 86 30 -10" fill="none" className="gr-s-vein" strokeWidth="1.5" />
        <path d="M148 186 C168 156 174 128 170 106M110 126 C134 100 140 74 136 52M126 154 C94 154 68 168 54 186M84 88 C58 88 38 100 28 118" fill="none" className="gr-s-vein" strokeWidth="1" />
      </g>
      <g transform="translate(464 338) scale(1.18) rotate(-52 80 80)">
        <path d="M140 160 C152 72 104 12 30 -10 C6 66 44 132 140 160 Z" className="gr-f-tint-2" />
        <path d="M138 156 C100 100 66 46 32 -8" fill="none" className="gr-s-vein" strokeWidth="1.1" />
      </g>
      {/* Delicate gold berry stem accents */}
      <circle cx="152" cy="96" r="4" className="gr-f-gold-soft" />
      <circle cx="174" cy="112" r="2.8" className="gr-f-gold-soft" />
      <circle cx="628" cy="368" r="4.5" className="gr-f-gold-soft" />
    </svg>
  )
}

function StreetMap(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id={`pk-${id}`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" className="gr-s-park" strokeWidth="1.6" />
        </pattern>
      </defs>
      {/* Quiet city blocks */}
      <g className="gr-f-block">
        <rect x="44" y="34" width="96" height="62" rx="4" transform="rotate(-8 92 65)" />
        <rect x="162" y="22" width="118" height="72" rx="4" transform="rotate(-8 221 58)" />
        <rect x="304" y="14" width="98" height="66" rx="4" transform="rotate(-8 353 47)" />
        <rect x="64" y="124" width="112" height="76" rx="4" transform="rotate(-8 120 162)" />
        <rect x="198" y="114" width="84" height="68" rx="4" transform="rotate(-8 240 148)" />
        <rect x="92" y="226" width="128" height="82" rx="4" transform="rotate(-8 156 267)" />
        <rect x="248" y="294" width="106" height="74" rx="4" transform="rotate(-8 301 331)" />
        <rect x="498" y="64" width="118" height="78" rx="4" transform="rotate(-8 557 103)" />
        <rect x="636" y="42" width="110" height="84" rx="4" transform="rotate(-8 691 84)" />
        <rect x="526" y="172" width="104" height="82" rx="4" transform="rotate(-8 578 213)" />
        <rect x="648" y="158" width="112" height="74" rx="4" transform="rotate(-8 704 195)" />
        <rect x="466" y="342" width="122" height="86" rx="4" transform="rotate(-8 527 385)" />
        <rect x="614" y="318" width="132" height="92" rx="4" transform="rotate(-8 680 364)" />
      </g>
      {/* Hatched park polygon */}
      <path d="M298 112 L392 98 L406 186 L318 202 Z" className="gr-f-park-bg" />
      <path d="M298 112 L392 98 L406 186 L318 202 Z" fill={`url(#pk-${id})`} />
      {/* Secondary street grid */}
      <g fill="none" className="gr-s-line" strokeWidth="1.2" vectorEffect="non-scaling-stroke">
        <path d="M-20 120 L820 0M-20 222 L820 102M-20 330 L820 210M-20 434 L820 314" />
        <path d="M132 -20 L212 500M278 -20 L358 500M484 -20 L564 500M620 -20 L700 500" />
      </g>
      {/* River channel curving smoothly across the city */}
      <path d="M462 -20 C424 102 478 192 414 294 C362 376 322 414 276 500" fill="none" className="gr-s-river" strokeWidth="42" strokeLinecap="round" />
      <path d="M462 -20 C424 102 478 192 414 294 C362 376 322 414 276 500" fill="none" className="gr-s-river-bank" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      {/* Bold main avenue & bridge */}
      <path d="M-20 282 C178 258 310 232 456 208 C590 186 704 152 820 126" fill="none" className="gr-s-avenue" strokeWidth="5.5" strokeLinecap="round" />
      {/* Two roundabouts + key pin */}
      <circle cx="172" cy="256" r="10" className="gr-f-surface gr-s-avenue" strokeWidth="2.8" />
      <circle cx="628" cy="176" r="9" className="gr-f-surface gr-s-avenue" strokeWidth="2.8" />
      <circle cx="356" cy="150" r="5" className="gr-f-gold-soft" />
      <circle cx="356" cy="150" r="11" fill="none" className="gr-s-gold" strokeWidth="1.2" />
    </svg>
  )
}

function Arcs(): ReactElement {
  return (
    <svg className="gr-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {/* Filled flat Bauhaus corner quadrants */}
      <path d="M0 0 H290 A290 290 0 0 1 0 290 Z" className="gr-f-tint-1" />
      <path d="M800 480 H460 A340 340 0 0 1 800 140 Z" className="gr-f-tint-2" />
      <path d="M800 480 H600 A200 200 0 0 1 800 280 Z" className="gr-f-tint-3" />
      <path d="M0 480 H188 A188 188 0 0 0 0 292 Z" className="gr-f-tint-1" />
      {/* Crisp drafted compass circles */}
      <g fill="none" className="gr-s-line" strokeWidth="1.2" vectorEffect="non-scaling-stroke">
        <circle cx="0" cy="0" r="290" />
        <circle cx="0" cy="0" r="380" />
        <circle cx="800" cy="480" r="340" />
        <circle cx="800" cy="480" r="200" />
        <circle cx="480" cy="0" r="220" strokeDasharray="4 6" />
        <circle cx="290" cy="480" r="168" />
      </g>
      <path d="M480 0 A220 220 0 0 0 700 220" fill="none" className="gr-s-action-soft" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
      <path d="M188 480 A188 188 0 0 0 0 292" fill="none" className="gr-s-gold" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {/* Compass pin registration marks */}
      <circle cx="290" cy="0" r="3" className="gr-f-action-mark" />
      <circle cx="460" cy="480" r="3" className="gr-f-action-mark" />
      <circle cx="600" cy="480" r="3.5" className="gr-f-gold-soft" />
      <circle cx="480" cy="220" r="3" className="gr-f-action-mark" />
    </svg>
  )
}

export function DrawnGroundArt({ name }: { name: DrawnGroundName }): ReactElement {
  switch (name) {
    case 'layered-hills': return <LayeredHills />
    case 'topo-map': return <TopoMap />
    case 'terrazzo': return <Terrazzo />
    case 'woven-cloth': return <WovenCloth />
    case 'paper-waves': return <PaperWaves />
    case 'dusk-city': return <DuskCity />
    case 'plus-fade': return <PlusFade />
    case 'soft-leaves': return <SoftLeaves />
    case 'street-map': return <StreetMap />
    case 'arcs': return <Arcs />
  }
}
