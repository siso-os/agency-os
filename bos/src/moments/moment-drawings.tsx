// origin: siso build
// Pure SVG drawing builders for the 22 business moments (120×120 viewBox) and 10 waiting loaders (80×80 viewBox).
import type { ReactNode } from 'react'
import type { MomentName, WaitingName } from './moments-data.ts'

const starPath = (cx: number, cy: number, r: number, inner = 0.46): string => {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const rad = i % 2 === 0 ? r : r * inner
    const x = Math.round((cx + rad * Math.cos(a)) * 10) / 10
    const y = Math.round((cy + rad * Math.sin(a)) * 10) / 10
    d += `${i === 0 ? 'M' : 'L'}${x} ${y}`
  }
  return `${d}Z`
}

const sparkPath = (cx: number, cy: number, r: number): string => {
  const k = Math.round(r * 0.28 * 10) / 10
  return `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`
}

const scallopPath = (cx: number, cy: number, r: number, bump: number, lobes = 12): string => {
  const pts: [number, number][] = []
  for (let i = 0; i < lobes; i++) {
    const a = ((i + 0.5) * Math.PI * 2) / lobes - Math.PI / 2
    pts.push([Math.round((cx + r * Math.cos(a)) * 10) / 10, Math.round((cy + r * Math.sin(a)) * 10) / 10])
  }
  const head = pts[0]
  if (!head) return ''
  let d = `M${head[0]} ${head[1]}`
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]
    if (p) d += `A${bump} ${bump} 0 0 1 ${p[0]} ${p[1]}`
  }
  return `${d}A${bump} ${bump} 0 0 1 ${head[0]} ${head[1]}Z`
}

const receipt = (x: number, y: number, w: number, h: number) => {
  const teeth = 5
  const step = w / teeth
  let bottom = `L${x + w} ${y + h}`
  for (let i = teeth - 1; i >= 0; i--) {
    const lx = Math.round((x + i * step) * 10) / 10
    const mx = Math.round((x + (i + 0.5) * step) * 10) / 10
    bottom += `L${mx} ${y + h - 4}L${lx} ${y + h}`
  }
  return `M${x + 4} ${y}H${x + w - 4}Q${x + w} ${y} ${x + w} ${y + 4}${bottom}V${y + 4}Q${x} ${y} ${x + 4} ${y}Z`
}

const ground = (cy = 101, rx = 38) => <ellipse className="mo-ground" cx="60" cy={cy} rx={rx} ry="4.5" />

const bodyGrad = (id: string, c1: string, c2: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stopColor={c1} />
    <stop offset="100%" stopColor={c2} />
  </linearGradient>
)

const sparks = (pts: readonly (readonly [number, number, number])[]) =>
  pts.map(([x, y, r], i) => (
    <path key={i} className={`mo-spark mo-spark-${i}`} d={sparkPath(x, y, r)} data-c="gold" />
  ))

export const MOMENT_DRAWINGS: Record<MomentName, (uid: string) => ReactNode> = {
  paid: (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-h`, 'var(--mo-soft)', 'var(--mo-deep)')}
        {bodyGrad(`${uid}-p`, 'var(--mo-paper)', 'var(--mo-tint)')}
      </defs>
      {ground(102, 41)}
      <g className="mo-a" style={{ transformOrigin: '50px 62px' }}>
        <g transform="rotate(-4 50 62)">
          <path d={receipt(22, 22, 54, 72)} fill={`url(#${uid}-p)`} className="mo-paper-edge" />
          <rect x="30" y="33" width="22" height="4" rx="2" data-c="soft" />
          <path d="M30 46h36M30 55h28M30 64h32" data-c="line" />
          <path d="M30 75h36" data-c="dash" />
          <rect x="30" y="81" width="16" height="4" rx="2" data-c="deep" />
        </g>
      </g>
      <g className="mo-c" style={{ transformOrigin: '78px 72px' }}>
        <circle cx="78" cy="72" r="22" className="mo-ring-wave" data-c="accent-stroke" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '78px 72px' }}>
        <path d={scallopPath(78, 72, 18.5, 4.8, 12)} data-c="accent-fill" />
        <circle cx="78" cy="72" r="14.2" data-c="pen-thin" opacity=".55" />
        <path d="M70.5 72.5l5 5 10.5-11" className="mo-draw" pathLength={1} data-c="pen" />
      </g>
      <g className="mo-stamp" style={{ transformOrigin: '85px 40px' }}>
        <g transform="rotate(14 85 40)">
          <rect x="68" y="45" width="34" height="6.5" rx="2.5" data-c="deep" />
          <rect x="73" y="40" width="24" height="6" rx="2" data-c="gold" />
          <path d="M78 40v-5c0-2-2-4-2-8a9 9 0 0 1 18 0c0 4-2 6-2 8v5Z" fill={`url(#${uid}-h)`} />
          <ellipse cx="81.5" cy="24" rx="2.4" ry="4" data-c="sheen" opacity=".32" />
        </g>
      </g>
      {sparks([[24, 24, 4.6], [103, 56, 3.8]])}
    </>
  ),

  'money-arrives': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-w`, 'var(--mo-main)', 'var(--mo-deep)')}
        {bodyGrad(`${uid}-g`, 'var(--mo-gold-lift)', 'var(--mo-gold-deep)')}
      </defs>
      {ground(101, 42)}
      <g className="mo-a" style={{ transformOrigin: '56px 70px' }}>
        <rect x="20" y="42" width="68" height="16" rx="4" data-c="deep" />
        <g transform="rotate(-10 46 42)">
          <rect x="24" y="24" width="44" height="24" rx="3" data-c="paper" />
          <circle cx="46" cy="36" r="5" data-c="soft" opacity=".7" />
          <path d="M31 30h4M57 42h4" data-c="line-thin" />
        </g>
        <g transform="rotate(6 60 44)">
          <rect x="34" y="28" width="46" height="24" rx="3" data-c="tint" className="mo-paper-edge" />
          <circle cx="57" cy="40" r="5.5" data-c="accent-soft" />
        </g>
        <rect x="18" y="46" width="72" height="46" rx="8" fill={`url(#${uid}-w)`} />
        <path d="M18 54a8 8 0 0 1 8-8h26l-18 46H26a8 8 0 0 1-8-8Z" data-c="sheen" opacity=".12" />
        <path d="M25 53h58M25 85h58" data-c="stitch" />
        <path d="M68 61h24a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H68a8 8 0 0 1 0-16Z" data-c="deep" />
        <circle cx="71" cy="69" r="3.4" data-c="gold" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '86px 76px' }}>
        <circle cx="86" cy="76" r="18.5" data-c="gold-deep" />
        <circle cx="84.5" cy="74.5" r="16.5" fill={`url(#${uid}-g)`} />
        <circle cx="84.5" cy="74.5" r="12" data-c="on-gold" strokeWidth="1.6" opacity=".4" />
        <path d="M84.5 68v13M81 72.5h7M81 76.5h7" data-c="on-gold" strokeWidth="2.5" />
        <path d="M74.5 66a12 12 0 0 1 11-5" data-c="sheen-stroke" opacity=".55" />
      </g>
      {sparks([[98, 28, 5], [20, 32, 3.8]])}
    </>
  ),

  sent: (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-e`, 'var(--mo-paper)', 'var(--mo-tint)')}
      </defs>
      {ground(102, 34)}
      <path className="mo-draw mo-trail" pathLength={1} d="M16 92C24 72 44 64 56 60" data-c="dash-accent" />
      <g className="mo-a" style={{ transformOrigin: '64px 56px' }}>
        <g transform="rotate(-10 64 56)">
          <rect x="26" y="34" width="70" height="46" rx="5" fill={`url(#${uid}-e)`} className="mo-paper-edge" />
          <path d="M26 39a5 5 0 0 1 5-5h60a5 5 0 0 1 5 5l-35 23Z" data-c="soft" opacity=".55" />
          <path d="M26 78l24-18M96 78L72 60" data-c="line-thin" />
          <path d="M28 36l33 22 33-22" data-c="main-stroke" />
          <circle cx="61" cy="57" r="7.5" data-c="gold-deep" />
          <circle cx="60.5" cy="56.5" r="6.8" data-c="gold" />
          <path d="M57.6 56.5l2 2 3.8-4" data-c="on-gold" strokeWidth="2.2" />
        </g>
      </g>
      <g className="mo-b" style={{ transformOrigin: '94px 28px' }}>
        <path d="M88 26l14-4-4 14-3.5-5.5Z" data-c="main" />
      </g>
      {sparks([[32, 32, 4.5], [104, 52, 3.8]])}
    </>
  ),

  delivered: (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-l`, 'var(--mo-soft)', 'var(--mo-tint)')}
        {bodyGrad(`${uid}-r`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(101, 44)}
      <g className="mo-a" style={{ transformOrigin: '60px 88px' }}>
        <path d="M24 44L60 28l36 16-36 17Z" data-c="tint" className="mo-paper-edge" />
        <path d="M24 44l36 17v34L28 81a6 6 0 0 1-4-5.6Z" fill={`url(#${uid}-l)`} />
        <path d="M96 44L60 61v34l32-14a6 6 0 0 0 4-5.6Z" fill={`url(#${uid}-r)`} />
        <path d="M39 37l36 17v13l-8 3.5V57L31 40.5Z" data-c="gold" />
        <path d="M40 39.5l32 15.2" data-c="stitch-gold" />
        <rect x="33" y="62" width="14" height="10" rx="2" data-c="paper" />
        <path d="M36 65v4M39 65v4M42 65v4M44 65v4" data-c="line-thin" />
        <path d="M28 45.5L60 60.5L92 45.5" data-c="sheen-stroke" opacity=".35" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '86px 76px' }}>
        <circle cx="86" cy="76" r="15.5" data-c="surface" />
        <circle cx="86" cy="76" r="13" data-c="accent-fill" />
        <path d="M79.8 76.2l4 4 8.5-8.8" className="mo-draw" pathLength={1} data-c="pen" />
      </g>
      {sparks([[22, 34, 4.5], [100, 32, 4]])}
    </>
  ),

  'order-in': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-bag`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(102, 38)}
      <g className="mo-b" style={{ transformOrigin: '60px 34px' }}>
        <g transform="rotate(-7 54 34)">
          <rect x="40" y="16" width="32" height="34" rx="3" data-c="paper" />
          <path d="M46 24h18M46 31h12" data-c="line-thin" />
        </g>
      </g>
      <g className="mo-a" style={{ transformOrigin: '60px 92px' }}>
        <path d="M46 42V30a14 14 0 0 1 28 0v12" data-c="deep-stroke" strokeWidth="4.5" />
        <path d="M31 40h58l5 48a7 7 0 0 1-7 8H33a7 7 0 0 1-7-8Z" fill={`url(#${uid}-bag)`} />
        <path d="M31 40h58l1.2 10H29.8Z" data-c="deep" opacity=".45" />
        <path d="M31 40h18l-8 56h-8a7 7 0 0 1-7-8Z" data-c="sheen" opacity=".12" />
        <circle cx="46" cy="44" r="2.8" data-c="gold" />
        <circle cx="74" cy="44" r="2.8" data-c="gold" />
        <circle cx="60" cy="70" r="11" data-c="sheen" opacity=".2" />
        <path d="M54 70.5l4.2 4.2 8-8.5" className="mo-draw" pathLength={1} data-c="pen" />
      </g>
      {sparks([[98, 28, 5.2], [22, 46, 3.8]])}
    </>
  ),

  signed: (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-p`, 'var(--mo-paper)', 'var(--mo-tint)')}
        {bodyGrad(`${uid}-pen`, 'var(--mo-deep)', 'var(--mo-main)')}
      </defs>
      {ground(102, 42)}
      <g className="mo-a" style={{ transformOrigin: '54px 60px' }}>
        <path d="M24 22a5 5 0 0 1 5-5h40l17 17v56a5 5 0 0 1-5 5H29a5 5 0 0 1-5-5Z" fill={`url(#${uid}-p)`} className="mo-paper-edge" />
        <path d="M69 17v12a5 5 0 0 0 5 5h12Z" data-c="soft" />
        <rect x="33" y="29" width="24" height="4.5" rx="2.2" data-c="deep" />
        <path d="M33 42h42M33 50h36M33 58h24" data-c="line" />
        <path d="M32 79h46" data-c="dash" />
        <path d="M32 73l4 4M36 73l-4 4" data-c="line-thin" />
        <path className="mo-draw mo-sig" pathLength={1} d="M38 75c3-12 7-13 6-4-1 7 5-7 9-8 3-.8 2 7 5 5 3-2 6-6 12-1" data-c="main-stroke" strokeWidth="2.8" />
        <circle cx="72" cy="70" r="2" className="mo-b" data-c="gold" />
      </g>
      <g className="mo-pen" style={{ transformOrigin: '72px 70px' }}>
        <g transform="rotate(34 72 70)">
          <rect x="67.5" y="16" width="9" height="36" rx="3.5" fill={`url(#${uid}-pen)`} />
          <rect x="66.5" y="49" width="11" height="4.5" rx="1.5" data-c="gold" />
          <path d="M67.5 53.5h9L72 69Z" data-c="paper" className="mo-paper-edge" />
          <path d="M72 69v-7" data-c="line-thin" />
          <circle cx="72" cy="61" r="1.2" data-c="deep" />
          <path d="M74.5 20h2v15" data-c="gold-stroke" strokeWidth="2" />
        </g>
      </g>
      {sparks([[22, 34, 3.8]])}
    </>
  ),

  approved: (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-s`, 'var(--mo-accent)', 'var(--mo-accent-deep)')}
      </defs>
      {ground(102, 40)}
      <g className="mo-a" style={{ transformOrigin: '52px 58px' }}>
        <rect x="24" y="18" width="56" height="72" rx="6" data-c="paper" />
        <path d="M24 24a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v9H24Z" data-c="tint" />
        <circle cx="34" cy="25.5" r="2.2" data-c="soft" />
        <circle cx="42" cy="25.5" r="2.2" data-c="soft" />
        <path d="M33 44h38M33 53h30M33 62h22M33 73h18" data-c="line" />
      </g>
      <g className="mo-c" style={{ transformOrigin: '80px 70px' }}>
        <path d="M70 80l-3 18 9-5 4 5 5-18Z" data-c="gold-deep" />
        <path d="M81 80l3 18-9-5-4 5-2-18Z" data-c="gold" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '78px 64px' }}>
        <path d={scallopPath(78, 64, 21, 5.2, 12)} fill={`url(#${uid}-s)`} />
        <circle cx="78" cy="64" r="16" data-c="pen-thin" opacity=".55" strokeDasharray="2 3" />
        <path d="M70.5 64.5l5 5 10.5-11" className="mo-draw" pathLength={1} data-c="pen" />
      </g>
      {sparks([[98, 28, 5], [20, 44, 3.8]])}
    </>
  ),

  'sent-back': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-c`, 'var(--mo-paper)', 'var(--mo-tint)')}
      </defs>
      {ground(102, 40)}
      <g className="mo-a" style={{ transformOrigin: '62px 58px' }}>
        <g transform="rotate(6 64 56)">
          <rect x="34" y="20" width="54" height="68" rx="6" data-c="tint" className="mo-paper-edge" />
        </g>
        <g transform="rotate(-4 54 58)">
          <path d="M26 24a5 5 0 0 1 5-5h36l13 13v53a5 5 0 0 1-5 5H31a5 5 0 0 1-5-5Z" fill={`url(#${uid}-c)`} className="mo-paper-edge" />
          <path d="M67 19v8a5 5 0 0 0 5 5h8Z" data-c="soft" />
          <rect x="35" y="32" width="22" height="4" rx="2" data-c="soft" />
          <path d="M35 45h34M35 54h28M35 63h20" data-c="line" />
        </g>
      </g>
      <g className="mo-b" style={{ transformOrigin: '80px 70px' }}>
        <circle cx="80" cy="70" r="19" data-c="surface" />
        <circle cx="80" cy="70" r="16" data-c="accent-fill" />
        <path className="mo-draw" pathLength={1} d="M72 78h10a6.5 6.5 0 0 0 0-13h-9" data-c="pen" strokeWidth="3.2" />
        <path d="M77 60.5L71.5 65l5.5 4.5" data-c="pen" strokeWidth="3.2" />
      </g>
      {sparks([[22, 26, 3.8]])}
    </>
  ),

  'goal-reached': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-m1`, 'var(--mo-main)', 'var(--mo-deep)')}
        {bodyGrad(`${uid}-m2`, 'var(--mo-soft)', 'var(--mo-main)')}
      </defs>
      {ground(101, 46)}
      <g className="mo-c" style={{ transformOrigin: '60px 28px' }}>
        <path d="M60 28L38 14M60 28L82 14M60 28V8M60 28L30 28M60 28L90 28" data-c="gold-stroke" strokeWidth="2.4" opacity=".55" />
      </g>
      <g className="mo-a" style={{ transformOrigin: '60px 98px' }}>
        <path d="M16 96L42 54l16 24 20-30 26 48Z" fill={`url(#${uid}-m2)`} />
        <path d="M24 96L60 40l36 56Z" fill={`url(#${uid}-m1)`} />
        <path d="M60 40L47 61l7 4 6-5 5 5 8-4Z" data-c="paper" />
        <path d="M24 96L60 40v56Z" data-c="sheen" opacity=".1" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '60px 44px' }}>
        <path d="M60 44V16" data-c="deep-stroke" strokeWidth="3.5" />
        <path className="mo-flag" d="M61 16h24l-5.5 7 5.5 7H61Z" data-c="gold" style={{ transformOrigin: '61px 23px' }} />
        <circle cx="60" cy="14.5" r="2.6" data-c="gold-deep" />
      </g>
      {sparks([[32, 34, 4.8], [94, 40, 5.2], [90, 20, 3.4]])}
    </>
  ),

  'new-customer': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-c`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(101, 40)}
      <g className="mo-a" style={{ transformOrigin: '56px 58px' }}>
        <rect x="20" y="24" width="72" height="62" rx="10" data-c="paper" />
        <path d="M20 34a10 10 0 0 1 10-10h52a10 10 0 0 1 10 10v8H20Z" data-c="tint" />
        <circle cx="56" cy="54" r="10.5" fill={`url(#${uid}-c)`} />
        <path d="M36 82c0-10 8.5-16 20-16s20 6 20 16" fill={`url(#${uid}-c)`} />
        <path d="M51 67l5 7 5-7" data-c="paper" />
        <rect x="47" y="29" width="18" height="4" rx="2" data-c="soft" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '88px 34px' }}>
        <circle cx="88" cy="34" r="15" data-c="surface" />
        <circle cx="88" cy="34" r="12.5" data-c="gold" />
        <path d="M88 27.5v13M81.5 34h13" data-c="on-gold" strokeWidth="3.2" />
      </g>
      {sparks([[20, 24, 4.4], [100, 74, 3.8]])}
    </>
  ),

  'five-stars': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-g`, 'var(--mo-gold-lift)', 'var(--mo-gold-deep)')}
        {bodyGrad(`${uid}-b`, 'var(--mo-deep)', 'var(--mo-main)')}
      </defs>
      {ground(92, 46)}
      <g className="mo-a" style={{ transformOrigin: '60px 66px' }}>
        <rect x="10" y="54" width="100" height="28" rx="14" fill={`url(#${uid}-b)`} />
        <path d="M18 62a10 10 0 0 1 10-6h64a10 10 0 0 1 10 6" data-c="sheen-stroke" opacity=".24" />
        {([24, 42, 60, 78, 96] as const).map((x, i) => (
          <circle key={x} cx={x} cy={i === 2 ? 66 : 68} r="7.5" data-c="sheen" opacity=".14" />
        ))}
      </g>
      {([
        [24, 52, 9.5, 0],
        [42, 46, 10.5, 1],
        [60, 41, 13.5, 2],
        [78, 46, 10.5, 3],
        [96, 52, 9.5, 4],
      ] as const).map(([cx, cy, r, idx]) => (
        <g key={idx} className={`mo-star mo-star-${idx}`} style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <path d={starPath(cx, cy + 1.5, r)} data-c="gold-deep" opacity=".45" />
          <path d={starPath(cx, cy, r)} fill={`url(#${uid}-g)`} />
          <circle cx={cx - r * 0.16} cy={cy - r * 0.24} r={r * 0.16} data-c="sheen" opacity=".48" />
        </g>
      ))}
      {sparks([[34, 24, 4.2], [88, 22, 4.8]])}
    </>
  ),

  booked: (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-h`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(102, 42)}
      <g className="mo-a" style={{ transformOrigin: '60px 62px' }}>
        <rect x="20" y="34" width="80" height="60" rx="10" data-c="deep" />
        <rect x="20" y="28" width="80" height="62" rx="10" data-c="paper" />
        <path d="M20 38a10 10 0 0 1 10-10h60a10 10 0 0 1 10 10v10H20Z" fill={`url(#${uid}-h)`} />
        <rect x="38" y="19" width="7" height="16" rx="3.5" data-c="gold" />
        <rect x="75" y="19" width="7" height="16" rx="3.5" data-c="gold" />
        <path d="M84 28h7v14l-3.5-2.5L84 42Z" data-c="sheen" opacity=".4" />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const x = 31 + (i % 3) * 21
          const y = 55 + Math.floor(i / 3) * 16
          const hot = i === 4
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width="16"
              height="11"
              rx="3"
              className={hot ? 'mo-b' : undefined}
              style={hot ? { transformOrigin: `${x + 8}px ${y + 5.5}px` } : undefined}
              data-c={hot ? 'gold' : i < 4 ? 'tint' : 'soft'}
            />
          )
        })}
        <path d="M56.5 76.5l2.5 2.5 5-5.5" className="mo-draw mo-late" pathLength={1} data-c="on-gold" strokeWidth="2.6" />
      </g>
      {sparks([[98, 22, 4.6], [16, 48, 3.6]])}
    </>
  ),

  'checked-in': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-t`, 'var(--mo-paper)', 'var(--mo-tint)')}
      </defs>
      {ground(100, 44)}
      <g className="mo-a" style={{ transformOrigin: '58px 56px' }}>
        <g transform="rotate(-6 58 56)">
          <path d="M14 36a6 6 0 0 1 6-6h76a6 6 0 0 1 6 6v12a6 6 0 0 0 0 12v12a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V60a6 6 0 0 0 0-12Z" fill={`url(#${uid}-t)`} className="mo-paper-edge" />
          <path d="M74 33v42" data-c="dash" />
          <rect x="25" y="41" width="18" height="18" rx="3" data-c="deep" />
          <rect x="28" y="44" width="5" height="5" rx="1" data-c="paper" />
          <rect x="35" y="44" width="5" height="5" rx="1" data-c="gold" />
          <rect x="28" y="51" width="5" height="5" rx="1" data-c="gold" />
          <rect x="35" y="51" width="5" height="5" rx="1" data-c="paper" />
          <path d="M49 44h18M49 52h14M25 66h38" data-c="line" />
          <rect x="81" y="46" width="13" height="3.5" rx="1.7" data-c="soft" />
          <rect x="81" y="54" width="9" height="3.5" rx="1.7" data-c="soft" />
        </g>
      </g>
      <g className="mo-b" style={{ transformOrigin: '86px 72px' }}>
        <circle cx="86" cy="72" r="16" data-c="surface" />
        <circle cx="86" cy="72" r="13.5" data-c="accent-fill" />
        <path d="M79.8 72.2l4 4 8.5-8.8" className="mo-draw" pathLength={1} data-c="pen" />
      </g>
      {sparks([[22, 24, 4], [100, 28, 4.5]])}
    </>
  ),

  'on-air': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-m`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(102, 34)}
      <g className="mo-c" style={{ transformOrigin: '60px 44px' }}>
        <path d="M36 28a24 24 0 0 0 0 32M84 28a24 24 0 0 1 0 32" data-c="accent-stroke" strokeWidth="3.8" />
        <path d="M27 21a34 34 0 0 0 0 46M93 21a34 34 0 0 1 0 46" data-c="accent-stroke" strokeWidth="2.2" opacity=".52" />
      </g>
      <g className="mo-a" style={{ transformOrigin: '60px 96px' }}>
        <rect x="44" y="92" width="32" height="7" rx="3.5" data-c="deep" />
        <rect x="57" y="76" width="6" height="17" rx="2" data-c="deep" />
        <path d="M40 48a20 20 0 0 0 40 0" data-c="deep-stroke" strokeWidth="4.5" />
        <rect x="47" y="22" width="26" height="40" rx="13" fill={`url(#${uid}-m)`} />
        <path d="M51 32h18M51 39h18M51 46h18" data-c="sheen-stroke" strokeWidth="2.4" opacity=".48" />
        <rect x="52" y="27" width="4" height="22" rx="2" data-c="sheen" opacity=".25" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '60px 14px' }}>
        <circle cx="60" cy="14" r="6" data-c="accent-fill" opacity=".28" />
        <circle cx="60" cy="14" r="3.6" data-c="accent-fill" />
      </g>
    </>
  ),

  'off-air': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-m`, 'var(--mo-soft)', 'var(--mo-deep)')}
      </defs>
      {ground(102, 32)}
      <g className="mo-a" style={{ transformOrigin: '60px 96px' }}>
        <rect x="44" y="92" width="32" height="7" rx="3.5" data-c="line-fill" />
        <rect x="57" y="76" width="6" height="17" rx="2" data-c="line-fill" />
        <path d="M40 48a20 20 0 0 0 40 0" data-c="line" strokeWidth="4.5" />
        <rect x="47" y="22" width="26" height="40" rx="13" fill={`url(#${uid}-m)`} opacity=".62" />
        <path d="M51 32h18M51 39h18M51 46h18" data-c="surface-stroke" strokeWidth="2.4" opacity=".65" />
        <circle cx="60" cy="14" r="3.4" data-c="line-fill" />
      </g>
      <g className="mo-b">
        <path d="M37 27L83 71" data-c="surface-stroke" strokeWidth="8.5" />
        <path className="mo-draw" pathLength={1} d="M37 27L83 71" data-c="deep-stroke" strokeWidth="4.2" />
      </g>
    </>
  ),

  'shift-handed-over': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-k`, 'var(--mo-gold-lift)', 'var(--mo-gold-deep)')}
      </defs>
      {ground(101, 44)}
      <g className="mo-a" style={{ transformOrigin: '38px 66px' }}>
        <g transform="rotate(-7 38 66)">
          <rect x="18" y="34" width="38" height="54" rx="5" data-c="soft" className="mo-paper-edge" />
          <rect x="28" y="29" width="18" height="9" rx="3" data-c="deep" />
          <rect x="24" y="46" width="26" height="3.8" rx="1.9" data-c="paper" />
          <rect x="24" y="55" width="20" height="3.8" rx="1.9" data-c="paper" opacity=".82" />
          <rect x="24" y="64" width="24" height="3.8" rx="1.9" data-c="paper" opacity=".68" />
        </g>
      </g>
      <g className="mo-c" style={{ transformOrigin: '80px 66px' }}>
        <g transform="rotate(6 80 66)">
          <rect x="62" y="34" width="38" height="54" rx="5" data-c="paper" />
          <rect x="72" y="29" width="18" height="9" rx="3" data-c="main" />
          <path d="M69 48h24M69 57h18M69 66h21" data-c="line" />
          <circle cx="72" cy="76" r="3.2" data-c="gold" />
          <path d="M79 76h12" data-c="line-thin" />
        </g>
      </g>
      <path className="mo-draw mo-trail" pathLength={1} d="M40 34C50 18 70 18 80 34" data-c="dash-accent" />
      <g className="mo-b" style={{ transformOrigin: '60px 23px' }}>
        <circle cx="50" cy="23" r="8.2" data-c="gold-deep" />
        <circle cx="49.5" cy="22.5" r="7.5" fill={`url(#${uid}-k)`} />
        <circle cx="49.5" cy="22.5" r="2.8" data-c="surface" />
        <path d="M57 22.5H77M69 22.5v6M74.5 22.5v4.5" data-c="gold-stroke" strokeWidth="4" />
      </g>
      {sparks([[98, 26, 4.4]])}
    </>
  ),

  'stock-counted': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-box`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(102, 44)}
      <g className="mo-a" style={{ transformOrigin: '54px 88px' }}>
        <path d="M18 24v72M76 24v72" data-c="deep-stroke" strokeWidth="4.5" />
        <rect x="14" y="54" width="66" height="5.5" rx="2.5" data-c="deep" />
        <rect x="14" y="88" width="66" height="5.5" rx="2.5" data-c="deep" />
        <rect x="24" y="34" width="22" height="20" rx="3" fill={`url(#${uid}-box)`} />
        <rect x="31" y="34" width="8" height="6" rx="1" data-c="gold" />
        <rect x="51" y="38" width="18" height="16" rx="3" data-c="soft" />
        <rect x="26" y="66" width="26" height="22" rx="3" data-c="soft" />
        <rect x="35" y="66" width="8" height="6" rx="1" data-c="sheen" opacity=".55" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '80px 66px' }}>
        <rect x="62" y="36" width="38" height="56" rx="6" data-c="paper" />
        <rect x="72" y="31" width="18" height="9" rx="3" data-c="main" />
        <path className="mo-draw mo-tick-0" pathLength={1} d="M68 52l2.5 2.5 4.5-5" data-c="accent-stroke" strokeWidth="2.4" />
        <path d="M79 52.5h14" data-c="line" />
        <path className="mo-draw mo-tick-1" pathLength={1} d="M68 65l2.5 2.5 4.5-5" data-c="accent-stroke" strokeWidth="2.4" />
        <path d="M79 65.5h12" data-c="line" />
        <path className="mo-draw mo-tick-2" pathLength={1} d="M68 78l2.5 2.5 4.5-5" data-c="accent-stroke" strokeWidth="2.4" />
        <path d="M79 78.5h14" data-c="line" />
        <circle cx="94" cy="40" r="3.5" data-c="gold" />
      </g>
      {sparks([[98, 22, 4.4]])}
    </>
  ),

  'file-stored': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-f`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(102, 44)}
      <g className="mo-a" style={{ transformOrigin: '60px 80px' }}>
        <path d="M18 38a7 7 0 0 1 7-7h22l8 9h40a7 7 0 0 1 7 7v43a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6Z" data-c="deep" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '60px 44px' }}>
        <g transform="rotate(-3 60 44)">
          <rect x="30" y="18" width="58" height="58" rx="5" data-c="paper" />
          <rect x="37" y="25" width="44" height="24" rx="3" data-c="tint" />
          <circle cx="67" cy="34" r="4.5" data-c="gold" />
          <path d="M37 49l13-13 9 9 7-6 15 10Z" data-c="soft" />
        </g>
      </g>
      <g className="mo-c" style={{ transformOrigin: '60px 92px' }}>
        <path d="M14 54h92l-6 36a7 7 0 0 1-7 6H27a7 7 0 0 1-7-6Z" fill={`url(#${uid}-f)`} />
        <path d="M14 54h34l-14 42h-7a7 7 0 0 1-7-6Z" data-c="sheen" opacity=".13" />
        <path d="M22 59h76" data-c="sheen-stroke" opacity=".28" />
        <rect x="48" y="71" width="24" height="4.5" rx="2.2" data-c="sheen" opacity=".4" />
      </g>
      {sparks([[98, 28, 4.6], [22, 24, 3.6]])}
    </>
  ),

  printed: (uid) => (
    <>
      <defs>
        <clipPath id={`${uid}-slot`}>
          <rect x="30" y="57" width="60" height="46" rx="2" />
        </clipPath>
        {bodyGrad(`${uid}-ch`, 'var(--mo-main)', 'var(--mo-deep)')}
      </defs>
      {ground(103, 40)}
      <g className="mo-a" style={{ transformOrigin: '60px 46px' }}>
        <rect x="34" y="18" width="52" height="20" rx="4" data-c="paper" />
        <path d="M42 25h28M42 31h20" data-c="line-thin" />
        <rect x="18" y="34" width="84" height="34" rx="10" fill={`url(#${uid}-ch)`} />
        <path d="M28 34h64a10 10 0 0 1 10 10v4H18v-4a10 10 0 0 1 10-10Z" data-c="sheen" opacity=".14" />
        <rect x="26" y="44" width="18" height="3.5" rx="1.7" data-c="sheen" opacity=".28" />
        <circle cx="88" cy="46" r="3" data-c="gold" />
        <rect x="26" y="54" width="68" height="8" rx="3.5" data-c="deep" />
      </g>
      <g clipPath={`url(#${uid}-slot)`}>
        <g className="mo-paper-feed">
          <rect x="34" y="54" width="52" height="42" rx="3.5" data-c="paper" />
          <rect x="42" y="64" width="20" height="4" rx="2" data-c="gold" />
          <path d="M42 74h36M42 81h28M42 88h32" data-c="line" />
        </g>
      </g>
      {sparks([[98, 22, 4.2]])}
    </>
  ),

  'backed-up': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-cl`, 'var(--mo-soft)', 'var(--mo-main)')}
      </defs>
      {ground(102, 40)}
      <g className="mo-a" style={{ transformOrigin: '60px 48px' }}>
        <path d="M36 62a16 16 0 0 1-2-31.8A22 22 0 0 1 77 32a15.5 15.5 0 0 1 5 30Z" fill={`url(#${uid}-cl)`} />
        <path d="M34 30.2A22 22 0 0 1 66 20c-14 3-24 14-24 42h-6a16 16 0 0 1-2-31.8Z" data-c="sheen" opacity=".28" />
      </g>
      <g className="mo-c" style={{ transformOrigin: '60px 88px' }}>
        <rect x="28" y="78" width="64" height="16" rx="5" data-c="deep" />
        <circle cx="38" cy="86" r="2.6" data-c="gold" />
        <rect x="46" y="84.5" width="20" height="3" rx="1.5" data-c="sheen" opacity=".32" />
        <rect x="74" y="84.5" width="10" height="3" rx="1.5" data-c="sheen" opacity=".2" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '60px 58px' }}>
        <path className="mo-draw" pathLength={1} d="M60 76V46" data-c="pen" strokeWidth="3.5" />
        <path d="M51 54l9-9 9 9" data-c="pen" strokeWidth="3.5" />
      </g>
      <g className="mo-d" style={{ transformOrigin: '86px 56px' }}>
        <path d="M86 39.5l14.2 5.2v10.5c0 8.2-5.6 14.6-14.2 18.8-8.6-4.2-14.2-10.6-14.2-18.8V44.7Z" data-c="surface" />
        <path d="M86 42l12 4.5v9c0 7-4.8 12.5-12 16-7.2-3.5-12-9-12-16v-9Z" data-c="accent-fill" />
        <path d="M81 56l3.4 3.4 6.8-7" className="mo-draw mo-late" pathLength={1} data-c="pen" strokeWidth="2.6" />
      </g>
      {sparks([[24, 24, 4.4]])}
    </>
  ),

  'streak-kept': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-fl`, 'var(--mo-gold-lift)', 'var(--mo-gold-deep)')}
        {bodyGrad(`${uid}-in`, 'var(--mo-gold)', 'var(--mo-gold-lift)')}
      </defs>
      {ground(102, 34)}
      <circle cx="60" cy="60" r="38" data-c="tint-stroke" strokeWidth="7" />
      <circle cx="60" cy="60" r="38" className="mo-draw mo-ring-fill" pathLength={1} transform="rotate(-90 60 60)" data-c="gold-stroke" strokeWidth="7" />
      <g className="mo-a" style={{ transformOrigin: '60px 84px' }}>
        <path d="M60 22c14 14 23 26 23 40a23 23 0 0 1-46 0c0-8 4-15 8-21 1 5 4 9 7 9-1-11 2-20 8-28Z" fill={`url(#${uid}-fl)`} />
        <path d="M60 39c8.5 9.5 13 17 13 26a13 13 0 0 1-26 0c0-5.5 2.5-10 5.5-14 .2 3.2 2 5.4 4 5.4 0-6.5 1.2-12 3.5-17.4Z" fill={`url(#${uid}-in)`} />
        <path d="M60 54c4.5 5 7 9 7 13.5a7 7 0 0 1-14 0c0-4.5 2.5-8.5 7-13.5Z" data-c="gold-deep" opacity=".48" />
        <path d="M51 39c-2 4-4 9-3.5 15" data-c="sheen-stroke" strokeWidth="2.5" opacity=".45" />
      </g>
      {sparks([[31, 32, 4.8], [91, 38, 4.2], [87, 22, 3]])}
    </>
  ),

  'level-up': (uid) => (
    <>
      <defs>
        {bodyGrad(`${uid}-sh`, 'var(--mo-main)', 'var(--mo-deep)')}
        {bodyGrad(`${uid}-g`, 'var(--mo-gold-lift)', 'var(--mo-gold-deep)')}
      </defs>
      {ground(103, 38)}
      <g className="mo-c" style={{ transformOrigin: '60px 56px' }}>
        <path d="M60 12v8M26 26l6 6M94 26l-6 6M14 58h8M98 58h8M28 90l5-5M92 90l-5-5" data-c="gold-stroke" strokeWidth="3" />
      </g>
      <g className="mo-a" style={{ transformOrigin: '60px 62px' }}>
        <path d="M60 22l28 10v24c0 20-12 34-28 42-16-8-28-22-28-42V32Z" data-c="gold" />
        <path d="M60 27l23 8.2v20.3c0 16.5-9.8 28.2-23 35.2-13.2-7-23-18.7-23-35.2V35.2Z" fill={`url(#${uid}-sh)`} />
        <path d="M60 27v63.7c-13.2-7-23-18.7-23-35.2V35.2Z" data-c="sheen" opacity=".12" />
      </g>
      <g className="mo-chev-1">
        <path d="M47 68l13-11 13 11" data-c="pen" strokeWidth="4.2" />
      </g>
      <g className="mo-chev-2">
        <path d="M47 54l13-11 13 11" fill="none" stroke="var(--mo-gold-lift)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="mo-b" style={{ transformOrigin: '60px 16px' }}>
        <path d={starPath(60, 14, 7.5)} fill={`url(#${uid}-g)`} />
        <path d={starPath(42, 20, 4.5)} data-c="gold" />
        <path d={starPath(78, 20, 4.5)} data-c="gold" />
      </g>
    </>
  ),
}

export const WAITING_DRAWINGS: Record<WaitingName, (uid: string, progress?: number) => ReactNode> = {
  page: () => (
    <g className="mo-w-page">
      <rect x="10" y="12" width="60" height="56" rx="7" data-c="paper" />
      <rect x="17" y="19" width="22" height="6" rx="3" data-c="main" className="mo-wp-1" />
      <rect x="17" y="31" width="46" height="10" rx="3" data-c="tint" className="mo-wp-2" />
      <rect x="17" y="46" width="21" height="15" rx="3" data-c="soft" opacity=".55" className="mo-wp-3" />
      <rect x="42" y="46" width="21" height="15" rx="3" data-c="tint" className="mo-wp-4" />
    </g>
  ),
  list: () => (
    <g className="mo-w-list">
      {[0, 1, 2].map((i) => {
        const y = 16 + i * 18
        return (
          <g key={i} className={`mo-wl mo-wl-${i}`}>
            <rect x="10" y={y} width="60" height="13" rx="4" data-c="paper" />
            <circle cx="19" cy={y + 6.5} r="3.4" data-c={i === 0 ? 'main' : 'soft'} />
            <rect x="27" y={y + 4.5} width={i === 1 ? 26 : i === 2 ? 32 : 34} height="4" rx="2" data-c="tint" />
          </g>
        )
      })}
    </g>
  ),
  search: () => (
    <g className="mo-w-search">
      <rect x="12" y="14" width="46" height="52" rx="6" data-c="paper" />
      <path d="M20 26h26M20 36h22M20 46h28M20 56h18" data-c="line" />
      <g className="mo-ws-glass">
        <circle cx="44" cy="40" r="14" data-c="surface" opacity=".88" />
        <circle cx="44" cy="40" r="14" data-c="main-stroke" strokeWidth="4" />
        <path d="M54 50l10 10" data-c="deep-stroke" strokeWidth="5.5" />
        <path d="M38 35a7 7 0 0 1 6-3" data-c="soft-stroke" strokeWidth="2.5" />
      </g>
    </g>
  ),
  thinking: () => (
    <g className="mo-w-think">
      <circle cx="40" cy="40" r="24" data-c="tint-stroke" strokeWidth="2.5" strokeDasharray="3 6" />
      <g className="mo-wt-orbit" style={{ transformOrigin: '40px 40px' }}>
        <circle cx="40" cy="16" r="5" data-c="main" />
        <circle cx="60.8" cy="52" r="4.2" data-c="gold" />
        <circle cx="19.2" cy="52" r="3.6" data-c="soft" />
      </g>
      <circle cx="40" cy="40" r="9" data-c="main" className="mo-wt-core" style={{ transformOrigin: '40px 40px' }} />
      <circle cx="37.5" cy="37.5" r="2.8" data-c="sheen" opacity=".45" />
    </g>
  ),
  writing: () => (
    <g className="mo-w-write">
      <rect x="12" y="14" width="52" height="52" rx="6" data-c="paper" />
      <path d="M21 29h26M21 40h32" data-c="line-thin" opacity=".55" />
      <path className="mo-ww-line" pathLength={1} d="M21 51h32" data-c="main-stroke" strokeWidth="3.2" />
      <g className="mo-ww-pen">
        <g transform="rotate(32 42 42)">
          <rect x="38" y="15" width="7.5" height="24" rx="2.5" data-c="deep" />
          <rect x="37.5" y="37" width="8.5" height="3.2" rx="1" data-c="gold" />
          <path d="M38 40.2h7.5l-3.8 10Z" data-c="main" />
          <circle cx="41.7" cy="49.5" r="1.3" data-c="deep" />
        </g>
      </g>
    </g>
  ),
  sending: () => (
    <g className="mo-w-send">
      <path d="M12 56C26 54 34 38 42 28" data-c="dash-accent" />
      <g className="mo-ws-plane" style={{ transformOrigin: '40px 40px' }}>
        <path d="M18 42l44-16-14 38-8-14Z" data-c="main" />
        <path d="M62 26L40 50l-4-8Z" data-c="deep" opacity=".55" />
      </g>
    </g>
  ),
  uploading: (_uid, progress) => {
    const known = typeof progress === 'number' && Number.isFinite(progress)
    const p = known ? Math.max(0, Math.min(1, progress)) : 0
    const circ = 157.1
    return (
      <g className="mo-w-upload" data-indet={known ? undefined : ''}>
        <circle cx="40" cy="40" r="25" data-c="tint-stroke" strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r="25"
          className={known ? 'mo-wu-arc' : 'mo-wu-arc mo-wu-spin'}
          transform="rotate(-90 40 40)"
          strokeDasharray={circ}
          strokeDashoffset={known ? Math.round(circ * (1 - p) * 10) / 10 : 107}
          data-c="main-stroke"
          strokeWidth="6"
        />
        <g className="mo-wu-arrow">
          <path d="M40 50V31M32 39l8-8 8 8" data-c="deep-stroke" strokeWidth="3.8" />
        </g>
      </g>
    )
  },
  recording: () => (
    <g className="mo-w-rec">
      {[20, 30, 40, 50, 60].map((x, i) => (
        <rect
          key={x}
          x={x - 3}
          y={i === 2 ? 20 : i === 1 || i === 3 ? 26 : 32}
          width="6"
          height={i === 2 ? 40 : i === 1 || i === 3 ? 28 : 16}
          rx="3"
          className={`mo-wr mo-wr-${i}`}
          style={{ transformOrigin: `${x}px 40px` }}
          data-c={i === 2 ? 'crit' : 'main'}
        />
      ))}
    </g>
  ),
  connecting: () => (
    <g className="mo-w-conn">
      <path d="M24 40h32" data-c="dash" strokeWidth="2.5" />
      <circle cx="40" cy="40" r="3.8" className="mo-wc-dot" data-c="gold" />
      <circle cx="20" cy="40" r="10" data-c="paper" />
      <circle cx="20" cy="40" r="6" data-c="main" className="mo-wc-a" style={{ transformOrigin: '20px 40px' }} />
      <circle cx="60" cy="40" r="10" data-c="paper" />
      <circle cx="60" cy="40" r="6" data-c="soft" className="mo-wc-b" style={{ transformOrigin: '60px 40px' }} />
    </g>
  ),
  'counting-money': () => (
    <g className="mo-w-money">
      <rect x="14" y="42" width="44" height="22" rx="4" data-c="deep" />
      <rect x="16" y="37" width="44" height="22" rx="4" data-c="main" className="mo-wm-1" />
      <rect x="18" y="32" width="44" height="22" rx="4" data-c="paper" className="mo-wm-2" />
      <circle cx="40" cy="43" r="5" data-c="soft" className="mo-wm-2" />
      <circle cx="58" cy="28" r="11" data-c="gold-deep" className="mo-wm-coin" style={{ transformOrigin: '58px 28px' }} />
      <circle cx="57" cy="27" r="10" data-c="gold" className="mo-wm-coin" style={{ transformOrigin: '57px 27px' }} />
      <path d="M57 22.5v9M53.5 27h7" data-c="on-gold" strokeWidth="2.2" className="mo-wm-coin" style={{ transformOrigin: '57px 27px' }} />
    </g>
  ),
}
