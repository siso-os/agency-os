// uihub: siso:bos-scene
// Small scenes for the moments a screen has nothing else to show: nothing here yet, all done, nothing found, offline, locked,
// a file coming in, agents at work, a first win; and a shop's own. Flat shapes in the look's own colour, as code. Decoration: the words beside
// a scene say it, so a screen reader skips it.
import type { ReactElement, ReactNode, SVGProps } from 'react'
import { RAYS, starAt } from './shapes.ts'
import './art.css'

const sheet = (x: number, y: number, w: number, h: number, lines: number[] = []) => <>
  <rect x={x} y={y} width={w} height={h} rx={7} data-c="paper" />
  {lines.map((long, i) => <path key={i} d={`M${x + 11} ${y + 15 + i * 11}h${long}`} data-c="line" />)}
</>
const ground = <ellipse cx="80" cy="106" rx="58" ry="6" data-c="tint" />
const sparks = (points: [number, number, number][]) => points.map(([x, y, r], i) => <path key={i} d={starAt(x, y, r)} data-c="gold" />)

const DRAWN = {
  empty: <>{ground}
    <path d="M36 56 80 44l44 12-44 13Z" data-c="deep" /><path d="M36 56l44 13v35L42 93a8 8 0 0 1-6-7.7Z" data-c="soft" /><path d="M124 56 80 69v35l38-11a8 8 0 0 0 6-7.7Z" data-c="main" />
    <path d="M36 56 22 45l43-13 15 12ZM124 56l14-11-43-13-15 12Z" data-c="tint" /><path d="M80 30V14M62 26 54 14M98 26l8-12" data-c="dash" /></>,
  done: <>{ground}{sheet(44, 18, 72, 84, [32, 44, 26])}
    <circle cx="112" cy="82" r="21" data-c="main" /><path d="m102.5 82.5 6.5 6.5 12.5-13" data-c="pen" />{sparks([[34, 34, 7], [130, 34, 5], [28, 74, 4.5]])}</>,
  search: <>{ground}{sheet(34, 22, 62, 76, [30, 38, 22, 34])}
    <circle cx="101" cy="60" r="25" data-c="soft" /><circle cx="101" cy="60" r="17" data-c="paper" /><path d="m119 78 16 16" stroke="var(--sys-action)" strokeWidth="9" strokeLinecap="round" /><path d="M95 56a7 7 0 0 1 7-5" data-c="line" /></>,
  offline: <>{ground}
    <path d="M52 84a21 21 0 0 1-2.5-41.8A29 29 0 0 1 106 44.5 20 20 0 0 1 108 84Z" data-c="soft" /><path d="M49.5 42.2A29 29 0 0 1 90 29c-20 4-31 18-31 55h-7a21 21 0 0 1-2.5-41.8Z" data-c="on" opacity=".35" />
    <circle cx="80" cy="62" r="15" data-c="main" /><path d="m74.5 56.5 11 11M85.5 56.5l-11 11" data-c="pen" /><path d="M58 94v2M80 94v6M102 94v2" data-c="dash" /></>,
  locked: <>{ground}
    <path d="M60 52V38a20 20 0 0 1 40 0v14" fill="none" stroke="color-mix(in oklab, var(--sys-action) 45%, var(--sys-surface))" strokeWidth="9" strokeLinecap="round" />
    <rect x="46" y="50" width="68" height="52" rx="12" data-c="main" /><path d="M46 62a12 12 0 0 1 12-12h20L58 102a12 12 0 0 1-12-12Z" data-c="on" opacity=".14" />
    <circle cx="80" cy="72" r="7" data-c="on" /><path d="M80 76v10" data-c="pen" strokeWidth="6" /></>,
  import: <>{ground}{sheet(28, 26, 54, 70, [22, 30, 18, 26])}
    <rect x="82" y="38" width="52" height="60" rx="9" data-c="main" /><path d="M108 52v26M97 68l11 11 11-11" data-c="pen" /><path d="M70 18h30a8 8 0 0 1 8 8v4" data-c="dash" /></>,
  agents: <>{ground}
    {([[80, 34, 'main'], [46, 72, 'soft'], [114, 72, 'deep']] as const).map(([x, y, c]) => <g key={x}><path d={`M${x} ${y - 20}v-6`} data-c="line" /><circle cx={x} cy={y - 28} r="3.5" data-c="gold" /><rect x={x - 20} y={y - 20} width="40" height="34" rx="12" data-c={c} /><rect x={x - 13} y={y - 11} width="26" height="16" rx="8" data-c="on" opacity=".94" /><circle cx={x - 5.5} cy={y - 3} r="2.6" data-c="deep" /><circle cx={x + 5.5} cy={y - 3} r="2.6" data-c="deep" /></g>)}
    <path d="M62 52 56 58M98 52l6 6M68 78h24" data-c="dash" /></>,
  win: <>{ground}<path d={RAYS} transform="translate(32 -2)" data-c="tint" />
    <g data-thing=""><path d="M58 22h44v24a22 22 0 0 1-44 0Z" data-c="gold" /><path d="M58 28H46v6c0 9 6 15 14 16M102 28h12v6c0 9-6 15-14 16" fill="none" stroke="var(--metal-gold)" strokeWidth="6" strokeLinecap="round" />
    <path d="M58 22h15l-6 44a22 22 0 0 1-9-18Z" data-c="on" opacity=".35" /><path d="M74 66h12v14H74Z" data-c="gold" /><rect x="60" y="80" width="40" height="20" rx="6" data-c="deep" /></g>{sparks([[30, 30, 6], [132, 52, 7], [36, 72, 5]])}</>,
  welcome: <>{ground}
    <path d="M80 16 128 46v52a6 6 0 0 1-6 6H38a6 6 0 0 1-6-6V46Z" data-c="soft" /><path d="M80 16 128 46l-6 6-42-26-42 26-6-6Z" data-c="deep" />
    <path d="M64 104V76a16 16 0 0 1 32 0v28Z" data-c="main" /><circle cx="89" cy="88" r="2.6" data-c="gold" /><rect x="42" y="64" width="14" height="14" rx="3" data-c="paper" /><rect x="104" y="64" width="14" height="14" rx="3" data-c="paper" /></>,
  calm: <>{ground}
    <circle cx="80" cy="62" r="30" data-c="gold" opacity=".9" /><path d="M14 98c14-22 28-30 44-22 10 5 16 4 26-6 14-14 40-14 62 28Z" data-c="soft" /><path d="M14 104c20-18 38-22 58-12 22 10 44 4 74 12Z" data-c="main" /><path d="M36 36h16M44 28h16M108 32h18" data-c="line" /></>,
  team: <>{ground}
    {([[48, 52, 'soft', 15], [112, 52, 'deep', 15], [80, 44, 'main', 19]] as const).map(([x, y, c, r]) => <g key={x}><path d={`M${x - r * 1.5} 104c0-${r * 1.5} ${r * .6}-${r * 1.9} ${r * 1.5}-${r * 1.9}s${r * 1.5} ${r * .4} ${r * 1.5} ${r * 1.9}Z`} data-c={c} stroke="var(--sys-surface)" strokeWidth="3" /><circle cx={x} cy={y} r={r} data-c={c} stroke="var(--sys-surface)" strokeWidth="3" /></g>)}
    {sparks([[80, 12, 6]])}</>,
  plan: <>{ground}{sheet(38, 28, 84, 74)}
    <path d="M38 35a7 7 0 0 1 7-7h70a7 7 0 0 1 7 7v13H38Z" data-c="main" /><path d="M58 20v16M102 20v16" stroke="var(--sys-action)" strokeWidth="6" strokeLinecap="round" />
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={48 + (i % 4) * 17} y={58 + Math.floor(i / 4) * 18} width="11" height="11" rx="3" data-c={i === 5 ? 'gold' : i < 5 ? 'soft' : 'tint'} />)}</>,
  // A shop's own: what it sells, keeps, sends and is paid.
  orders: <>{ground}<g transform="rotate(-7 52 60)">{sheet(30, 24, 46, 66, [22, 15, 24])}</g>
    <path d="M78 48V36a15 15 0 0 1 30 0v12" fill="none" stroke="color-mix(in oklab, var(--sys-action-mark) 74%, var(--sys-shade))" strokeWidth="5" strokeLinecap="round" />
    <path d="M65 42h56l6 55a8 8 0 0 1-8 9H67a8 8 0 0 1-8-9Z" data-c="main" /><path d="M65 42h20l-8 64H67a8 8 0 0 1-8-9Z" data-c="on" opacity=".14" />
    <path d="m83 76 8 8 15-16" data-c="pen" strokeWidth="5" />{sparks([[134, 30, 6], [142, 58, 4.5]])}</>,
  money: <>{ground}{sheet(38, 14, 66, 90, [26, 40, 32])}<path d="M38 84h66v13a7 7 0 0 1-7 7H45a7 7 0 0 1-7-7Z" data-c="soft" /><path d="M49 94h16" data-c="line" />
    <circle cx="121" cy="66" r="15" data-c="soft" /><circle cx="112" cy="84" r="20" data-c="gold" /><circle cx="112" cy="84" r="12.5" fill="none" stroke="var(--sys-surface)" strokeWidth="3" opacity=".7" /><path d="M112 79v10" stroke="var(--sys-surface)" strokeWidth="3.5" strokeLinecap="round" /></>,
  files: <>{ground}<path d="M30 40a7 7 0 0 1 7-7h25l9 10h52a7 7 0 0 1 7 7v16H30Z" data-c="deep" />
    <g transform="rotate(-6 64 44)"><rect x="42" y="18" width="46" height="50" rx="5" data-c="paper" /><path d="M47 23h36v26H47Z" data-c="tint" /><circle cx="73" cy="32" r="4.5" data-c="gold" /><path d="m47 49 10-12 8 8 6-5 12 9Z" data-c="soft" /></g>
    <g transform="rotate(7 104 46)">{sheet(86, 26, 36, 44, [14, 10])}</g>
    <path d="M24 58h112l-8 40a9 9 0 0 1-9 7H41a9 9 0 0 1-9-7Z" data-c="main" /><path d="M24 58h42l-14 47H41a9 9 0 0 1-9-7Z" data-c="on" opacity=".12" /></>,
  till: <>{ground}<rect x="92" y="14" width="26" height="40" rx="3" data-c="paper" /><path d="M99 24h12M99 33h8" data-c="line" />
    <rect x="36" y="18" width="44" height="22" rx="6" data-c="deep" /><path d="M46 29h16" stroke="var(--metal-gold)" strokeWidth="4" strokeLinecap="round" /><path d="M54 40h8v12h-8Z" data-c="deep" />
    <path d="M42 50h76a5 5 0 0 1 5 4l7 26H30l7-26a5 5 0 0 1 5-4Z" data-c="soft" />{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={(i < 4 ? 48 : 45) + (i % 4) * (i < 4 ? 17.5 : 19.5)} y={i < 4 ? 57 : 68} width="11" height="6" rx="2.5" data-c={i === 7 ? 'gold' : 'on'} stroke="none" />)}
    <path d="M26 78h108v20a7 7 0 0 1-7 7H33a7 7 0 0 1-7-7Z" data-c="main" /><path d="M70 91h20" data-c="pen" /></>,
  shop: <>{ground}<path d="M34 50h92v54H34Z" data-c="soft" /><rect x="42" y="64" width="42" height="28" rx="4" data-c="paper" /><circle cx="54" cy="83" r="5" data-c="main" /><rect x="62" y="74" width="9" height="14" rx="2" data-c="gold" /><rect x="74" y="80" width="6" height="8" rx="1.5" data-c="deep" />
    <path d="M94 104V70a5 5 0 0 1 5-5h14a5 5 0 0 1 5 5v34Z" data-c="deep" /><circle cx="112" cy="86" r="2.2" data-c="gold" /><rect x="60" y="8" width="40" height="13" rx="5" data-c="deep" /><path d="M71 14.5h18" data-c="pen" strokeWidth="3" />
    {[0, 1, 2, 3, 4, 5].map((i) => { const top = 34 + i * 15.333, low = 24 + i * 18.667; return <path key={i} d={`M${top} 21h15.333L${low + 18.667} 46v5a9.333 9.333 0 0 1-18.667 0v-5Z`} data-c={i % 2 ? 'tint' : 'main'} /> })}</>,
  shelf: <>{ground}<path d="M32 16v88M128 16v88" stroke="color-mix(in oklab, var(--sys-action-mark) 74%, var(--sys-shade))" strokeWidth="6" strokeLinecap="round" /><rect x="30" y="54" width="100" height="6" rx="3" data-c="deep" /><rect x="30" y="94" width="100" height="6" rx="3" data-c="deep" />
    <rect x="42" y="28" width="28" height="26" rx="3" data-c="main" /><path d="M52 28h8v9h-8Z" data-c="on" opacity=".5" stroke="none" /><rect x="76" y="36" width="18" height="18" rx="3" data-c="soft" /><rect x="99" y="24" width="16" height="30" rx="4" data-c="gold" /><path d="M103 33h8" data-c="pen" strokeWidth="3" />
    <rect x="42" y="74" width="20" height="20" rx="3" data-c="soft" /><path d="M72 94V74h26v20" data-c="dash" /><rect x="104" y="68" width="14" height="26" rx="3" data-c="main" /></>,
  letters: <>{ground}<path d="m36 56 40-27a7 7 0 0 1 8 0l40 27v42a7 7 0 0 1-7 7H43a7 7 0 0 1-7-7Z" data-c="deep" />{sheet(48, 16, 64, 66, [30, 42, 24])}
    <path d="m36 56 44 31 44-31v42a7 7 0 0 1-7 7H43a7 7 0 0 1-7-7Z" data-c="main" /><path d="m36 56 31 22-27.5 26.3A7 7 0 0 1 36 98Z" data-c="on" opacity=".14" />
    <circle cx="124" cy="34" r="13" data-c="gold" /><path d="M124 28.5v7M124 40.5v.01" data-c="pen" /></>,
  delivery: <>{ground}<rect x="28" y="30" width="66" height="60" rx="7" data-c="main" /><rect x="46" y="46" width="28" height="26" rx="3" data-c="soft" /><path d="M56 46h8v9h-8Z" data-c="gold" />
    <path d="M94 48h20a7 7 0 0 1 5.8 3L132 69a7 7 0 0 1 1 4v17H94Z" data-c="soft" /><path d="M101 55h12l10 15h-22Z" data-c="paper" />
    {[52, 114].map((x) => <g key={x}><circle cx={x} cy="92" r="14" fill="var(--sys-surface)" /><circle cx={x} cy="92" r="11" data-c="deep" /><circle cx={x} cy="92" r="4" data-c="on" stroke="none" /></g>)}<path d="M8 48h12M4 62h14M10 76h9" data-c="dash" /></>,
  numbers: <>{ground}<rect x="34" y="66" width="20" height="38" rx="5" data-c="tint" /><rect x="60" y="52" width="20" height="52" rx="5" data-c="soft" /><rect x="86" y="58" width="20" height="46" rx="5" data-c="main" /><rect x="112" y="34" width="20" height="70" rx="5" data-c="deep" />
    <path d="m40 48 28-18 26 10 24-24" fill="none" stroke="var(--metal-gold)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="118" cy="16" r="6" data-c="gold" /></>,
  talk: <>{ground}<g transform="translate(0 -7)"><path d="M38 18h56a10 10 0 0 1 10 10v28a10 10 0 0 1-10 10H60L44 79V66h-6a10 10 0 0 1-10-10V28a10 10 0 0 1 10-10Z" data-c="main" /><path d="M42 35h42M42 48h26" data-c="pen" />
    <path d="M78 50h46a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10h-4v13l-15-13H78a10 10 0 0 1-10-10V60a10 10 0 0 1 10-10Z" data-c="soft" stroke="var(--sys-surface)" strokeWidth="4" />
    <path d="M101 81c-7-4.5-11-8.2-11-12.5a5.5 5.5 0 0 1 11-1.5 5.5 5.5 0 0 1 11 1.5c0 4.3-4 8-11 12.5Z" data-c="gold" /></g></>,
  gift: <>{ground}<g data-thing=""><path d="M80 40C70 18 48 16 48 28c0 9 14 12 32 12ZM80 40c10-22 32-24 32-12 0 9-14 12-32 12Z" fill="none" stroke="var(--metal-gold)" strokeWidth="6" strokeLinejoin="round" />
    <path d="M42 56h76v41a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8Z" data-c="main" /><path d="M42 56h26v49H50a8 8 0 0 1-8-8Z" data-c="on" opacity=".12" /><rect x="34" y="40" width="92" height="20" rx="6" data-c="deep" /><path d="M73 40h14v65H73Z" data-c="gold" /></g>{sparks([[30, 24, 6], [134, 26, 7], [26, 74, 4.5]])}</>,
  key: <g data-thing=""><circle cx="80" cy="30" r="18" fill="none" stroke="var(--metal-gold)" strokeWidth="11" /><path d="M75.6 54h8.8v53a3 3 0 0 1-3 3h-2.8a3 3 0 0 1-3-3ZM84 101h16v8H84ZM84 89h11v7H84Z" data-c="gold" /><rect x="71" y="52" width="18" height="8.5" rx="3" data-c="gold" />
    <circle cx="93" cy="43" r="8.5" fill="none" stroke="color-mix(in oklab, var(--sys-action-mark) 32%, var(--sys-surface))" strokeWidth="3" /><rect x="91" y="49" width="22" height="31" rx="3.5" data-c="main" /><path d="M96 63h12M96 70h8" stroke="var(--sys-ink-on-action)" strokeWidth="3" /></g>,
} satisfies Record<string, ReactNode>
export type SceneName = keyof typeof DRAWN
export const SCENES = Object.keys(DRAWN) as SceneName[]

export function Scene({ name, width = 160, className, ...rest }: { name: SceneName; width?: number } & Omit<SVGProps<SVGSVGElement>, 'name' | 'width'>): ReactElement {
  return <svg width={width} height={(width * 116) / 160} viewBox="0 0 160 116" aria-hidden="true" className={['bos-scene', className].filter(Boolean).join(' ')} {...rest}>{DRAWN[name]}</svg>
}
