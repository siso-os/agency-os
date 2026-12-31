// origin: siso build. Eighteen architectural drawn grounds coloured strictly from the look's --sys-* roles and --look-deep.
// Shapes take cues from hyperblur:mesh-gradient, hyperblur:light-rays, hyperblur:ripple-grid, kokonutui:background-paths (all MIT).
import { useId, useRef, type ReactElement } from 'react'
import { useMovingCanvas, type Painter } from './moving-canvas.ts'
import type { DrawnGroundName } from './types.ts'

/** Lightweight deterministic PRNG so every ground stays crisp and identical across renders. */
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

const PRE_SEEDED = (() => {
  // Precompute static geometry once at module load (zero per-render churn).
  const rngT = mulberry32(4207)
  const chips: { x: number; y: number; r: number; rot: number; c: 0 | 1 | 2 | 3; pts: string }[] = []
  for (let i = 0; i < 64; i++) {
    const x = rngT() * 800
    const y = rngT() * 480
    const r = 6 + rngT() * 16
    const sides = 4 + Math.floor(rngT() * 3)
    const rot = rngT() * Math.PI * 2
    const pts: string[] = []
    for (let s = 0; s < sides; s++) {
      const a = rot + (s * Math.PI * 2) / sides + (rngT() - 0.5) * 0.45
      const rad = r * (0.62 + rngT() * 0.48)
      pts.push(`${Math.round(Math.cos(a) * rad * 10) / 10},${Math.round(Math.sin(a) * rad * 10) / 10}`)
    }
    chips.push({ x: Math.round(x), y: Math.round(y), r, rot: 0, c: (i % 4) as 0 | 1 | 2 | 3, pts: pts.join(' ') })
  }

  const rngS = mulberry32(9187)
  const starPoints: { x: number; y: number; r: number; big?: boolean }[] = []
  for (let i = 0; i < 68; i++) {
    starPoints.push({
      x: Math.round(rngS() * 800),
      y: Math.round(rngS() * 480),
      r: i < 14 ? 2.1 + rngS() * 1.4 : 0.9 + rngS() * 1.2,
      big: i < 14,
    })
  }
  const constellations: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [1, 4], [4, 5],
    [6, 7], [7, 8], [8, 9], [7, 10],
    [11, 12], [12, 13], [13, 6],
  ]

  const rngD = mulberry32(3109)
  const buildingsFar: { x: number; w: number; h: number; crown?: 'slope' | 'step' }[] = []
  let bx = -10
  while (bx < 820) {
    const w = 36 + Math.round(rngD() * 54)
    const h = 110 + Math.round(rngD() * 150)
    buildingsFar.push({ x: bx, w, h, crown: rngD() > 0.72 ? 'step' : undefined })
    bx += w + Math.round(rngD() * 10) - 4
  }
  const buildingsMid: { x: number; w: number; h: number; windows: boolean }[] = []
  bx = -16
  while (bx < 820) {
    const w = 44 + Math.round(rngD() * 68)
    const h = 80 + Math.round(rngD() * 135)
    buildingsMid.push({ x: bx, w, h, windows: rngD() > 0.25 })
    bx += w + Math.round(rngD() * 14) - 6
  }
  const buildingsNear: { x: number; w: number; h: number }[] = []
  bx = -20
  while (bx < 820) {
    const w = 52 + Math.round(rngD() * 88)
    const h = 44 + Math.round(rngD() * 90)
    buildingsNear.push({ x: bx, w, h })
    bx += w + Math.round(rngD() * 16) - 4
  }

  return { chips, starPoints, constellations, buildingsFar, buildingsMid, buildingsNear }
})()

const dots: Painter = (ctx, { w, h, t, palette }) => {
  const step = w < 260 ? 14 : 22
  const cols = Math.ceil(w / step) + 1
  const rows = Math.ceil(h / step) + 1
  const ox = (w - (cols - 1) * step) / 2
  const oy = (h - (rows - 1) * step) / 2
  const cx = w * 0.62
  const cy = h * 0.44
  const diag = Math.hypot(w, h) * 0.5 || 1
  const phase = t * 0.0012

  // Two batched passes (calm dots + tide crest dots) keeps draw time well under 1 ms.
  ctx.fillStyle = palette.line
  ctx.globalAlpha = 0.52
  ctx.beginPath()
  const crestDots: [number, number, number][] = []
  for (let r = 0; r < rows; r++) {
    const y = oy + r * step
    for (let c = 0; c < cols; c++) {
      const x = ox + c * step
      const d = Math.hypot(x - cx, y - cy) / diag
      const wave = Math.sin(d * 7.2 - phase) * 0.5 + 0.5
      const radius = (w < 260 ? 1.1 : 1.45) + wave * (w < 260 ? 1.15 : 2.15)
      if (wave > 0.62) {
        crestDots.push([x, y, radius])
      } else {
        ctx.moveTo(x + radius, y)
        ctx.arc(x, y, radius, 0, Math.PI * 2)
      }
    }
  }
  ctx.fill()

  if (crestDots.length) {
    ctx.fillStyle = palette.action
    ctx.globalAlpha = 0.34
    ctx.beginPath()
    for (let i = 0; i < crestDots.length; i++) {
      const pt = crestDots[i]!
      ctx.moveTo(pt[0] + pt[2], pt[1])
      ctx.arc(pt[0], pt[1], pt[2], 0, Math.PI * 2)
    }
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

const rng = mulberry32(7731)
const drops = Array.from({ length: 58 }, () => ({
  x: rng(),
  y: rng(),
  len: 18 + rng() * 54,
  speed: 0.04 + rng() * 0.09,
  width: 0.7 + rng() * 1.1,
  accent: rng() > 0.76,
}))
const beads = Array.from({ length: 28 }, () => ({
  x: rng(),
  y: rng(),
  r: 1.6 + rng() * 3.8,
  drift: 0.002 + rng() * 0.004,
}))
const rain: Painter = (ctx, { w, h, t, palette }) => {
  const sec = t * 0.001
  const scale = w < 260 ? 0.55 : 1

  // Quiet streak pass
  ctx.strokeStyle = palette.line
  ctx.lineCap = 'round'
  ctx.globalAlpha = 0.42
  ctx.beginPath()
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i]!
    if (d.accent) continue
    const x = d.x * w
    const y = ((d.y + sec * d.speed) % 1.2 - 0.1) * h
    ctx.moveTo(x, y)
    ctx.lineTo(x - 1.5 * scale, y + d.len * scale)
  }
  ctx.lineWidth = 1
  ctx.stroke()

  // Accent rain streak pass
  ctx.strokeStyle = palette.action
  ctx.globalAlpha = 0.28
  ctx.beginPath()
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i]!
    if (!d.accent) continue
    const x = d.x * w
    const y = ((d.y + sec * d.speed) % 1.2 - 0.1) * h
    ctx.moveTo(x, y)
    ctx.lineTo(x - 2 * scale, y + d.len * 1.15 * scale)
  }
  ctx.lineWidth = 1.4
  ctx.stroke()

  // Soft beads resting on glass
  ctx.fillStyle = palette.muted
  ctx.globalAlpha = 0.16
  ctx.beginPath()
  for (let i = 0; i < beads.length; i++) {
    const b = beads[i]!
    const x = b.x * w
    const y = ((b.y + sec * b.drift) % 1.08 - 0.04) * h
    const r = b.r * scale
    ctx.moveTo(x + r, y)
    ctx.arc(x, y, r, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.globalAlpha = 1
}

function TideDotsCanvas({ moving }: { moving: boolean }): ReactElement {
  const ref = useRef<HTMLCanvasElement | null>(null)

  useMovingCanvas(ref, moving, dots)

  return <canvas ref={ref} className="bos-bd-canvas" aria-hidden="true" />
}

function RainCanvas({ moving }: { moving: boolean }): ReactElement {
  const ref = useRef<HTMLCanvasElement | null>(null)

  useMovingCanvas(ref, moving, rain)

  return <canvas ref={ref} className="bos-bd-canvas" aria-hidden="true" />
}

/** Smooth topographic contour rings. */
function ContourGround(): ReactElement {
  return (
    <svg className="bos-bd-svg bos-bd-drift-slow" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="var(--bd-c-line)" strokeWidth="1.25">
        <path vectorEffect="non-scaling-stroke" d="M-60 360 C80 310 150 220 280 230 C410 240 460 120 600 110 C710 102 760 150 860 130" />
        <path vectorEffect="non-scaling-stroke" d="M-60 395 C100 340 175 258 298 266 C430 274 480 155 612 145 C720 136 775 182 860 168" />
        <path vectorEffect="non-scaling-stroke" d="M-60 430 C115 375 200 296 318 302 C450 308 502 192 624 182 C730 174 785 218 860 206" />
        <path vectorEffect="non-scaling-stroke" d="M-60 110 C90 155 180 95 270 120 C350 142 380 42 510 38 C640 34 700 -10 860 40" />
        <path vectorEffect="non-scaling-stroke" d="M-60 72 C75 118 165 62 252 84 C328 104 358 10 486 4" />
        <path vectorEffect="non-scaling-stroke" stroke="var(--bd-c-accent-soft)" strokeWidth="1.7" d="M120 265 C150 200 250 178 308 212 C366 246 346 324 276 348 C206 372 90 330 120 265 Z" />
        <path vectorEffect="non-scaling-stroke" d="M158 264 C178 218 242 204 282 228 C322 252 310 304 262 320 C214 336 138 310 158 264 Z" />
        <path vectorEffect="non-scaling-stroke" d="M196 266 C206 238 242 230 264 246 C286 262 276 288 250 296 C224 304 186 294 196 266 Z" />
        <path vectorEffect="non-scaling-stroke" stroke="var(--bd-c-accent-soft)" strokeWidth="1.7" d="M510 315 C555 245 655 225 718 268 C781 311 762 402 688 424 C614 446 465 385 510 315 Z" />
        <path vectorEffect="non-scaling-stroke" d="M552 318 C584 268 650 256 692 286 C734 316 720 374 670 390 C620 406 520 368 552 318 Z" />
        <path vectorEffect="non-scaling-stroke" d="M594 324 C612 294 648 288 670 306 C692 324 682 352 656 362 C630 372 576 354 594 324 Z" />
      </g>
      <circle cx="240" cy="268" r="2.5" fill="var(--bd-c-accent)" opacity="0.55" />
      <circle cx="642" cy="332" r="2.5" fill="var(--bd-c-accent)" opacity="0.55" />
      <path d="M520 84h14M527 77v14" stroke="var(--bd-c-muted)" strokeWidth="1" opacity="0.45" vectorEffect="non-scaling-stroke" />
      <path d="M98 164h12M104 158v12" stroke="var(--bd-c-muted)" strokeWidth="1" opacity="0.35" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Two-tone soft editorial mesh (CSS radial fields drifting calmly). */
function MeshGround(): ReactElement {
  return (
    <div className="bos-bd-mesh" aria-hidden="true">
      <span className="bos-bd-mesh-a" />
      <span className="bos-bd-mesh-b" />
      <span className="bos-bd-mesh-c" />
    </div>
  )
}

/** Architectural woven linen cloth pattern. */
function WeaveGround(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bos-bd-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`wv-${id}`} width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="transparent" />
          <path d="M0 4h16M0 12h16" stroke="var(--bd-c-line)" strokeWidth="1.5" opacity="0.55" />
          <path d="M4 0v16M12 0v16" stroke="var(--bd-c-accent-soft)" strokeWidth="1.5" opacity="0.5" />
          <rect x="3.2" y="3.2" width="1.6" height="1.6" fill="var(--bd-c-muted)" opacity="0.22" />
          <rect x="11.2" y="11.2" width="1.6" height="1.6" fill="var(--bd-c-muted)" opacity="0.22" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#wv-${id})`} />
    </svg>
  )
}

/** Warm/cool daylight streaming through angled Venetian blinds. */
function BlindsGround(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`bl-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--bd-c-accent)" stopOpacity="0.22" />
          <stop offset="55%" stopColor="var(--bd-c-accent)" stopOpacity="0.06" />
          <stop offset="100%" stopColor="var(--bd-c-accent)" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`bc-${id}`}>
          <polygon points="80,0 560,0 780,480 260,480" />
        </clipPath>
      </defs>
      <rect x="0" y="0" width="800" height="480" fill="var(--bd-c-sunk)" opacity="0.45" />
      <g clipPath={`url(#bc-${id})`}>
        {Array.from({ length: 14 }, (_, i) => (
          <polygon
            key={i}
            points={`0,${i * 38 - 10} 800,${i * 38 + 42} 800,${i * 38 + 64} 0,${i * 38 + 12}`}
            fill={`url(#bl-${id})`}
            className="bos-bd-blinds-slat"
          />
        ))}
      </g>
      <line x1="290" y1="0" x2="290" y2="480" stroke="var(--bd-c-line)" strokeWidth="1" opacity="0.35" vectorEffect="non-scaling-stroke" />
      <line x1="530" y1="0" x2="530" y2="480" stroke="var(--bd-c-line)" strokeWidth="1" opacity="0.25" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Layered coastal/desert dune ridges. */
function DunesGround(): ReactElement {
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d="M0 190 Q180 120 390 195 T800 165 V480 H0 Z" fill="var(--bd-c-sunk)" opacity="0.72" />
      <path d="M0 190 Q180 120 390 195 T800 165" fill="none" stroke="var(--bd-c-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.7" />
      <path className="bos-bd-drift-x" d="M-40 278 Q170 198 410 270 T840 245 V480 H-40 Z" fill="var(--bd-c-accent-soft)" opacity="0.62" />
      <path d="M0 364 Q240 295 490 358 T800 328 V480 H0 Z" fill="var(--bd-c-accent)" opacity="0.18" />
      <path d="M0 364 Q240 295 490 358 T800 328" fill="none" stroke="var(--bd-c-accent-soft)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" opacity="0.8" />
      <path d="M0 432 Q190 392 430 426 T800 408 V480 H0 Z" fill="var(--bd-c-deep)" opacity="0.1" />
    </svg>
  )
}

/** Isometric terraced architectural cubes. */
function BlocksGround(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bos-bd-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`bk-${id}`} width="64" height="74" patternUnits="userSpaceOnUse">
          <g stroke="var(--bd-c-line)" strokeWidth="0.9" strokeLinejoin="round">
            <polygon points="32,6 60,22 32,38 4,22" fill="var(--bd-c-surface)" opacity="0.82" />
            <polygon points="4,22 32,38 32,70 4,54" fill="var(--bd-c-accent-soft)" opacity="0.58" />
            <polygon points="60,22 32,38 32,70 60,54" fill="var(--bd-c-sunk)" opacity="0.85" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#bk-${id})`} opacity="0.85" />
    </svg>
  )
}

/** Crisp origami / folded paper pleats. */
function FoldsGround(): ReactElement {
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <polygon points="0,0 210,0 135,480 0,480" fill="var(--bd-c-sunk)" opacity="0.65" />
      <polygon points="210,0 385,0 440,480 135,480" fill="var(--bd-c-surface)" opacity="0.5" />
      <polygon points="385,0 595,0 440,480" fill="var(--bd-c-accent-soft)" opacity="0.48" />
      <polygon points="595,0 800,0 800,320 440,480" fill="var(--bd-c-sunk)" opacity="0.55" />
      <polygon points="800,320 800,480 440,480" fill="var(--bd-c-accent)" opacity="0.14" />
      <g fill="none" stroke="var(--bd-c-line)" strokeWidth="1" opacity="0.78">
        <line x1="210" y1="0" x2="135" y2="480" vectorEffect="non-scaling-stroke" />
        <line x1="385" y1="0" x2="440" y2="480" vectorEffect="non-scaling-stroke" />
        <line x1="595" y1="0" x2="440" y2="480" vectorEffect="non-scaling-stroke" />
        <line x1="800" y1="320" x2="440" y2="480" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  )
}

/** Quiet celestial star-chart with constellation links and compass arcs. */
function StarsGround(): ReactElement {
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="var(--bd-c-line)" strokeWidth="0.9" opacity="0.48">
        <circle cx="400" cy="240" r="180" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        <circle cx="400" cy="240" r="290" opacity="0.55" vectorEffect="non-scaling-stroke" />
        <line x1="0" y1="240" x2="800" y2="240" opacity="0.28" vectorEffect="non-scaling-stroke" />
        <line x1="400" y1="0" x2="400" y2="480" opacity="0.28" vectorEffect="non-scaling-stroke" />
      </g>
      <g fill="none" stroke="var(--bd-c-accent)" strokeWidth="1" opacity="0.34">
        {PRE_SEEDED.constellations.map(([a, b], i) => {
          const p1 = PRE_SEEDED.starPoints[a]!
          const p2 = PRE_SEEDED.starPoints[b]!
          return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} vectorEffect="non-scaling-stroke" />
        })}
      </g>
      <g className="bos-bd-twinkle">
        {PRE_SEEDED.starPoints.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill={s.big ? 'var(--bd-c-accent)' : 'var(--bd-c-muted)'}
            opacity={s.big ? 0.52 : 0.34}
          />
        ))}
      </g>
    </svg>
  )
}

/** Scattered stone terrazzo chips on plaster. */
function TerrazzoGround(): ReactElement {
  const colors = ['var(--bd-c-accent)', 'var(--bd-c-info)', 'var(--bd-c-warn)', 'var(--bd-c-muted)']
  const opacities = [0.28, 0.24, 0.22, 0.2]
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="800" height="480" fill="var(--bd-c-sunk)" opacity="0.38" />
      {PRE_SEEDED.chips.map((chip, i) => (
        <polygon
          key={i}
          points={chip.pts}
          transform={`translate(${chip.x} ${chip.y})`}
          fill={colors[chip.c]}
          opacity={opacities[chip.c]}
        />
      ))}
    </svg>
  )
}

/** Concentric calm water ripples from two offset points. */
function RipplesGround(): ReactElement {
  return (
    <svg className="bos-bd-svg bos-bd-drift-slow" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="var(--bd-c-line)" strokeWidth="1.2">
        {[46, 92, 142, 198, 258, 326, 404].map((r, i) => (
          <ellipse key={`a${i}`} cx="250" cy="210" rx={r} ry={r * 0.72} opacity={Math.max(0.18, 0.7 - i * 0.08)} stroke={i === 1 ? 'var(--bd-c-accent-soft)' : undefined} vectorEffect="non-scaling-stroke" />
        ))}
        {[38, 82, 132, 188, 252, 320].map((r, i) => (
          <ellipse key={`b${i}`} cx="600" cy="310" rx={r} ry={r * 0.72} opacity={Math.max(0.16, 0.65 - i * 0.08)} stroke={i === 2 ? 'var(--bd-c-accent-soft)' : undefined} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      <circle cx="250" cy="210" r="3" fill="var(--bd-c-accent)" opacity="0.48" />
      <circle cx="600" cy="310" r="2.5" fill="var(--bd-c-accent)" opacity="0.42" />
    </svg>
  )
}

/** Topographic strata with quiet paper grain lines. */
function GrainGround(): ReactElement {
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" strokeWidth="1.1">
        {Array.from({ length: 18 }, (_, i) => {
          const y = 18 + i * 26
          const amp = 14 + (i % 4) * 5
          return (
            <path
              key={i}
              vectorEffect="non-scaling-stroke"
              d={`M-20 ${y} Q190 ${y - amp} 400 ${y + amp * 0.4} T820 ${y - amp * 0.5}`}
              stroke={i % 5 === 0 ? 'var(--bd-c-accent-soft)' : 'var(--bd-c-line)'}
              opacity={i % 5 === 0 ? 0.85 : 0.56}
            />
          )
        })}
      </g>
    </svg>
  )
}

/** Flat architectural city skyline at dusk. */
function DuskCityGround(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`dk-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--bd-c-sunk)" stopOpacity="0.15" />
          <stop offset="58%" stopColor="var(--bd-c-accent-soft)" stopOpacity="0.65" />
          <stop offset="100%" stopColor="var(--bd-c-accent)" stopOpacity="0.16" />
        </linearGradient>
      </defs>
      <rect width="800" height="480" fill={`url(#dk-${id})`} />
      <circle cx="628" cy="128" r="34" fill="var(--bd-c-surface)" opacity="0.62" />
      <g fill="var(--bd-c-accent-soft)" opacity="0.58">
        {PRE_SEEDED.buildingsFar.map((b, i) => (
          <path
            key={i}
            d={b.crown === 'step'
              ? `M${b.x} 480V${480 - b.h}h${b.w * 0.25}v-18h${b.w * 0.5}v18h${b.w * 0.25}V480Z`
              : `M${b.x} 480V${480 - b.h}h${b.w}V480Z`}
          />
        ))}
      </g>
      <g fill="var(--bd-c-accent)" opacity="0.18">
        {PRE_SEEDED.buildingsMid.map((b, i) => (
          <g key={i}>
            <rect x={b.x} y={480 - b.h} width={b.w} height={b.h} />
            {b.windows && b.h > 105 ? (
              <rect x={b.x + 10} y={480 - b.h + 14} width={b.w - 20} height="2.5" fill="var(--bd-c-surface)" opacity="0.55" />
            ) : null}
          </g>
        ))}
      </g>
      <g fill="var(--bd-c-deep)" opacity="0.14">
        {PRE_SEEDED.buildingsNear.map((b, i) => (
          <rect key={i} x={b.x} y={480 - b.h} width={b.w} height={b.h} />
        ))}
      </g>
    </svg>
  )
}

/** Ruled accounting ledger paper with subtle double margin rule. */
function LedgerGround(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bos-bd-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`lg-${id}`} width="160" height="28" patternUnits="userSpaceOnUse">
          <line x1="0" y1="27.5" x2="160" y2="27.5" stroke="var(--bd-c-line)" strokeWidth="1" opacity="0.72" />
          <line x1="159.5" y1="0" x2="159.5" y2="28" stroke="var(--bd-c-line)" strokeWidth="1" opacity="0.28" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#lg-${id})`} />
      <line x1="68" y1="0" x2="68" y2="100%" stroke="var(--bd-c-accent)" strokeWidth="1.1" opacity="0.4" />
      <line x1="72" y1="0" x2="72" y2="100%" stroke="var(--bd-c-accent)" strokeWidth="1" opacity="0.24" />
    </svg>
  )
}

/** Harmonic parallel acoustic waves sweeping across the canvas. */
function WavesGround(): ReactElement {
  const lines = Array.from({ length: 12 }, (_, i) => {
    const y = 90 + i * 28
    const shift = i * 16
    const bend = 48 + Math.sin(i * 0.55) * 34
    return {
      d: `M-40 ${y} C${160 + shift} ${y - bend} ${380 - shift} ${y + bend} ${620 + shift * 0.4} ${y - bend * 0.55} S860 ${y + 20} 880 ${y - 10}`,
      accent: i === 4 || i === 5 || i === 6,
      opacity: 0.16 + Math.sin((i / 11) * Math.PI) * 0.46,
    }
  })
  return (
    <svg className="bos-bd-svg bos-bd-drift-x" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none">
        {lines.map((l, i) => (
          <path
            key={i}
            d={l.d}
            stroke={l.accent ? 'var(--bd-c-accent)' : 'var(--bd-c-line)'}
            strokeWidth={l.accent ? 1.5 : 1.1}
            opacity={l.opacity}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  )
}

/** Receding modernist architectural arches. */
function ArchGround(): ReactElement {
  return (
    <svg className="bos-bd-svg" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => {
        const w = 200
        const x = i * w
        return (
          <g key={i} fill="none" stroke="var(--bd-c-line)" strokeWidth="1.2">
            <path d={`M${x + 18} 480V190a82 82 0 0 1 164 0V480`} fill={i % 2 ? 'var(--bd-c-sunk)' : 'transparent'} opacity={i % 2 ? 0.52 : 0.65} vectorEffect="non-scaling-stroke" />
            <path d={`M${x + 42} 480V204a58 58 0 0 1 116 0V480`} stroke="var(--bd-c-accent-soft)" opacity="0.65" vectorEffect="non-scaling-stroke" />
            <path d={`M${x + 68} 480V220a32 32 0 0 1 64 0V480`} opacity="0.35" vectorEffect="non-scaling-stroke" />
          </g>
        )
      })}
    </svg>
  )
}

/** Crisp drafting millimeter grid with crosshair ticks. */
function GridDotGround(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bos-bd-svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={`gd-${id}`} width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M48 0H0V48" fill="none" stroke="var(--bd-c-line)" strokeWidth="0.9" opacity="0.68" />
          <path d="M24 0V48M0 24H48" fill="none" stroke="var(--bd-c-line)" strokeWidth="0.7" strokeDasharray="1 5" opacity="0.58" />
          <path d="M-3 0H3M0 -3V3" stroke="var(--bd-c-accent)" strokeWidth="1.2" opacity="0.58" />
          <circle cx="24" cy="24" r="1.4" fill="var(--bd-c-muted)" opacity="0.45" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#gd-${id})`} />
    </svg>
  )
}

export function DrawnGround({ name, moving = false }: { name: DrawnGroundName; moving?: boolean }): ReactElement {
  let art: ReactElement
  switch (name) {
    case 'contour': art = <ContourGround />; break
    case 'mesh': art = <MeshGround />; break
    case 'weave': art = <WeaveGround />; break
    case 'blinds': art = <BlindsGround />; break
    case 'dunes': art = <DunesGround />; break
    case 'tide-dots': art = <TideDotsCanvas moving={moving} />; break
    case 'blocks': art = <BlocksGround />; break
    case 'rain': art = <RainCanvas moving={moving} />; break
    case 'folds': art = <FoldsGround />; break
    case 'stars': art = <StarsGround />; break
    case 'terrazzo': art = <TerrazzoGround />; break
    case 'ripples': art = <RipplesGround />; break
    case 'grain': art = <GrainGround />; break
    case 'dusk-city': art = <DuskCityGround />; break
    case 'ledger': art = <LedgerGround />; break
    case 'waves': art = <WavesGround />; break
    case 'arch': art = <ArchGround />; break
    case 'grid-dot': art = <GridDotGround />; break
  }
  return <div className="bos-bd-layer bos-bd-drawn" data-ground={name} data-moving={moving || undefined} aria-hidden="true">{art}</div>
}
