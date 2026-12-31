// origin: siso build
// Table of 24 scenery drawings at 480x300. Each builds far, mid, and near layers over a soft ground that fades into air.
import type { ReactNode } from 'react'
import type { SceneryName } from './scenery.ts'

export type SceneryDraw = (p: string) => ReactNode

const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x + r * 0.25} ${y - r * 0.25} ${x + r} ${y}Q${x + r * 0.25} ${y + r * 0.25} ${x} ${y + r}Q${x - r * 0.25} ${y + r * 0.25} ${x - r} ${y}Q${x - r * 0.25} ${y - r * 0.25} ${x} ${y - r}Z`

const softGround = (p: string, cx = 240, cy = 250, rx = 212, ry = 30) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${p}-ground)`} />
)

const skyWash = (p: string, cx = 216, cy = 124, rx = 200, ry = 104) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${p}-sky)`} />
)

const plant = (x: number, y: number, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="4" cy="2" rx="14" ry="4" data-c="cast" />
    <path d="M-9 -20h18l-2.5 21a2 2 0 0 1-2 1.8h-9a2 2 0 0 1-2-1.8Z" data-c="paper-edge" />
    <rect x="-11" y="-23" width="22" height="5" rx="2.5" data-c="mist" />
    <path d="M0 -23c-1-12 -10-16 -14-24c8 1 14 7 15 17Z" data-c="soft" />
    <path d="M1 -23c3-14 11-18 17-22c-2 9-8 16-16 20Z" data-c="main" />
    <path d="M0 -23c-2-17 -3-25 1-31c5 6 5 17 0 28Z" data-c="deep" />
  </g>
)

const mug = (x: number, y: number, s = 1, steam = false) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {steam && (
      <g>
        <path d="M-5 -25c0-4 3-5 3-9s-3-5-3-9" data-s="steam" className="sc-m-steam-1" />
        <path d="M2 -27c0-4 3-5 3-9s-3-5-3-9" data-s="steam" className="sc-m-steam-2" />
        <path d="M8 -24c0-3 2.5-4.5 2.5-8s-2.5-4.5-2.5-8" data-s="steam" className="sc-m-steam-3" />
      </g>
    )}
    <path d="M10 -15h4a4.5 4.5 0 0 1 0 9h-4" data-s="deep" strokeWidth="2.6" fill="none" />
    <rect x="-10" y="-20" width="20" height="20" rx="4" data-c="paper-edge" />
    <path d="M-10 -9h20v5a4 4 0 0 1-4 4h-12a4 4 0 0 1-4-4Z" data-c="gold-soft" />
    <ellipse cx="0" cy="-19" rx="8" ry="2.2" data-c="deep" />
  </g>
)

const cloud = (x: number, y: number, s = 1) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M-36 10a12 12 0 0 1 2-23.8a18 18 0 0 1 34-4a13 13 0 0 1 18 12a11 11 0 0 1-4 15.8Z"
    data-c="tint"
  />
)

const parcel = (x: number, y: number, w: number, h: number, tone: 'main' | 'soft' | 'mist' | 'gold-soft' = 'soft') => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="0" y="0" width={w} height={h} rx="3" data-c={tone} />
    <rect x={w * 0.38} y="0" width={w * 0.24} height={Math.min(h * 0.42, 14)} rx="1" data-c="gold" opacity=".88" />
    <path d={`M${w * 0.16} ${h - 8}h${w * 0.32}`} data-s="line" strokeWidth="1.6" opacity=".6" />
  </g>
)

// 1. Welcome: corner shop front whose shutter rolls up
const welcome: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 128, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <clipPath id={`${p}-shutter-clip`}>
      <rect x="148" y="128" width="112" height="106" rx="3" />
    </clipPath>
    <g data-l="far">
      {cloud(92, 62, 0.85)}
      {cloud(386, 56, 0.72)}
      <path d="M56 236V158a4 4 0 0 1 4-4h38v82Z" data-c="wash" />
      <path d="M68 170h10v14H68ZM68 196h10v14H68Z" data-c="tint" />
      <path d="M368 236V138a4 4 0 0 1 4-4h46a4 4 0 0 1 4 4v98Z" data-c="wash" />
      <path d="M380 152h12v14h-12ZM400 152h12v14h-12ZM380 178h12v14h-12ZM400 178h12v14h-12Z" data-c="tint" />
      <circle cx="102" cy="184" r="24" data-c="tint" />
      <circle cx="118" cy="194" r="17" data-c="mist" />
      <rect x="108" y="198" width="4" height="40" rx="2" data-c="soft" />
      <circle cx="386" cy="196" r="20" data-c="tint" />
      <rect x="384" y="206" width="4" height="32" rx="2" data-c="soft" />
    </g>
    <g data-l="mid">
      <path d="M98 242h290l18 14H82Z" data-c="tint" />
      <ellipse cx="264" cy="244" rx="126" ry="12" data-c="cast" />
      <path d="M344 92l26 12v138l-26 2Z" data-c="soft" />
      <rect x="128" y="88" width="216" height="156" rx="4" data-c="paper-edge" />
      <path d="M122 86a4 4 0 0 1 4-4h222l26 12v8l-26-10H122Z" data-c="deep" />
      <rect x="128" y="92" width="216" height="22" data-c="wash" />
      <rect x="184" y="64" width="104" height="24" rx="5" fill={`url(#${p}-deep)`} />
      <rect x="196" y="73" width="46" height="6" rx="3" data-c="on" opacity=".88" />
      <circle cx="268" cy="76" r="4" data-c="gold" />
      <rect x="148" y="128" width="112" height="106" rx="3" data-c="gold-soft" />
      <ellipse cx="204" cy="176" rx="64" ry="52" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
      <rect x="160" y="180" width="88" height="4" rx="2" data-c="deep" opacity=".6" />
      <rect x="168" y="158" width="18" height="22" rx="2.5" data-c="main" />
      <rect x="194" y="164" width="16" height="16" rx="2.5" data-c="badge" />
      <rect x="218" y="152" width="20" height="28" rx="3" data-c="gold" />
      <rect x="160" y="210" width="88" height="4" rx="2" data-c="deep" opacity=".5" />
      <rect x="172" y="194" width="22" height="16" rx="2.5" data-c="soft" />
      <rect x="206" y="190" width="26" height="20" rx="2.5" data-c="deep" />
      <path d="M158 128h24l-30 106h-4V138Z" data-c="sheen" opacity=".4" />
      <g className="sc-m-open">
        <path d="M236 140v10" data-s="deep" strokeWidth="1.2" />
        <rect x="226" y="150" width="20" height="12" rx="2.5" data-c="deep" />
        <path d="M231 156h10" data-s="gold" strokeWidth="2.2" />
      </g>
      <g clipPath={`url(#${p}-shutter-clip)`}>
        <g className="sc-m-shutter">
          <rect x="148" y="60" width="112" height="80" fill={`url(#${p}-soft)`} />
          {[70, 80, 90, 100, 110, 120, 130].map((y) => (
            <path key={y} d={`M150 ${y}h108`} data-s="line" opacity=".7" />
          ))}
          <rect x="148" y="135" width="112" height="7" rx="2" data-c="deep" />
          <rect x="192" y="137.5" width="24" height="2.4" rx="1.2" data-c="gold" />
        </g>
      </g>
      <rect x="148" y="128" width="112" height="106" rx="3" fill="none" stroke="var(--sc-deep)" strokeWidth="2" />
      <rect x="144" y="122" width="120" height="10" rx="3" data-c="deep" />
      <rect x="278" y="132" width="52" height="112" rx="3" fill={`url(#${p}-main)`} />
      <rect x="285" y="142" width="38" height="44" rx="2.5" data-c="gold-soft" />
      <path d="M291 142h12l-10 44h-8v-38Z" data-c="sheen" opacity=".45" />
      <circle cx="319" cy="198" r="3.4" data-c="gold" />
      <rect x="272" y="241" width="64" height="6" rx="2" data-c="mist" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const x0 = 136 + i * 28.5
        const x1 = 122 + i * 32.5
        return (
          <path
            key={i}
            d={`M${x0} 102h28.5l${x1 + 32.5 - x0 - 28.5} 22v6a16.25 11 0 0 1-32.5 0v-6Z`}
            data-c={i % 2 === 0 ? 'main' : 'paper'}
          />
        )
      })}
      <path d="M136 102h200" data-s="deep" strokeWidth="2" />
    </g>
    <g data-l="near">
      <path d="M84 252V118a12 12 0 0 1 12-12h14" data-s="deep" strokeWidth="3.2" />
      <path d="M102 106h16l-3 10h-10Z" data-c="deep" />
      <circle cx="110" cy="119" r="5" data-c="gold" />
      <circle cx="110" cy="124" r="24" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
      <rect x="78" y="246" width="12" height="8" rx="3" data-c="deep" />
      <path d="M276 249h58l6 9h-70Z" data-c="soft" />
      <path d="M286 253h38" data-s="on" strokeWidth="1.6" opacity=".6" />
      {plant(372, 248, 1.05)}
      <g transform="translate(114 252)">
        <ellipse cx="10" cy="2" rx="18" ry="4" data-c="cast" />
        <path d="M0 -30l18 2l5 28h-19Z" data-c="deep" />
        <path d="M4 -24l11 1.2l3 18h-12Z" data-c="paper" />
        <path d="M7 -17h7M8 -12h5" data-s="line" strokeWidth="1.6" />
      </g>
    </g>
  </>
)

// 2. First sale: boutique counter with receipt printing and coin landing cleanly beside till
const firstSale: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 124, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <path d="M126 226V116a114 96 0 0 1 228 0v110Z" data-c="wash" />
      <path d="M162 226V124a78 66 0 0 1 156 0v102Z" data-c="tint" opacity=".7" />
      <rect x="64" y="114" width="68" height="5" rx="2.5" data-c="mist" />
      <rect x="74" y="88" width="14" height="26" rx="2" data-c="soft" />
      <rect x="94" y="96" width="12" height="18" rx="2" data-c="tint" />
      <rect x="112" y="84" width="12" height="30" rx="2" data-c="gold-soft" />
      <rect x="64" y="156" width="68" height="5" rx="2.5" data-c="mist" />
      <rect x="78" y="136" width="20" height="20" rx="3" data-c="badge" opacity=".85" />
      <path d={star(268, 66, 9)} data-c="gold" className="sc-m-pop" />
      <path d={star(164, 90, 6)} data-c="gold" className="sc-m-pop-2" />
      <path d={star(318, 92, 5.5)} data-c="gold-soft" className="sc-m-pop-2" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="244" rx="164" ry="16" data-c="cast" />
      <rect x="92" y="196" width="296" height="48" rx="6" fill={`url(#${p}-soft)`} />
      {[112, 128, 144, 160, 176, 192, 208, 224, 240, 256, 272, 288, 304, 320, 336, 352, 368].map((x) => (
        <path key={x} d={`M${x} 202v36`} data-s="line-soft" opacity=".7" />
      ))}
      <rect x="82" y="186" width="316" height="14" rx="4" fill={`url(#${p}-deep)`} />
      <rect x="82" y="186" width="316" height="4" rx="2" data-c="sheen" opacity=".22" />
      <g className="sc-m-receipt">
        <path d="M234 142V68l6 4l6-4l6 4l6-4l6 4l6-4v74Z" data-c="paper-edge" />
        <path d="M242 84h20M242 94h14M242 104h18M242 114h10" data-s="line" strokeWidth="2" />
        <path d="M242 125h20" data-s="gold" strokeWidth="2.4" />
      </g>
      <rect x="164" y="114" width="66" height="42" rx="6" fill={`url(#${p}-deep)`} />
      <rect x="170" y="120" width="54" height="30" rx="3" data-c="paper" />
      <path d="M178 135l8 8l18-16" data-s="ok" strokeWidth="3.5" className="sc-m-draw" pathLength={1} />
      <rect x="189" y="156" width="16" height="12" rx="2" data-c="deep" />
      <path d="M158 166h122a6 6 0 0 1 6 6v14H152v-14a6 6 0 0 1 6-6Z" fill={`url(#${p}-main)`} />
      <rect x="232" y="140" width="40" height="26" rx="4" data-c="deep" />
      <rect x="236" y="143" width="32" height="4" rx="2" data-c="dark" />
      <rect x="200" y="176" width="34" height="3.5" rx="1.7" data-c="on" opacity=".72" />
      <g transform="translate(314 186)">
        <path d="M12 -52v-14a14 14 0 0 1 28 0v14" fill="none" stroke="var(--sc-deep)" strokeWidth="4" strokeLinecap="round" />
        <path d="M0 -54h52l6 54h-64Z" fill={`url(#${p}-main)`} />
        <path d="M0 -54h18l-8 54H-6Z" data-c="sheen" opacity=".18" />
        <circle cx="26" cy="-24" r="10" data-c="gold" />
        <path d="M21 -24l3.5 3.5l6.5-7" data-s="on" strokeWidth="2.4" />
      </g>
      <g transform="translate(124 186)">
        <rect x="-18" y="-5" width="36" height="5" rx="2.5" data-c="deep" />
        <path d="M-15 -5a15 15 0 0 1 30 0Z" fill={`url(#${p}-gold-solid)`} />
        <path d="M-9 -12a9 9 0 0 1 7-6" data-s="on" strokeWidth="2" opacity=".6" />
        <rect x="-4" y="-23" width="8" height="4" rx="2" data-c="deep" />
      </g>
      <g className="sc-m-coin">
        <circle cx="292" cy="170" r="16" fill={`url(#${p}-gold-solid)`} />
        <circle cx="292" cy="170" r="11" fill="none" stroke="var(--sc-on)" strokeWidth="2" opacity=".72" />
        <path d="M292 164v12" data-s="on" strokeWidth="2.4" />
      </g>
    </g>
    <g data-l="near">
      {plant(82, 250, 0.92)}
      {plant(402, 252, 0.72)}
    </g>
  </>
)

// 3. All done for today: checklist with check drawing itself, closed ledger, resting glasses, steaming mug
const allDone: SceneryDraw = (p) => (
  <>
    {skyWash(p, 240, 118, 198, 102)}
    {softGround(p, 240, 250, 210, 30)}
    <g data-l="far">
      <circle cx="316" cy="96" r="34" fill={`url(#${p}-gold-glow)`} opacity=".78" />
      <circle cx="316" cy="96" r="20" data-c="gold" opacity=".88" />
      <path d="M58 214c48-44 114-48 168-14c44-28 112-34 196 14Z" data-c="wash" />
      <path d="M96 220c46-26 98-20 144 0c54-22 110-16 148 0Z" data-c="tint" opacity=".75" />
      {cloud(112, 72, 0.8)}
      <path d={star(188, 62, 7)} data-c="gold" className="sc-m-pop" />
      <path d={star(364, 68, 5)} data-c="gold-soft" className="sc-m-pop-2" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="244" rx="164" ry="16" data-c="cast" />
      <rect x="82" y="210" width="316" height="14" rx="4" fill={`url(#${p}-soft)`} />
      <rect x="114" y="224" width="10" height="28" rx="3" data-c="deep" />
      <rect x="356" y="224" width="10" height="28" rx="3" data-c="deep" />
      <g transform="translate(106 210)">
        <rect x="0" y="-14" width="76" height="14" rx="3" fill={`url(#${p}-deep)`} />
        <rect x="8" y="-11" width="62" height="3" rx="1.5" data-c="paper" opacity=".72" />
        <rect x="52" y="-14" width="7" height="18" rx="1.5" data-c="gold" />
      </g>
      <g transform="translate(144 191)">
        <circle cx="-11" cy="0" r="6.5" fill="none" stroke="var(--sc-deep)" strokeWidth="2.2" />
        <circle cx="11" cy="0" r="6.5" fill="none" stroke="var(--sc-deep)" strokeWidth="2.2" />
        <path d="M-4.5 0h9" data-s="deep" strokeWidth="2" />
      </g>
      <g transform="translate(232 210)">
        <rect x="-56" y="-108" width="112" height="106" rx="10" data-c="paper-edge" />
        <rect x="-28" y="-117" width="56" height="16" rx="5" fill={`url(#${p}-deep)`} />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(-38 ${-80 + i * 24})`}>
            <rect x="0" y="0" width="14" height="14" rx="4" data-c={i === 2 ? 'ok-soft' : 'tint'} />
            <path d="M3.5 7l2.5 2.5l5-5.5" data-s="ok" strokeWidth="2.2" />
            <path d={`M24 7h${i === 1 ? 48 : 38}`} data-s="line" strokeWidth="2.6" />
          </g>
        ))}
        <g className="sc-m-pop">
          <circle cx="54" cy="-24" r="24" fill={`url(#${p}-main)`} />
          <path d="M43 -24l7.5 7.5l14.5-15.5" data-s="on" strokeWidth="4.2" className="sc-m-draw" pathLength={1} />
        </g>
      </g>
      {mug(344, 210, 1.05, true)}
    </g>
    <g data-l="near">
      {plant(84, 252, 0.96)}
      {plant(402, 252, 0.8)}
    </g>
  </>
)

// Helper: point on quadratic Bezier curve so bunting flags hang directly on the string.
const quadPt = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, t: number): [number, number] => {
  const u = 1 - t
  return [
    Math.round((u * u * x0 + 2 * u * t * cx + t * t * x1) * 10) / 10,
    Math.round((u * u * y0 + 2 * u * t * cy + t * t * y1) * 10) / 10,
  ]
}

// 4. Evening close: quiet corner shop at twilight with warm lantern settling on
const eveningClose: SceneryDraw = (p) => (
  <>
    {skyWash(p, 240, 122, 200, 106)}
    {softGround(p, 240, 252, 214, 28)}
    <mask id={`${p}-eve-moon`}>
      <rect x="320" y="50" width="60" height="60" fill="white" />
      <circle cx="356" cy="70" r="15" fill="black" />
    </mask>
    <g data-l="far">
      <circle cx="348" cy="76" r="18" data-c="gold-soft" opacity=".95" mask={`url(#${p}-eve-moon)`} />
      <path d={star(128, 86, 4.5)} data-c="gold" className="sc-m-twinkle" />
      <path d={star(290, 62, 3.5)} data-c="gold-soft" />
      <path d={star(178, 56, 3)} data-c="gold-soft" className="sc-m-twinkle" />
      <path d="M58 232c46-32 108-28 168-10c54-26 122-26 198 10Z" data-c="wash" />
      <path d="M62 232v-54h46v54ZM378 232v-64h44v64Z" data-c="tint" />
      <rect x="74" y="192" width="10" height="12" rx="1.5" data-c="gold-soft" opacity=".8" className="sc-m-lamp" />
      <rect x="394" y="184" width="10" height="12" rx="1.5" data-c="gold-soft" opacity=".7" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="246" rx="156" ry="13" data-c="cast" />
      <path d="M332 106l24 10v128l-24 2Z" data-c="dark" />
      <rect x="136" y="102" width="196" height="142" rx="4" fill={`url(#${p}-deep)`} />
      <rect x="132" y="96" width="204" height="12" rx="4" data-c="dark" />
      <rect x="156" y="128" width="96" height="82" rx="4" data-c="dark" />
      <rect x="162" y="134" width="84" height="70" rx="2.5" data-c="gold-soft" opacity=".78" className="sc-m-lamp" />
      <ellipse cx="204" cy="176" rx="64" ry="44" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
      <rect x="180" y="160" width="20" height="14" rx="2.5" data-c="deep" />
      <rect x="210" y="154" width="18" height="20" rx="2.5" data-c="gold" opacity=".85" />
      <path d="M168 134h16l-18 70h-4v-66Z" data-c="sheen" opacity=".28" />
      <rect x="268" y="132" width="46" height="112" rx="3" data-c="dark" />
      <rect x="275" y="142" width="32" height="36" rx="2.5" data-c="gold-soft" opacity=".72" className="sc-m-lamp" />
      <circle cx="305" cy="194" r="3" data-c="gold" />
      {/* Closed pendant sign */}
      <path d="M204 134v12" data-s="deep" strokeWidth="1.3" />
      <rect x="188" y="146" width="32" height="12" rx="3" data-c="deep" />
      <path d="M196 152h16" data-s="gold" strokeWidth="2" />
      {/* Warm pavement reflection */}
      <ellipse cx="212" cy="248" rx="66" ry="9" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
      {/* Streetlamp */}
      <path d="M104 248V122a14 14 0 0 1 14-14h10" data-s="deep" strokeWidth="3.5" />
      <path d="M120 108h18l-4 11h-10Z" data-c="dark" />
      <circle cx="129" cy="122" r="5" data-c="gold" />
      <circle cx="129" cy="128" r="30" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
    </g>
    <g data-l="near">
      <rect x="92" y="232" width="18" height="18" rx="3" data-c="soft" />
      {plant(372, 248, 0.94)}
    </g>
  </>
)

// 5. Payday: envelope rising open with wax seal & stacked coins
const payday: SceneryDraw = (p) => (
  <>
    {skyWash(p, 212, 120, 196, 102)}
    {softGround(p, 240, 250, 210, 30)}
    <g data-l="far">
      <circle cx="116" cy="96" r="24" data-c="gold-soft" opacity=".7" />
      <rect x="296" y="74" width="76" height="82" rx="6" data-c="tint" />
      <rect x="296" y="74" width="76" height="18" rx="6" data-c="soft" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={308 + (i % 3) * 18} y={106 + Math.floor(i / 3) * 20} width="12" height="12" rx="2.5" data-c={i === 4 ? 'gold' : 'paper'} opacity=".85" />
      ))}
      <path d={star(174, 72, 7.5)} data-c="gold" className="sc-m-pop" />
      <path d={star(268, 62, 5.5)} data-c="gold-soft" className="sc-m-pop-2" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="244" rx="156" ry="15" data-c="cast" />
      <rect x="82" y="212" width="316" height="14" rx="4" fill={`url(#${p}-soft)`} />
      <rect x="112" y="226" width="10" height="26" rx="3" data-c="deep" />
      <rect x="358" y="226" width="10" height="26" rx="3" data-c="deep" />
      {/* Envelope back */}
      <g transform="translate(154 128)">
        <path d="M0 32l78-44l78 44v54a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8Z" fill={`url(#${p}-deep)`} />
        {/* Rising pay slip */}
        <g className="sc-m-lift">
          <rect x="18" y="-34" width="120" height="96" rx="6" data-c="paper-edge" />
          <path d="M34 -14h46M34 -2h86M34 10h68" data-s="line" strokeWidth="2.2" />
          <rect x="34" y="24" width="54" height="14" rx="3" data-c="ok-soft" />
          <path d="M42 31h32" data-s="ok" strokeWidth="2.6" />
        </g>
        {/* Envelope front pocket */}
        <path d="M0 32l78 42l78-42v54a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8Z" fill={`url(#${p}-main)`} />
        <path d="M0 32l58 32L6 92a8 8 0 0 1-6-6Z" data-c="sheen" opacity=".14" />
        {/* Gold wax seal */}
        <g className="sc-m-pop">
          <circle cx="78" cy="64" r="16" fill={`url(#${p}-gold-solid)`} />
          <path d="M72 64l4 4l8-8" data-s="on" strokeWidth="2.8" />
        </g>
      </g>
      {/* Stacked gold coins right */}
      <g transform="translate(342 212)">
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(0 ${-i * 8})`}>
            <rect x="-18" y="-7" width="36" height="8" rx="3" fill={`url(#${p}-gold-solid)`} />
            <ellipse cx="0" cy="-7" rx="18" ry="4" data-c="gold-soft" />
          </g>
        ))}
        <g transform="translate(26 0)">
          {[0, 1].map((i) => (
            <g key={i} transform={`translate(0 ${-i * 8})`}>
              <rect x="-14" y="-7" width="28" height="8" rx="3" fill={`url(#${p}-gold-solid)`} />
              <ellipse cx="0" cy="-7" rx="14" ry="3.5" data-c="gold-soft" />
            </g>
          ))}
        </g>
      </g>
      {/* Fountain pen left */}
      <path d="M98 206l28-14l4 8l-28 14Z" data-c="deep" />
      <path d="M126 192l10-2l-6 10Z" data-c="gold" />
    </g>
    <g data-l="near">
      {plant(82, 250, 0.88)}
    </g>
  </>
)

// 6. Out for delivery: delivery van rolling in along soft street curve
const outForDelivery: SceneryDraw = (p) => (
  <>
    {skyWash(p, 212, 114, 198, 96)}
    {softGround(p, 240, 244, 218, 28)}
    <g data-l="far">
      <circle cx="96" cy="86" r="22" data-c="gold-soft" opacity=".82" />
      {cloud(214, 62, 0.78)}
      {cloud(366, 74, 0.65)}
      <path d="M42 216c52-42 110-38 158-12c48-34 114-44 176-12c24 12 48 16 62 24Z" data-c="wash" />
      <rect x="66" y="164" width="54" height="52" rx="3" data-c="tint" />
      <rect x="132" y="150" width="44" height="66" rx="3" data-c="mist" opacity=".7" />
      <path d="M190 216v-44l24-12l24 12v44Z" data-c="tint" />
      <rect x="304" y="154" width="66" height="62" rx="3" data-c="tint" />
      <rect x="382" y="170" width="42" height="46" rx="3" data-c="wash" />
      <rect x="316" y="168" width="12" height="14" rx="2" data-c="badge" opacity=".7" />
      <rect x="336" y="168" width="12" height="14" rx="2" data-c="badge" opacity=".7" />
      <rect x="80" y="178" width="12" height="14" rx="2" data-c="badge" opacity=".65" />
      <circle cx="272" cy="186" r="22" data-c="tint" />
      <circle cx="288" cy="192" r="14" data-c="mist" opacity=".75" />
      <rect x="275" y="196" width="4" height="22" rx="2" data-c="soft" />
    </g>
    <g data-l="mid">
      <path d="M36 226c116-14 286-14 408 0c-12 24-66 36-204 36c-138 0-192-12-204-36Z" data-c="tint" />
      <path d="M58 232c112-10 252-10 364 0" data-s="dash" strokeWidth="2.4" />
      <g className="sc-m-speed">
        <path d="M68 158h36M54 176h46M76 194h28" data-s="soft" strokeWidth="2.6" strokeDasharray="10 6" />
      </g>
      <g className="sc-m-van">
        <ellipse cx="236" cy="226" rx="112" ry="12" data-c="cast" />
        <path d="M332 182l70 -10v32l-70 -10Z" fill={`url(#${p}-gold-beam)`} opacity=".72" />
        <rect x="122" y="114" width="144" height="100" rx="10" fill={`url(#${p}-main)`} />
        <rect x="122" y="114" width="144" height="18" rx="10" data-c="sheen" opacity=".18" />
        <path d="M122 184h144v10H122Z" data-c="deep" opacity=".28" />
        <rect x="166" y="136" width="54" height="44" rx="5" data-c="mist" />
        <path d="M166 150h54" data-s="line-soft" />
        <path d="M186 136h14v18l-7-4l-7 4Z" data-c="gold" />
        <path d="M266 136h38a10 10 0 0 1 8.4 4.6l21 31.4a12 12 0 0 1 2 6.6V208a6 6 0 0 1-6 6H266Z" fill={`url(#${p}-soft)`} />
        <path d="M276 146h24a4 4 0 0 1 3.4 1.8l16 24.2H276Z" data-c="paper" />
        <path d="M276 146h12l-6 26h-6Z" data-c="sheen" opacity=".45" />
        <path d="M272 174v34" data-s="line" opacity=".6" />
        <rect x="278" y="182" width="10" height="3.5" rx="1.7" data-c="deep" />
        <rect x="328" y="198" width="12" height="12" rx="4" data-c="deep" />
        <rect x="327" y="182" width="7" height="10" rx="2.5" data-c="gold" />
        <path d="M150 114v-6h68v6" data-s="deep" strokeWidth="2.4" />
        <rect x="166" y="96" width="26" height="16" rx="2.5" data-c="gold-soft" />
        <path d="M177 96h4v16h-4Z" data-c="gold" />
        <rect x="120" y="184" width="5" height="16" rx="2" data-c="gold-deep" />
        {[168, 298].map((wx) => (
          <g key={wx}>
            <circle cx={wx} cy="216" r="22" data-c="paper" />
            <circle cx={wx} cy="216" r="18" fill={`url(#${p}-deep)`} />
            <circle cx={wx} cy="216" r="8" data-c="mist" />
            <circle cx={wx} cy="216" r="3" data-c="deep" />
          </g>
        ))}
      </g>
    </g>
    <g data-l="near">
      <g transform="translate(398 232)">
        <ellipse cx="0" cy="4" rx="12" ry="3.5" data-c="cast" />
        <rect x="-4" y="-32" width="8" height="34" rx="3" data-c="deep" />
        <rect x="-12" y="-44" width="24" height="15" rx="4" data-c="gold" />
        <path d="M-5 -36.5l3.5 3.5l7-7" data-s="on" strokeWidth="2.6" />
      </g>
      <path d="M48 250c2-18 14-26 24-30c-4 14-12 24-22 30Z" data-c="soft" />
      <path d="M62 252c6-14 14-18 22-20c-4 10-10 16-20 20Z" data-c="mist" />
    </g>
  </>
)

// 7. Goods arriving: open loading bay with taped parcels gliding in on rollers
const goodsArriving: SceneryDraw = (p) => (
  <>
    {skyWash(p, 210, 118, 196, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <path d="M104 228V92a136 80 0 0 1 272 0v136Z" data-c="wash" />
      <rect x="132" y="102" width="216" height="126" rx="4" data-c="tint" />
      <rect x="148" y="114" width="184" height="18" rx="3" data-c="soft" />
      {[124, 134, 144].map((y) => (
        <path key={y} d={`M136 ${y}h208`} data-s="line-soft" opacity=".55" />
      ))}
      <path d="M240 66v24" data-s="deep" strokeWidth="3" />
      <path d="M222 90h36l6 10h-48Z" data-c="deep" />
      <path d="M220 100l-42 126h124l-42-126Z" fill={`url(#${p}-gold-beam)`} opacity=".68" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="244" rx="164" ry="15" data-c="cast" />
      {/* Roller track */}
      <rect x="74" y="218" width="268" height="12" rx="4" fill={`url(#${p}-deep)`} />
      {[96, 122, 148, 174, 200, 226, 252, 278, 304, 326].map((x) => (
        <circle key={x} cx={x} cy="224" r="3.2" data-c="mist" />
      ))}
      <rect x="108" y="230" width="10" height="18" rx="3" data-c="deep" />
      <rect x="294" y="230" width="10" height="18" rx="3" data-c="deep" />
      {/* Incoming parcels */}
      <g className="sc-m-slide">
        {parcel(118, 170, 56, 48, 'main')}
        {parcel(132, 136, 42, 34, 'soft')}
        {parcel(186, 160, 62, 58, 'gold-soft')}
        {parcel(256, 178, 48, 40, 'mist')}
      </g>
      {/* Pallet & side dock clipboard */}
      <g transform="translate(344 210)">
        <rect x="0" y="-66" width="46" height="60" rx="5" data-c="paper-edge" />
        <rect x="12" y="-72" width="22" height="10" rx="3" data-c="deep" />
        {[0, 1, 2].map((i) => (
          <path key={i} d={`M10 ${-48 + i * 14}h26`} data-s="line" strokeWidth="2" />
        ))}
        <circle cx="38" cy="-16" r="10" data-c="ok" />
        <path d="M33.5 -16l3 3l5.5-6" data-s="on" strokeWidth="2.2" />
      </g>
    </g>
    <g data-l="near">
      <rect x="64" y="206" width="12" height="44" rx="4" data-c="gold" />
      <rect x="64" y="220" width="12" height="7" data-c="deep" opacity=".6" />
      {plant(402, 248, 0.85)}
    </g>
  </>
)

// 8. Stock room: ordered shelving bays, parcels, rolling ladder, highlighted crate settling
const stockRoom: SceneryDraw = (p) => (
  <>
    {skyWash(p, 218, 118, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <rect x="86" y="70" width="308" height="24" rx="4" data-c="wash" />
      <rect x="164" y="76" width="152" height="10" rx="3" data-c="gold-soft" opacity=".78" />
      <path d="M164 86l-52 152h256l-52-152Z" fill={`url(#${p}-shaft)`} opacity=".48" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="248" rx="164" ry="14" data-c="cast" />
      {/* Left shelving bay */}
      <g transform="translate(88 94)">
        <rect x="0" y="0" width="6" height="150" rx="2" data-c="deep" />
        <rect x="116" y="0" width="6" height="150" rx="2" data-c="deep" />
        {[42, 86, 130].map((y) => (
          <rect key={y} x="0" y={y} width="122" height="6" rx="2" fill={`url(#${p}-deep)`} />
        ))}
        {parcel(14, 14, 36, 28, 'soft')}
        {parcel(58, 18, 28, 24, 'mist')}
        {parcel(90, 12, 22, 30, 'main')}
        {parcel(14, 58, 44, 28, 'main')}
        <g className="sc-m-lift">{parcel(68, 52, 42, 34, 'gold-soft')}</g>
        {parcel(14, 98, 32, 32, 'mist')}
        {parcel(54, 102, 54, 28, 'soft')}
      </g>
      {/* Right shelving bay */}
      <g transform="translate(270 94)">
        <rect x="0" y="0" width="6" height="150" rx="2" data-c="deep" />
        <rect x="116" y="0" width="6" height="150" rx="2" data-c="deep" />
        {[42, 86, 130].map((y) => (
          <rect key={y} x="0" y={y} width="122" height="6" rx="2" fill={`url(#${p}-deep)`} />
        ))}
        {parcel(14, 12, 40, 30, 'main')}
        {parcel(64, 18, 46, 24, 'soft')}
        {parcel(16, 62, 30, 24, 'mist')}
        {parcel(54, 54, 36, 32, 'soft')}
        {parcel(14, 96, 48, 34, 'gold-soft')}
        {parcel(70, 104, 38, 26, 'main')}
      </g>
      {/* Rolling step ladder */}
      <g transform="translate(226 112)">
        <path d="M0 132l18-132M34 132l-4-132" data-s="deep" strokeWidth="3.6" />
        {[24, 48, 72, 96, 118].map((y) => (
          <path key={y} d={`M${16 - y * 0.12} ${y}h22`} data-s="gold" strokeWidth="2.8" />
        ))}
        <circle cx="0" cy="134" r="5" data-c="deep" />
        <circle cx="34" cy="134" r="5" data-c="deep" />
      </g>
    </g>
    <g data-l="near">
      <g transform="translate(106 250)">{parcel(0, -28, 48, 28, 'soft')}</g>
      {plant(402, 250, 0.8)}
    </g>
  </>
)

// 9. Workshop bench: pegboard tools, clamped workblock, swing-arm lamp shining warm
const workshopBench: SceneryDraw = (p) => (
  <>
    {skyWash(p, 210, 116, 196, 102)}
    {softGround(p, 240, 252, 214, 30)}
    <g data-l="far">
      <rect x="86" y="72" width="308" height="114" rx="8" data-c="wash" stroke="var(--sc-line-soft)" strokeWidth="1.5" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => (
        <circle key={c} cx={112 + c * 36} cy={90} r="2.2" data-c="mist" />
      ))}
      {/* Pegboard tools */}
      <path d="M126 108v42M116 112h20" data-s="deep" strokeWidth="4" />
      <rect x="114" y="104" width="24" height="10" rx="3" data-c="main" />
      <path d="M168 106v44M162 114a8 8 0 1 1 12 0" data-s="soft" strokeWidth="4" />
      <path d="M210 106l32 38h-32Z" data-c="gold-soft" stroke="var(--sc-gold-deep)" strokeWidth="1.8" />
      <rect x="274" y="106" width="12" height="54" rx="3" data-c="soft" />
      <path d="M274 118h6M274 130h6M274 142h6" data-s="deep" strokeWidth="1.4" />
      <circle cx="332" cy="128" r="18" fill="none" stroke="var(--sc-main)" strokeWidth="4" />
      <circle cx="332" cy="128" r="8" fill="none" stroke="var(--sc-soft)" strokeWidth="3" />
    </g>
    <g data-l="mid">
      {/* Warm swing-arm lamp cone */}
      <g className="sc-m-lamp">
        <path d="M148 118l-56 96h166l-76-96Z" fill={`url(#${p}-gold-beam)`} />
        <ellipse cx="164" cy="196" rx="82" ry="20" fill={`url(#${p}-gold-glow)`} />
      </g>
      <ellipse cx="240" cy="248" rx="164" ry="14" data-c="cast" />
      <rect x="86" y="210" width="12" height="40" rx="3" data-c="deep" />
      <rect x="382" y="210" width="12" height="40" rx="3" data-c="deep" />
      <rect x="108" y="228" width="264" height="8" rx="2" data-c="mist" />
      <rect x="68" y="196" width="344" height="16" rx="4" fill={`url(#${p}-main)`} />
      <rect x="68" y="196" width="344" height="4" rx="2" data-c="sheen" opacity=".2" />
      {/* Bench lamp */}
      <path d="M92 196v-54l44-32" data-s="deep" strokeWidth="4.2" />
      <circle cx="92" cy="142" r="4.5" data-c="gold" />
      <path d="M128 96h28l14 22h-56Z" fill={`url(#${p}-deep)`} />
      <ellipse cx="142" cy="118" rx="22" ry="4" data-c="gold" className="sc-m-lamp" />
      {/* Clamped project block */}
      <rect x="164" y="176" width="84" height="20" rx="3" data-c="gold-soft" />
      <path d="M180 170v32M224 170v32" data-s="deep" strokeWidth="4" />
      {/* Calipers & blueprint */}
      <rect x="268" y="182" width="54" height="14" rx="2.5" data-c="paper-edge" />
      <path d="M276 189h38" data-s="line" strokeWidth="1.6" />
      {mug(358, 196, 0.92, true)}
    </g>
    <g data-l="near">
      <rect x="132" y="242" width="60" height="12" rx="4" data-c="soft" />
      <rect x="292" y="242" width="54" height="12" rx="4" data-c="deep" opacity=".82" />
    </g>
  </>
)

// 10. Market stall: scalloped striped canopy, crates of rounded goods, pendant bulb
const marketStall: SceneryDraw = (p) => (
  <>
    {skyWash(p, 212, 114, 198, 98)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      {cloud(112, 62, 0.72)}
      {cloud(366, 68, 0.7)}
      <path d="M62 228v-58l28-14l28 14v58ZM364 228v-64l28-16l28 16v64Z" data-c="wash" />
      {/* Bunting string behind */}
      <path d="M96 98q144 26 288 0" data-s="line-soft" />
      {[0.12, 0.23, 0.34, 0.66, 0.77, 0.88].map((t, i) => {
        const [x, y] = quadPt(96, 98, 240, 124, 384, 98, t)
        return <path key={t} d={`M${x - 7} ${y}h14l-7 13Z`} data-c={i % 2 ? 'gold-soft' : 'mist'} />
      })}
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="248" rx="158" ry="13" data-c="cast" />
      {/* Wooden posts */}
      <rect x="116" y="108" width="8" height="136" rx="3" data-c="deep" />
      <rect x="356" y="108" width="8" height="136" rx="3" data-c="deep" />
      {/* Back hanging pendant */}
      <path d="M240 124v22" data-s="deep" strokeWidth="1.8" />
      <circle cx="240" cy="150" r="24" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
      <circle cx="240" cy="148" r="6" data-c="gold" />
      {/* Canopy */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const x0 = 108 + i * 33
        const x1 = 96 + i * 36
        return (
          <path
            key={i}
            d={`M${x0} 84h33l${x1 + 36 - x0 - 33} 32v7a18 11 0 0 1-36 0v-7Z`}
            data-c={i % 2 === 0 ? 'main' : 'paper'}
          />
        )
      })}
      <path d="M108 84h264" data-s="deep" strokeWidth="2.4" />
      {/* Display crates */}
      <g transform="translate(134 192)">
        <rect x="0" y="0" width="60" height="18" rx="3" data-c="soft" />
        <circle cx="16" cy="-4" r="8" data-c="gold" />
        <circle cx="30" cy="-6" r="8" data-c="gold-soft" />
        <circle cx="44" cy="-4" r="8" data-c="gold" />
      </g>
      <g transform="translate(210 192)">
        <rect x="0" y="0" width="60" height="18" rx="3" data-c="soft" />
        <rect x="10" y="-16" width="14" height="16" rx="3" data-c="main" />
        <rect x="28" y="-20" width="14" height="20" rx="3" data-c="mist" />
        <rect x="44" y="-12" width="10" height="12" rx="2" data-c="gold-soft" />
      </g>
      <g transform="translate(286 192)">
        <rect x="0" y="0" width="60" height="18" rx="3" data-c="soft" />
        <ellipse cx="22" cy="-5" rx="13" ry="7" data-c="gold-soft" />
        <ellipse cx="40" cy="-7" rx="13" ry="7" data-c="gold" />
      </g>
      {/* Counter apron */}
      <rect x="104" y="206" width="272" height="12" rx="4" fill={`url(#${p}-deep)`} />
      <rect x="114" y="218" width="252" height="28" rx="4" fill={`url(#${p}-soft)`} />
      {[138, 162, 186, 210, 234, 258, 282, 306, 330, 354].map((x) => (
        <path key={x} d={`M${x} 222v20`} data-s="line-soft" />
      ))}
    </g>
    <g data-l="near">
      <g transform="translate(86 250)">
        <g className="sc-m-open">
          <path d="M0 -30l18 2l5 28h-19Z" data-c="deep" />
          <path d="M4 -24l11 1l3 18h-12Z" data-c="paper" />
          <path d="M7 -17h7M8 -12h5" data-s="line" strokeWidth="1.5" />
        </g>
      </g>
      {plant(392, 248, 0.9)}
    </g>
  </>
)

// 11. Reading room: tall arched sunlit window, bookcases, open folio with rising page & brass lamp
const readingRoom: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 118, 198, 104)}
    {softGround(p, 240, 252, 214, 30)}
    <g data-l="far">
      <path d="M168 218V96a72 56 0 0 1 144 0v122Z" data-c="wash" />
      <path d="M180 214V100a60 46 0 0 1 120 0v114Z" data-c="paper" />
      <path d="M180 128h120M240 54v160" data-s="line" opacity=".7" />
      <circle cx="220" cy="96" r="14" data-c="gold-soft" opacity=".72" />
      <path d="M180 100h120l84 144h-138Z" fill={`url(#${p}-shaft)`} opacity=".6" />
      <rect x="64" y="88" width="90" height="132" rx="4" data-c="tint" />
      {[120, 156, 192].map((y) => (
        <rect key={y} x="60" y={y} width="98" height="5" rx="2" data-c="soft" />
      ))}
      <rect x="72" y="96" width="10" height="24" rx="1.5" data-c="main" opacity=".7" />
      <rect x="85" y="102" width="12" height="18" rx="1.5" data-c="soft" />
      <rect x="102" y="94" width="10" height="26" rx="1.5" data-c="deep" opacity=".6" />
      <rect x="116" y="100" width="22" height="20" rx="2" data-c="gold-soft" />
      <rect x="74" y="132" width="16" height="24" rx="1.5" data-c="mist" />
      <rect x="94" y="136" width="10" height="20" rx="1.5" data-c="main" opacity=".6" />
      <rect x="128" y="134" width="14" height="22" rx="1.5" data-c="soft" />
      <rect x="326" y="88" width="90" height="132" rx="4" data-c="tint" />
      {[120, 156, 192].map((y) => (
        <rect key={y} x="322" y={y} width="98" height="5" rx="2" data-c="soft" />
      ))}
      <rect x="336" y="96" width="12" height="24" rx="1.5" data-c="soft" />
      <rect x="352" y="94" width="10" height="26" rx="1.5" data-c="main" opacity=".7" />
      <rect x="382" y="102" width="24" height="18" rx="2" data-c="mist" />
      <rect x="338" y="130" width="18" height="26" rx="1.5" data-c="gold-soft" />
      <rect x="362" y="136" width="12" height="20" rx="1.5" data-c="deep" opacity=".55" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="248" rx="164" ry="14" data-c="cast" />
      <rect x="108" y="216" width="12" height="36" rx="3" data-c="deep" />
      <rect x="360" y="216" width="12" height="36" rx="3" data-c="deep" />
      <rect x="92" y="204" width="296" height="14" rx="4" fill={`url(#${p}-deep)`} />
      <rect x="92" y="204" width="296" height="4" rx="2" data-c="sheen" opacity=".2" />
      <g transform="translate(118 204)">
        <rect x="0" y="-12" width="58" height="12" rx="2.5" data-c="main" />
        <rect x="4" y="-23" width="50" height="11" rx="2.5" data-c="soft" />
        <rect x="10" y="-33" width="38" height="10" rx="2.5" data-c="paper-edge" />
        <rect x="0" y="-9" width="8" height="6" rx="1" data-c="gold" />
      </g>
      <g transform="translate(240 204)">
        <path d="M-56 -2h56v-4c-14-14-36-18-56-12Z" data-c="paper-edge" />
        <path d="M0 -2h56v-16c-20-6-42-2-56 12Z" data-c="paper-edge" />
        <path d="M-46 -12h28M-46 -7h22M14 -12h28M14 -7h18" data-s="line" strokeWidth="1.4" />
        <g className="sc-m-lift">
          <rect x="-25" y="-82" width="56" height="62" rx="5" data-c="cast" opacity=".4" />
          <rect x="-28" y="-86" width="56" height="62" rx="4" data-c="paper-edge" />
          <path d="M-18 -70h36M-18 -61h26M-18 -52h32M-18 -43h22" data-s="line" strokeWidth="2" />
          <path d="M12 -86h10v28l-5-4l-5 4Z" data-c="gold" />
        </g>
      </g>
      <g transform="translate(336 204)">
        <ellipse cx="0" cy="-2" rx="16" ry="3.5" data-c="cast" />
        <rect x="-12" y="-7" width="24" height="6" rx="3" data-c="gold-deep" />
        <path d="M0 -7v-34" data-s="gold" strokeWidth="3.5" />
        <ellipse cx="0" cy="-42" rx="18" ry="11" fill={`url(#${p}-gold-glow)`} className="sc-m-lamp" />
        <path d="M-20 -38a20 12 0 0 1 40 0Z" fill={`url(#${p}-main)`} />
        <rect x="-14" y="-38" width="28" height="3" rx="1.5" data-c="gold" />
      </g>
    </g>
    <g data-l="near">
      <rect x="148" y="232" width="56" height="22" rx="8" data-c="deep" opacity=".82" />
      <rect x="276" y="232" width="56" height="22" rx="8" data-c="soft" opacity=".8" />
      {plant(84, 250, 0.85)}
    </g>
  </>
)

// 12. Team table from above: bird's-eye stadium table, laptops, notebooks, sliding sticky notes, steaming mugs
const teamTable: SceneryDraw = (p) => (
  <>
    {skyWash(p, 240, 146, 204, 108)}
    {softGround(p, 240, 152, 212, 114)}
    <g data-l="far">
      {/* Tucked chairs top and bottom */}
      {[156, 240, 324].map((x) => (
        <g key={x}>
          <rect x={x - 24} y="54" width="48" height="26" rx="12" data-c="soft" />
          <rect x={x - 24} y="220" width="48" height="26" rx="12" data-c="soft" />
        </g>
      ))}
      <rect x="76" y="126" width="26" height="48" rx="12" data-c="mist" />
      <rect x="378" y="126" width="26" height="48" rx="12" data-c="mist" />
    </g>
    <g data-l="mid">
      <rect x="108" y="84" width="268" height="140" rx="52" data-c="cast" />
      <rect x="104" y="76" width="272" height="142" rx="52" data-c="paper-edge" />
      <rect x="116" y="88" width="248" height="118" rx="44" data-c="wash" />
      {/* Center shared sketch sheet */}
      <rect x="190" y="114" width="100" height="66" rx="6" data-c="paper-edge" />
      <path d="M204 132h42M204 142h64M204 152h32M204 162h54" data-s="line" strokeWidth="1.8" />
      {/* Sticky notes sliding into place */}
      <g className="sc-m-slide">
        <rect x="252" y="118" width="26" height="24" rx="3" data-c="gold" transform="rotate(-6 265 130)" />
        <rect x="234" y="148" width="24" height="22" rx="3" data-c="soft" transform="rotate(5 246 159)" />
        <rect x="200" y="98" width="22" height="20" rx="3" data-c="gold-soft" transform="rotate(4 211 108)" />
      </g>
      {/* Angled laptops */}
      <g transform="translate(132 104) rotate(-14)">
        <rect x="0" y="0" width="44" height="30" rx="4" data-c="deep" />
        <rect x="4" y="4" width="36" height="20" rx="2" data-c="paper" />
      </g>
      <g transform="translate(304 162) rotate(12)">
        <rect x="0" y="0" width="44" height="30" rx="4" data-c="deep" />
        <rect x="4" y="4" width="36" height="20" rx="2" data-c="paper" />
      </g>
      {/* Open notebooks */}
      <g transform="translate(136 160) rotate(8)">
        <rect x="0" y="0" width="38" height="28" rx="3" data-c="main" />
        <path d="M19 0v28" data-s="on" strokeWidth="1.5" opacity=".7" />
      </g>
      <g transform="translate(304 100) rotate(-10)">
        <rect x="0" y="0" width="38" height="28" rx="3" data-c="mist" />
        <path d="M19 0v28" data-s="line" strokeWidth="1.4" />
      </g>
      {/* Two mugs viewed from above */}
      <circle cx="192" cy="190" r="9" data-c="paper-edge" />
      <circle cx="192" cy="190" r="5" data-c="gold-deep" />
      <circle cx="294" cy="108" r="9" data-c="paper-edge" />
      <circle cx="294" cy="108" r="5" data-c="deep" />
    </g>
    <g data-l="near">
      {plant(86, 88, 0.72)}
      {plant(398, 224, 0.72)}
    </g>
  </>
)

// 13. Stage before the show: curtains parting for center microphone in golden spotlight
const stageBeforeShow: SceneryDraw = (p) => (
  <>
    {skyWash(p, 240, 126, 200, 108)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <rect x="92" y="64" width="296" height="156" rx="8" fill={`url(#${p}-night)`} opacity=".82" />
      {/* Spotlight cone */}
      <g className="sc-m-lamp">
        <path d="M226 62h28l62 158h-152Z" fill={`url(#${p}-gold-beam)`} opacity=".9" />
        <ellipse cx="240" cy="222" rx="68" ry="14" fill={`url(#${p}-gold-glow)`} />
      </g>
      <circle cx="240" cy="64" r="7" data-c="gold" />
    </g>
    <g data-l="mid">
      {/* Stage floor apron */}
      <path d="M74 220c54-10 278-10 332 0l14 26c-64 12-296 12-360 0Z" fill={`url(#${p}-deep)`} />
      <path d="M74 220c54-10 278-10 332 0" data-s="gold" strokeWidth="2.5" opacity=".72" />
      {/* Footlights */}
      {[124, 182, 240, 298, 356].map((x) => (
        <ellipse key={x} cx={x} cy="238" rx="7" ry="3" data-c="gold" className="sc-m-lamp" />
      ))}
      {/* Microphone stand center */}
      <ellipse cx="240" cy="222" rx="18" ry="4.5" data-c="dark" />
      <path d="M240 222v-64" data-s="on" strokeWidth="3" />
      <rect x="234" y="140" width="12" height="20" rx="6" data-c="gold" />
      <path d="M236 146h8M236 151h8" data-s="deep" strokeWidth="1.2" />
      {/* Pleated side curtains parting */}
      <g className="sc-m-curtain-l">
        <path d="M90 62h68c-4 58-2 104-12 162H90Z" fill={`url(#${p}-main)`} />
        <path d="M110 62v162M132 62v162" data-s="deep" strokeWidth="2.2" opacity=".45" />
      </g>
      <g className="sc-m-curtain-r">
        <path d="M322 62h68v162h-56c-10-58-8-104-12-162Z" fill={`url(#${p}-main)`} />
        <path d="M348 62v162M370 62v162" data-s="deep" strokeWidth="2.2" opacity=".45" />
      </g>
      {/* Top valance */}
      <path d="M84 58h312v18q-26 12-52 0q-26 12-52 0q-26 12-52 0q-26 12-52 0q-26 12-52 0q-26 12-52 0Z" fill={`url(#${p}-deep)`} />
    </g>
    <g data-l="near">
      {/* Audience seat backs */}
      {[110, 174, 240, 306, 370].map((x) => (
        <rect key={x} x={x - 24} y="256" width="48" height="20" rx="10" data-c="dark" opacity=".52" />
      ))}
    </g>
  </>
)

// 14. Studio set: seamless sweep, plinth with hero parcel, cinema camera, softbox key light
const studioSet: SceneryDraw = (p) => (
  <>
    {skyWash(p, 212, 120, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      {/* Overhead lighting rail */}
      <path d="M88 68h304" data-s="line" strokeWidth="3" />
      <rect x="176" y="68" width="22" height="10" rx="2" data-c="mist" />
      <rect x="284" y="68" width="22" height="10" rx="2" data-c="mist" />
      {/* Curved backdrop sweep */}
      <path d="M168 92h144v114c0 24-12 36-36 36h-72c-24 0-36-12-36-36Z" data-c="paper-edge" />
      <path d="M168 188h144" data-s="line-soft" />
    </g>
    <g data-l="mid">
      {/* Key light beam */}
      <g className="sc-m-lamp">
        <path d="M332 118l-112 38l16 78l114-56Z" fill={`url(#${p}-gold-beam)`} opacity=".62" />
      </g>
      <ellipse cx="240" cy="242" rx="158" ry="14" data-c="cast" />
      {/* Plinth and hero object */}
      <rect x="210" y="188" width="60" height="52" rx="4" fill={`url(#${p}-soft)`} />
      <rect x="206" y="182" width="68" height="8" rx="2.5" data-c="deep" />
      {parcel(222, 146, 36, 36, 'gold-soft')}
      {/* Camera on tripod left */}
      <g transform="translate(118 244)">
        <path d="M0 -84l-26 84M0 -84l26 84M0 -84v82" data-s="deep" strokeWidth="3.2" />
        <rect x="-18" y="-110" width="44" height="28" rx="5" fill={`url(#${p}-deep)`} />
        <rect x="26" y="-104" width="16" height="16" rx="3" data-c="main" />
        <circle cx="4" cy="-96" r="6" data-c="gold" />
        <rect x="-26" y="-106" width="8" height="14" rx="2" data-c="soft" />
      </g>
      {/* Softbox key light right */}
      <g transform="translate(358 244)">
        <path d="M0 -116l-24 116M0 -116l24 116M0 -116v112" data-s="deep" strokeWidth="3" />
        <path d="M-28 -142l48-16l10 68l-48 16Z" fill={`url(#${p}-deep)`} />
        <path d="M-24 -138l18-6l8 56l-18 6Z" data-c="gold-soft" className="sc-m-lamp" />
      </g>
    </g>
    <g data-l="near">
      <path d="M108 256c26-10 42 10 72 4s38-12 62-4" data-s="deep" strokeWidth="2.4" opacity=".6" />
      <rect x="314" y="242" width="20" height="12" rx="3" data-c="soft" />
    </g>
  </>
)

// 15. Call floor: curved acoustic desks, dual monitors, headsets with pulsing signal rings
const callFloor: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 118, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <path d="M180 218V100a60 48 0 0 1 120 0v118Z" data-c="wash" />
      <path d="M196 212V104a44 36 0 0 1 88 0v108Z" data-c="tint" />
      <path d="M240 68v144M196 132h88" data-s="line-soft" />
      {/* Pulsing live signal rings */}
      <g className="sc-m-pulse">
        <path d="M138 112a22 22 0 0 1 32 0" data-s="gold" strokeWidth="2.5" />
        <path d="M128 102a36 36 0 0 1 52 0" data-s="gold" strokeWidth="2" opacity=".6" />
      </g>
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="248" rx="164" ry="14" data-c="cast" />
      {/* Acoustic divider panel */}
      <rect x="94" y="138" width="292" height="62" rx="12" fill={`url(#${p}-soft)`} />
      <path d="M240 138v62" data-s="deep" strokeWidth="2" opacity=".35" />
      {/* Desk top */}
      <rect x="78" y="196" width="324" height="14" rx="4" fill={`url(#${p}-deep)`} />
      <rect x="108" y="210" width="12" height="38" rx="3" data-c="deep" />
      <rect x="360" y="210" width="12" height="38" rx="3" data-c="deep" />
      {/* Station 1 left */}
      <rect x="114" y="144" width="66" height="44" rx="5" data-c="paper-edge" />
      <rect x="122" y="154" width="32" height="4" rx="2" data-c="main" />
      <rect x="122" y="164" width="46" height="3" rx="1.5" data-c="mist" />
      <rect x="142" y="188" width="10" height="8" rx="2" data-c="deep" />
      {/* Headset on stand */}
      <g transform="translate(202 196)">
        <path d="M0 0v-32" data-s="deep" strokeWidth="3" />
        <path d="M-12 -30a12 12 0 0 1 24 0" data-s="main" strokeWidth="4" />
        <rect x="-15" y="-31" width="6" height="12" rx="3" data-c="gold" />
        <rect x="9" y="-31" width="6" height="12" rx="3" data-c="deep" />
        <path d="M-12 -22c0 8 8 10 14 8" data-s="gold" strokeWidth="2" />
      </g>
      {/* Station 2 right */}
      <rect x="272" y="144" width="66" height="44" rx="5" data-c="paper-edge" />
      <rect x="280" y="154" width="28" height="4" rx="2" data-c="ok" />
      <rect x="280" y="164" width="48" height="3" rx="1.5" data-c="mist" />
      <rect x="300" y="188" width="10" height="8" rx="2" data-c="deep" />
      {mug(364, 196, 0.85, true)}
    </g>
    <g data-l="near">
      <rect x="128" y="232" width="48" height="22" rx="8" data-c="main" opacity=".82" />
      <rect x="286" y="232" width="48" height="22" rx="8" data-c="deep" opacity=".82" />
      {plant(82, 250, 0.88)}
    </g>
  </>
)

// 16. Night desk by the window: arched moonlit window, desk lamp switching on, laptop & steaming mug
const nightDesk: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 114, 198, 104)}
    {softGround(p, 240, 254, 210, 28)}
    <g data-l="far">
      <clipPath id={`${p}-arch-win`}>
        <path d="M128 214V112a76 76 0 0 1 152 0v102Z" />
      </clipPath>
      <path d="M114 218V112a90 90 0 0 1 180 0v106Z" data-c="wash" />
      <g clipPath={`url(#${p}-arch-win)`}>
        <rect x="128" y="34" width="152" height="182" fill={`url(#${p}-night)`} />
        <circle cx="236" cy="88" r="18" data-c="gold-soft" />
        <circle cx="244" cy="82" r="15" fill={`url(#${p}-night)`} />
        <path d={star(166, 76, 4.5)} data-c="gold" className="sc-m-twinkle" />
        <path d={star(194, 58, 3)} data-c="gold-soft" />
        <path d={star(150, 108, 2.5)} data-c="gold-soft" className="sc-m-twinkle" />
        <path d={star(262, 114, 3)} data-c="gold" />
        <path d="M124 214v-52h28v18h20v-42h32v28h24v-20h28v32h30v36Z" data-c="dark" opacity=".68" />
        <rect x="180" y="150" width="5" height="6" rx="1" data-c="gold" opacity=".8" />
        <rect x="190" y="162" width="5" height="6" rx="1" data-c="gold-soft" opacity=".65" />
        <rect x="234" y="156" width="5" height="6" rx="1" data-c="gold" opacity=".75" />
        <rect x="136" y="176" width="5" height="6" rx="1" data-c="gold-soft" opacity=".6" />
      </g>
      <path d="M128 214V112a76 76 0 0 1 152 0v102Z" fill="none" stroke="var(--sc-deep)" strokeWidth="4" opacity=".45" />
      <path d="M204 38v176M128 134h152" data-s="deep" strokeWidth="2.4" opacity=".36" />
      <rect x="114" y="210" width="180" height="8" rx="3" data-c="mist" />
      <rect x="52" y="128" width="48" height="5" rx="2.5" data-c="soft" />
      <rect x="60" y="106" width="10" height="22" rx="2" data-c="mist" />
      <rect x="72" y="110" width="8" height="18" rx="2" data-c="main" opacity=".7" />
      <circle cx="88" cy="118" r="7" data-c="tint" />
      <rect x="334" y="96" width="58" height="72" rx="4" data-c="paper-edge" />
      <rect x="342" y="104" width="42" height="56" rx="2" data-c="tint" />
      <circle cx="363" cy="126" r="10" data-c="gold-soft" />
      <path d="M342 152l14-14l10 8l8-6l10 12Z" data-c="soft" />
    </g>
    <g data-l="mid">
      <g className="sc-m-lamp">
        <path d="M126 154l-56 92h158l-76-92Z" fill={`url(#${p}-gold-beam)`} />
        <ellipse cx="144" cy="212" rx="86" ry="26" fill={`url(#${p}-gold-glow)`} />
      </g>
      <rect x="92" y="218" width="10" height="40" rx="3" data-c="deep" />
      <rect x="378" y="218" width="10" height="40" rx="3" data-c="deep" />
      <rect x="108" y="220" width="264" height="18" rx="2" data-c="soft" />
      <rect x="292" y="224" width="66" height="10" rx="2" data-c="mist" />
      <rect x="320" y="228" width="10" height="2.6" rx="1.3" data-c="deep" />
      <rect x="64" y="206" width="352" height="14" rx="4" fill={`url(#${p}-main)`} />
      <rect x="64" y="206" width="352" height="4" rx="2" data-c="sheen" opacity=".24" />
      <ellipse cx="104" cy="206" rx="20" ry="4" data-c="cast" />
      <rect x="88" y="198" width="32" height="8" rx="4" data-c="deep" />
      <path d="M100 198l-8-38l30-18" data-s="deep" strokeWidth="4" />
      <circle cx="92" cy="160" r="4" data-c="gold" />
      <path d="M116 138h24l12 20h-48Z" fill={`url(#${p}-deep)`} />
      <ellipse cx="128" cy="158" rx="22" ry="4" data-c="gold" className="sc-m-lamp" />
      <path d="M174 198l26-6h48l-2 14h-74Z" data-c="paper-edge" />
      <path d="M196 196h36M192 201h28" data-s="line" strokeWidth="1.2" />
      <rect x="234" y="142" width="96" height="62" rx="6" fill={`url(#${p}-deep)`} />
      <rect x="240" y="148" width="84" height="50" rx="3" data-c="paper" />
      <rect x="248" y="156" width="28" height="4" rx="2" data-c="main" />
      <rect x="248" y="166" width="52" height="3" rx="1.5" data-c="mist" />
      <rect x="248" y="174" width="42" height="3" rx="1.5" data-c="tint" />
      <rect x="248" y="182" width="60" height="8" rx="2" data-c="gold-soft" />
      <rect x="220" y="202" width="124" height="5" rx="2.5" data-c="mist" />
      {mug(358, 206, 0.95, true)}
    </g>
    <g data-l="near">
      <path d="M188 266c0-26 16-36 52-36s52 10 52 36" data-c="deep" opacity=".88" />
      <path d="M198 266c0-18 12-26 42-26s42 8 42 26" data-c="main" opacity=".72" />
      {plant(402, 248, 0.78)}
    </g>
  </>
)

// 17. Sorting letters (inbox): pigeonhole wall, stacked trays, hero letter dropping into front tray
const sortingLetters: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 118, 196, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <rect x="96" y="72" width="288" height="106" rx="8" data-c="wash" />
      {[0, 1, 2, 3].map((c) => (
        <g key={c}>
          <rect x={110 + c * 68} y="86" width="56" height="34" rx="4" data-c="tint" />
          <rect x={110 + c * 68} y="130" width="56" height="34" rx="4" data-c="tint" />
        </g>
      ))}
      <rect x="118" y="96" width="38" height="18" rx="2.5" data-c="paper-edge" />
      <rect x="254" y="94" width="36" height="20" rx="2.5" data-c="gold-soft" />
      <rect x="322" y="140" width="38" height="18" rx="2.5" data-c="paper-edge" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="244" rx="164" ry="15" data-c="cast" />
      <rect x="78" y="210" width="324" height="14" rx="4" fill={`url(#${p}-soft)`} />
      <rect x="110" y="224" width="10" height="26" rx="3" data-c="deep" />
      <rect x="360" y="224" width="10" height="26" rx="3" data-c="deep" />
      {/* Back stacked tray */}
      <g transform="translate(114 196)">
        <rect x="0" y="-22" width="108" height="22" rx="5" data-c="mist" />
        <rect x="14" y="-36" width="76" height="20" rx="3" data-c="paper-edge" />
        <path d="M0 -8h108v14a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4Z" fill={`url(#${p}-deep)`} />
      </g>
      {/* Front hero tray */}
      <g transform="translate(242 210)">
        <path d="M0 -42h124v42H0Z" data-c="soft" />
        {/* Hero letter dropping softly in */}
        <g className="sc-m-drop">
          <rect x="16" y="-88" width="92" height="58" rx="5" data-c="paper-edge" />
          <path d="M18 -86l44 30l44-30" data-s="line" strokeWidth="1.8" />
          <circle cx="62" cy="-58" r="8" data-c="gold" />
        </g>
        <path d="M0 -24h34l10 12h36l10-12h34v24a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6Z" fill={`url(#${p}-main)`} />
      </g>
      {/* Brass letter opener */}
      <path d="M114 208l54-6l12 3l-12 4l-54 3Z" data-c="gold-deep" />
    </g>
    <g data-l="near">
      {plant(84, 250, 0.84)}
      {plant(402, 250, 0.72)}
    </g>
  </>
)

// 18. Finding nothing: empty archive arches, bare pedestal sheet, sliding brass magnifying glass
const findingNothing: SceneryDraw = (p) => (
  <>
    {skyWash(p, 224, 118, 198, 102)}
    {softGround(p, 240, 250, 210, 30)}
    <g data-l="far">
      {[104, 198, 292].map((x) => (
        <path key={x} d={`M${x} 226V122a42 36 0 0 1 84 0v104Z`} data-c="wash" />
      ))}
      <path d="M96 168h288M96 202h288" data-s="line-soft" strokeDasharray="5 8" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="244" rx="146" ry="14" data-c="cast" />
      <rect x="148" y="206" width="184" height="12" rx="4" fill={`url(#${p}-soft)`} />
      <rect x="180" y="218" width="10" height="30" rx="3" data-c="deep" />
      <rect x="290" y="218" width="10" height="30" rx="3" data-c="deep" />
      {/* Open blank folder & sheet */}
      <rect x="164" y="102" width="118" height="104" rx="8" data-c="paper-edge" />
      <path d="M186 130h72M186 146h54M186 162h64M186 178h38" data-s="dash" strokeWidth="2.2" />
      {/* Sliding magnifying glass */}
      <g className="sc-m-slide">
        <path d="M306 168l40 40" stroke="var(--sc-deep)" strokeWidth="12" strokeLinecap="round" />
        <path d="M306 168l40 40" stroke="var(--sc-gold)" strokeWidth="4" strokeLinecap="round" opacity=".55" />
        <circle cx="280" cy="142" r="38" fill={`url(#${p}-gold-solid)`} />
        <circle cx="280" cy="142" r="28" data-c="paper" />
        <path d="M262 134a20 20 0 0 1 16-14" data-s="line" strokeWidth="3" />
        <path d="M268 142h24" data-s="dash" strokeWidth="2" />
      </g>
    </g>
    <g data-l="near">
      <path d="M98 250c12-10 26-8 34-2c-10 6-24 8-34 2Z" data-c="mist" />
      {plant(388, 250, 0.8)}
    </g>
  </>
)

// 19. Offline: calm quiet roofline, disconnected signal mast, gently drifting cloud with slash badge
const offline: SceneryDraw = (p) => (
  <>
    {skyWash(p, 240, 118, 200, 102)}
    {softGround(p, 240, 250, 210, 30)}
    <g data-l="far">
      <path d="M62 232c52-42 114-38 172-12c56-28 118-32 184 12Z" data-c="wash" />
      <path d="M126 234v-46l36-22l36 22v46Z" data-c="tint" />
      <rect x="154" y="198" width="16" height="16" rx="2" data-c="mist" />
      {/* Signal mast */}
      <path d="M332 234l-14-76l-14 76" data-s="soft" strokeWidth="3" />
      <path d="M312 186h12M308 206h20" data-s="soft" strokeWidth="2.2" />
      <circle cx="318" cy="154" r="5" data-c="deep" />
      <path d="M240 162v58" data-s="dash" strokeWidth="2.4" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="246" rx="146" ry="13" data-c="cast" />
      <g className="sc-m-float">
        <path d="M148 164a38 38 0 0 1 2-75.6a54 54 0 0 1 104 6a34 34 0 0 1 4 69.6Z" fill={`url(#${p}-soft)`} />
        <path d="M148 164a38 38 0 0 1 2-75.6a54 54 0 0 1 74-10c-28 12-44 40-44 85.6Z" data-c="sheen" opacity=".28" />
        {/* Slashed disconnected badge */}
        <circle cx="240" cy="128" r="28" fill={`url(#${p}-deep)`} />
        <path d="M229 117l22 22M251 117l-22 22" data-s="gold" strokeWidth="4.6" />
      </g>
      <circle cx="204" cy="196" r="3" data-c="soft" />
      <circle cx="240" cy="196" r="4" data-c="gold" opacity=".7" />
      <circle cx="276" cy="196" r="3" data-c="soft" />
    </g>
    <g data-l="near">
      <path d="M98 252h52M322 252h64" data-s="line-soft" strokeWidth="2.2" />
      <ellipse cx="144" cy="248" rx="12" ry="5" data-c="mist" />
      <ellipse cx="362" cy="248" rx="16" ry="6" data-c="tint" />
    </g>
  </>
)

// 20. Page not found: quiet crossroads clearing, winding path, signpost with nudging tile
const pageNotFound: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 112, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      {cloud(112, 66, 0.8)}
      {cloud(364, 72, 0.68)}
      <path d="M52 222c60-44 128-46 188-12c56-34 124-34 188 12Z" data-c="wash" />
      {/* Distant gate arch */}
      <path d="M312 198v-32a20 18 0 0 1 40 0v32Z" data-c="tint" />
      <path d="M322 198v-24a10 10 0 0 1 20 0v24Z" data-c="paper" opacity=".75" />
    </g>
    <g data-l="mid">
      {/* Winding footpath */}
      <path d="M84 256c44-24 104-16 156-32c48-14 68-22 86-26c16 10-8 24-46 38c-44 16-84 22-146 28Z" data-c="tint" />
      <path d="M124 250c48-14 96-18 148-34" data-s="dash" strokeWidth="2.2" />
      {/* Signpost */}
      <ellipse cx="222" cy="244" rx="28" ry="6" data-c="cast" />
      <rect x="216" y="88" width="12" height="156" rx="4" fill={`url(#${p}-deep)`} />
      <circle cx="222" cy="86" r="6" data-c="gold" />
      {/* Top arrow left */}
      <path d="M128 106h98v24h-98l-14-12Z" fill={`url(#${p}-main)`} />
      <path d="M148 118h54" data-s="on" strokeWidth="3" opacity=".8" />
      {/* Tilted nudging arrow right */}
      <g className="sc-m-open">
        <path d="M214 142h94l16 12l-16 12h-94Z" fill={`url(#${p}-soft)`} transform="rotate(6 222 154)" />
        <path d="M236 154h52" data-s="deep" strokeWidth="2.6" opacity=".65" transform="rotate(6 222 154)" />
      </g>
      {/* Stone cairn */}
      <ellipse cx="294" cy="238" rx="18" ry="7" data-c="soft" />
      <ellipse cx="294" cy="228" rx="13" ry="6" data-c="mist" />
      <ellipse cx="294" cy="219" rx="8" ry="5" data-c="gold-soft" />
    </g>
    <g data-l="near">
      <path d="M74 252c2-18 14-26 24-30c-4 14-12 24-22 30Z" data-c="soft" />
      {plant(388, 248, 0.88)}
    </g>
  </>
)

// 21. Locked: arched portico door with warm fanlight, padlock & gliding brass key
const locked: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 118, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <path d="M118 242V112a122 86 0 0 1 244 0v130Z" data-c="wash" />
      <path d="M138 242V118a102 74 0 0 1 204 0v124Z" data-c="tint" />
      <circle cx="240" cy="112" r="34" data-c="gold-soft" opacity=".78" />
      <path d="M206 112h68M240 78v34M216 88l24 24M264 88l-24 24" data-s="deep" strokeWidth="1.8" opacity=".4" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="246" rx="146" ry="13" data-c="cast" />
      {/* Door frame */}
      <rect x="174" y="122" width="132" height="122" rx="6" fill={`url(#${p}-deep)`} />
      <rect x="184" y="132" width="112" height="112" rx="4" fill={`url(#${p}-main)`} />
      <rect x="196" y="144" width="38" height="36" rx="3" data-c="soft" opacity=".45" />
      <rect x="246" y="144" width="38" height="36" rx="3" data-c="soft" opacity=".45" />
      <rect x="196" y="192" width="38" height="40" rx="3" data-c="soft" opacity=".35" />
      <rect x="246" y="192" width="38" height="40" rx="3" data-c="soft" opacity=".35" />
      {/* Threshold step */}
      <rect x="158" y="240" width="164" height="10" rx="3" data-c="mist" />
      {/* Hero padlock badge */}
      <g transform="translate(240 198)">
        <path d="M-22 -14v-16a22 22 0 0 1 44 0v16" fill="none" stroke="var(--sc-gold-soft)" strokeWidth="9" strokeLinecap="round" />
        <rect x="-34" y="-16" width="68" height="52" rx="12" fill={`url(#${p}-deep)`} />
        <circle cx="0" cy="6" r="7" data-c="gold" />
        <path d="M0 11v12" data-s="gold" strokeWidth="5.5" />
      </g>
      {/* Brass key gliding toward the lock */}
      <g transform="translate(92 178)">
        <g className="sc-m-slide">
          <circle cx="0" cy="0" r="16" fill="none" stroke="var(--sc-gold)" strokeWidth="8" />
          <rect x="14" y="-3.5" width="46" height="7" rx="3" data-c="gold" />
          <rect x="40" y="3.5" width="5.5" height="9" rx="2" data-c="gold" />
          <rect x="51" y="3.5" width="5.5" height="12" rx="2" data-c="gold" />
        </g>
      </g>
    </g>
    <g data-l="near">
      {plant(140, 248, 0.92)}
      {plant(344, 248, 0.92)}
    </g>
  </>
)

// 22. Celebration: courtyard arch with bunting, podium, trophy cup & popping gold stars
const celebration: SceneryDraw = (p) => (
  <>
    {skyWash(p, 240, 118, 200, 104)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <circle cx="240" cy="146" r="96" fill={`url(#${p}-gold-glow)`} opacity=".62" />
      <path d="M126 242V132a114 90 0 0 1 228 0v110Z" data-c="wash" />
      <path d="M150 242V138a90 70 0 0 1 180 0v104Z" data-c="paper" />
      {/* Bunting flags */}
      <path d="M120 76q120 26 240 0" data-s="line" />
      {[0.14, 0.27, 0.4, 0.6, 0.73, 0.86].map((t, i) => {
        const [x, y] = quadPt(120, 76, 240, 102, 360, 76, t)
        return <path key={t} d={`M${x - 8} ${y}h16l-8 16Z`} data-c={i % 3 === 0 ? 'gold' : i % 3 === 1 ? 'main' : 'soft'} />
      })}
      <path d={star(108, 92, 10)} data-c="gold" className="sc-m-pop" />
      <path d={star(372, 86, 9)} data-c="gold" className="sc-m-pop-2" />
      <path d={star(144, 62, 6)} data-c="main" className="sc-m-pop-2" />
      <path d={star(336, 62, 6)} data-c="soft" className="sc-m-pop" />
      {/* Confetti pills */}
      <g transform="translate(114 140) rotate(-24)">
        <rect x="-6" y="-2.5" width="12" height="5" rx="2.5" data-c="gold-soft" className="sc-m-lift" />
      </g>
      <g transform="translate(370 134) rotate(28)">
        <rect x="-6" y="-2.5" width="12" height="5" rx="2.5" data-c="main" className="sc-m-lift" />
      </g>
      <circle cx="152" cy="144" r="4" data-c="gold" className="sc-m-pop" />
      <circle cx="332" cy="148" r="4" data-c="soft" className="sc-m-pop-2" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="248" rx="146" ry="13" data-c="cast" />
      {/* Stepped podium */}
      <rect x="164" y="218" width="152" height="28" rx="5" fill={`url(#${p}-deep)`} />
      <rect x="192" y="196" width="96" height="24" rx="4" fill={`url(#${p}-main)`} />
      {/* Trophy cup */}
      <g transform="translate(240 196)">
        <g className="sc-m-lift">
          <rect x="-26" y="-12" width="52" height="12" rx="4" data-c="deep" />
          <rect x="-7" y="-30" width="14" height="20" rx="2" data-c="gold-deep" />
          <path d="M-32 -84h64v32a32 28 0 0 1-64 0Z" fill={`url(#${p}-gold-solid)`} />
          <path d="M-32 -76h-12v8c0 12 8 18 18 20M32 -76h12v8c0 12-8 18-18 20" fill="none" stroke="var(--sc-gold)" strokeWidth="7" strokeLinecap="round" />
          <path d="M-24 -78h16l-6 46a22 22 0 0 1-10-18Z" data-c="sheen" opacity=".35" />
          <path d={star(0, -58, 10)} data-c="on" />
        </g>
      </g>
    </g>
    <g data-l="near">
      {plant(94, 248, 0.9)}
      {plant(386, 248, 0.9)}
    </g>
  </>
)

// 23. Road map with stops: rolling misty hills, winding ribbon road drawing itself, stop pins & summit flag
const roadMap: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 114, 198, 102)}
    {softGround(p, 240, 252, 214, 30)}
    <g data-l="far">
      <circle cx="348" cy="70" r="18" data-c="gold-soft" opacity=".82" />
      {cloud(184, 62, 0.72)}
      {/* Rolling hills */}
      <path d="M46 218c62-56 126-54 188-18c62-42 132-52 200 18Z" data-c="wash" />
      <path d="M72 228c64-38 134-34 198-4c56-34 114-36 146 4Z" data-c="tint" />
      {/* Small compass rose upper left */}
      <g transform="translate(86 82)">
        <circle cx="0" cy="0" r="22" data-c="paper-edge" />
        <path d="M0 -14l5 14l-5 14l-5-14Z" data-c="main" />
        <path d="M-14 0l14-4l14 4l-14 4Z" data-c="soft" />
        <circle cx="0" cy="0" r="3" data-c="gold" />
      </g>
    </g>
    <g data-l="mid">
      {/* Winding road base */}
      <path d="M68 244c68-22 96-54 156-56c54-2 68-34 128-46c22-4 38-6 48-6" fill="none" stroke="var(--sc-mist)" strokeWidth="26" strokeLinecap="round" />
      <path d="M68 244c68-22 96-54 156-56c54-2 68-34 128-46c22-4 38-6 48-6" fill="none" stroke="var(--sc-main)" strokeWidth="4" strokeLinecap="round" className="sc-m-draw" pathLength={1} />
      {/* Stop pins along curve */}
      <g transform="translate(96 234)">
        <circle cx="0" cy="0" r="10" data-c="deep" />
        <circle cx="0" cy="0" r="4" data-c="on" />
      </g>
      <g transform="translate(184 196)">
        <circle cx="0" cy="0" r="11" data-c="main" />
        <circle cx="0" cy="0" r="4.5" data-c="on" />
      </g>
      <g transform="translate(284 166)">
        <g className="sc-m-pop">
          <path d="M0 -30a14 14 0 0 1 14 14c0 10-14 24-14 24s-14-14-14-24a14 14 0 0 1 14-14Z" fill={`url(#${p}-gold-solid)`} />
          <circle cx="0" cy="-16" r="5.5" data-c="on" />
        </g>
      </g>
      {/* Summit flag */}
      <g transform="translate(394 134)">
        <g className="sc-m-pop-2">
          <path d="M0 12v-58" data-s="deep" strokeWidth="3.5" />
          <path d="M2 -46l34 12l-34 12Z" fill={`url(#${p}-main)`} />
          <circle cx="0" cy="-46" r="4" data-c="gold" />
        </g>
      </g>
    </g>
    <g data-l="near">
      {/* Low pines foreground */}
      <path d="M358 248l16-36l16 36Z" data-c="soft" />
      <rect x="372" y="246" width="4" height="8" rx="1.5" data-c="deep" />
      <path d="M392 250l12-26l12 26Z" data-c="mist" />
    </g>
  </>
)

// 24. Moving in: bright new room, arched doorway, moving boxes, paint tin & floor lamp clicking on
const movingIn: SceneryDraw = (p) => (
  <>
    {skyWash(p, 214, 118, 198, 102)}
    {softGround(p, 240, 250, 214, 30)}
    <g data-l="far">
      <path d="M180 232V114a56 44 0 0 1 112 0v118Z" data-c="wash" />
      <path d="M192 232V118a44 34 0 0 1 88 0v114Z" data-c="paper" />
      <path d="M192 122l88 0l96 126h-152Z" fill={`url(#${p}-shaft)`} opacity=".55" />
      <path d="M68 232h344" data-s="line-soft" strokeWidth="2" />
    </g>
    <g data-l="mid">
      <ellipse cx="240" cy="246" rx="164" ry="14" data-c="cast" />
      {/* Rolled rug leaning against left wall */}
      <g transform="translate(106 232) rotate(-14)">
        <rect x="-12" y="-114" width="24" height="114" rx="10" fill={`url(#${p}-soft)`} />
        <ellipse cx="0" cy="-112" rx="12" ry="5" data-c="mist" />
        <ellipse cx="0" cy="-112" rx="5" ry="2" data-c="deep" />
      </g>
      {/* Stack of taped moving boxes */}
      {parcel(148, 186, 68, 56, 'main')}
      {parcel(222, 202, 58, 40, 'soft')}
      <g className="sc-m-lift">{parcel(162, 144, 52, 42, 'gold-soft')}</g>
      {/* Paint tin & roller */}
      <g transform="translate(306 242)">
        <rect x="-16" y="-30" width="32" height="30" rx="4" data-c="paper-edge" />
        <rect x="-16" y="-22" width="32" height="7" data-c="main" />
        <ellipse cx="0" cy="-30" rx="16" ry="3.5" data-c="mist" />
        <path d="M12 -28l18-26" data-s="deep" strokeWidth="2.8" />
        <rect x="20" y="-62" width="20" height="10" rx="4" data-c="gold" transform="rotate(-12 30 -57)" />
      </g>
      {/* Corner floor lamp clicking on */}
      <g transform="translate(364 242)">
        <ellipse cx="0" cy="2" rx="18" ry="4" data-c="cast" />
        <rect x="-12" y="-6" width="24" height="6" rx="3" data-c="deep" />
        <path d="M0 -6v-112" data-s="deep" strokeWidth="3.6" />
        <path d="M-20 -116h40l8 28h-56Z" fill={`url(#${p}-deep)`} />
        <g className="sc-m-lamp">
          <path d="M-28 -88h56l26 92h-108Z" fill={`url(#${p}-gold-beam)`} opacity=".62" />
          <ellipse cx="0" cy="-88" rx="26" ry="5" data-c="gold" />
        </g>
      </g>
    </g>
    <g data-l="near">
      {plant(84, 248, 0.94)}
    </g>
  </>
)

export const SCENERY_DRAWINGS: Record<SceneryName, SceneryDraw> = {
  welcome,
  'first-sale': firstSale,
  'all-done': allDone,
  'evening-close': eveningClose,
  payday,
  'out-for-delivery': outForDelivery,
  'goods-arriving': goodsArriving,
  'stock-room': stockRoom,
  'workshop-bench': workshopBench,
  'market-stall': marketStall,
  'reading-room': readingRoom,
  'team-table': teamTable,
  'stage-before-show': stageBeforeShow,
  'studio-set': studioSet,
  'call-floor': callFloor,
  'night-desk': nightDesk,
  'sorting-letters': sortingLetters,
  'finding-nothing': findingNothing,
  offline,
  'page-not-found': pageNotFound,
  locked,
  celebration,
  'road-map': roadMap,
  'moving-in': movingIn,
}
