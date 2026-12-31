// uihub: ours — a grey master in the colour of a house, in daylight or at night. Its light is always warm: a second colour of the house never comes in.
import { useId } from 'react'
import { colourOf, useMedia } from '@siso-blocks/bos'
import { useHouse } from './box.ts'
import { usePictured } from './turn.ts'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i]! - v) * t)

/** `small`: one of a list. It comes when it comes, and no page waits for it. */
export function Toned({ master, small, className }: { master: string; small?: boolean; className: string }) {
  const id = useId(), house = useHouse(), system = useMedia('(prefers-color-scheme: dark)')
  const dark = house.mode === 'dark' || (house.mode === 'system' && system)
  const base = rgb(colourOf(house.look)), accent = rgb('#ffcd86'), paper = [255, 248, 236]
  const shade = mix([1, 3, 9], base, .16), cool = mix(base, [18, 44, 89], .65), lamp = mix(accent, cool, .25)
  const ramp = dark
    ? [mix(shade, [0, 1, 7], .54), mix(shade, cool, .09), mix(shade, cool, .35), mix(shade, cool, .65), cool, mix(cool, [105, 157, 215], .28), mix(cool, [138, 185, 234], .55), mix(cool, lamp, .74), mix(lamp, paper, .55)]
    : [shade, mix(shade, base, .19), mix(shade, base, .57), base, mix(base, accent, .31), mix(base, accent, .63), accent, mix(accent, paper, .48), paper]
  const channel = (i: number) => ramp.map((color) => (color[i]! / 255).toFixed(5)).join(' ')
  usePictured(small ? undefined : master)
  return <span className={className} data-photo="light" aria-hidden="true">
    <svg width="0" height="0" style={{ position: 'absolute' }}><defs>
      <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
        <feColorMatrix type="saturate" values="0" /><feComponentTransfer><feFuncR type="table" tableValues={channel(0)} /><feFuncG type="table" tableValues={channel(1)} /><feFuncB type="table" tableValues={channel(2)} /></feComponentTransfer>
      </filter>
    </defs></svg>
    <img src={master} alt="" loading={small ? 'lazy' : undefined} draggable={false} style={{ filter: `url(#${id})` }} />
  </span>
}
