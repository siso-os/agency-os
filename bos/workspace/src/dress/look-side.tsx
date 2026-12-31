// origin: siso build. The look, in the studio: style, colour, the place behind the greeting, how close rows stand, corners and headings.
// Nothing here says what it would look like: the page beside it shows it.
import { ImageUp } from 'lucide-react'
import { CORNERS, DaySky, LETTERS, LOOKS, LogoMark, SPACINGS, STYLES, colourOf, isWord, styleOf, worn, type Style } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import { useSmallGround } from '../base/parts.tsx'
import { triedOn, type Tried } from '../base/trying.ts'
import { words } from '../base/words.ts'
import { OwnColour, SecondColour, StyleCard } from '../settings/door.ts'
import { usePersonal } from '../yours/index.ts'
import { choices } from './colours.ts'
import { usePlaces } from './places.ts'
import { useRest } from './rest.ts'
import { show, useStage } from './moment.ts'

const useT = words(
  { logo: 'Your logo', logoLine: 'Choose it, or drop it on any page. The whole app takes its colours.', pick: 'Choose a logo', other: 'Another one', style: 'Style', colour: 'Colour', place: 'Behind the greeting', rows: 'Rows', close: 'Tight', normal: 'Normal', open: 'Airy', corners: 'Corners', sharp: 'Sharp', soft: 'Soft', round: 'Round', letters: 'Headings', lively: 'Lively', plain: 'Plain', bookish: 'Bookish', editorial: 'Editorial', tall: 'Tall', wide: 'Wide', light: 'Day or night, for you', day: 'Day', auto: 'Auto', autoLine: 'Goes with your device', night: 'Night', bright: 'Bright', studio: 'Studio', paper: 'Paper', gentle: 'Gentle', press: 'Press', gallery: 'Gallery', club: 'Club', kept: '{who} looks after how this looks.' },
  { logo: 'Logo của bạn', logoLine: 'Chọn tệp, hoặc thả vào bất kỳ trang nào. Cả ứng dụng sẽ mang màu của logo.', pick: 'Chọn logo', other: 'Chọn logo khác', style: 'Phong cách', colour: 'Màu', place: 'Phía sau lời chào', rows: 'Các dòng', close: 'Khít', normal: 'Vừa', open: 'Thoáng', corners: 'Góc', sharp: 'Vuông', soft: 'Mềm', round: 'Tròn', letters: 'Tiêu đề', lively: 'Sống động', plain: 'Giản dị', bookish: 'Cổ điển', editorial: 'Báo chí', tall: 'Cao', wide: 'Rộng', light: 'Sáng hay tối, cho riêng bạn', day: 'Ngày', auto: 'Tự động', autoLine: 'Theo thiết bị của bạn', night: 'Đêm', bright: 'Rực rỡ', studio: 'Xưởng', paper: 'Giấy', gentle: 'Dịu', press: 'Nhà in', gallery: 'Phòng tranh', club: 'Câu lạc bộ', kept: '{who} giữ giao diện này.' },
)
/** Auto is what stands when nobody chose: the sky of the device, drawn as half of each. */
const LIGHTS = [['light', 'day'], ['dark', 'night'], ['system', 'auto']] as const
/** `onLogo`: they want to choose one; the wave starts from here. */
export default function LookSide({ boss, onLogo }: { boss: boolean; onLogo: (from: Element) => void }) {
  const t = useT(), box = useBox(), house = useHouse(), stage = useStage(), personal = usePersonal(), places = usePlaces(), small = useSmallGround(), { over, take } = useRest(), locked = personal.locked || personal.safe
  const found = choices(stage.is === 'tried' && stage.colours.length ? stage.colours : house.logo?.colours ?? []), style = styleOf(house), air = triedOn(box)?.spacing ?? personal.spacing ?? 'normal'
  const dot = (look: string) => <button key={look} type="button" className="ws-dp-dot" title={look} aria-label={`${t.colour} ${look}`} aria-pressed={house.look === look} style={{ background: colourOf(look) }} {...over({ look })} onClick={(event) => { take({ look }, event) }} />
  const cut = <K extends 'corners' | 'spacing'>(name: K, all: readonly NonNullable<Tried[K]>[], now: string, says: string) => <div className="ws-dp-cut" role="group" aria-label={says}>{all.map((one) => <button key={one} type="button" aria-pressed={now === one} data-cut={one} {...over({ [name]: one })} onClick={(event) => { take({ [name]: one }, event) }}><i aria-hidden="true"><i /><i /><i /></i>{t[one as 'soft']}</button>)}</div>
  return <>
    {boss ? <>
      <section className="ws-dp-logo"><h3>{t.logo}</h3>
        <button type="button" onClick={(event) => { onLogo(event.currentTarget) }}>{house.logo ? <span><LogoMark of={house.logo} on="night" name="" size={isWord(house.logo) ? 24 : 34} /></span> : <ImageUp aria-hidden="true" />}<b>{house.logo ? t.other : t.pick}</b></button>
        {house.logo ? null : <p>{t.logoLine}</p>}
      </section>
      <section><h3>{t.colour}</h3><div className="ws-dp-dots" role="group" aria-label={t.colour}>
{LOOKS.map(dot)}</div>
        <OwnColour look={house.look} found={found} onTry={(look) => { show(box, { look }) }} onPick={(look, event) => { take({ look }, event ?? {}) }} />
        <SecondColour second={house.second} found={found.filter((one) => one !== house.look)} onTry={(second) => { show(box, { second }) }} onPick={(second, event) => { take({ second }, event ?? {}) }} />
      </section>
      <section><h3>{t.place}</h3><div className="ws-dp-places">{places.map(({ ground, name }) => <button key={ground} type="button" aria-pressed={house.ground === ground} {...over({ ground, groundChosen: true })} onClick={(event) => { take({ ground, groundChosen: true }, event) }}>{small(ground)}<b>{name}</b></button>)}</div></section>
      <section><h3>{t.style}</h3><div className="ws-styles">{(Object.keys(STYLES) as Style[]).map((one) => <div key={one} {...over(STYLES[one])}><StyleCard id={one} look={house.look} second={house.second} name={t[one]} on={style === one} onPick={(event) => { take(STYLES[one], event) }} /></div>)}</div></section>
      <section><h3>{t.letters}</h3><div className="ws-dp-letters" role="group" aria-label={t.letters}>{LETTERS.map((letters) => <button key={letters} type="button" aria-pressed={house.letters === letters} {...over({ letters })} onClick={(event) => { take({ letters }, event) }}><i aria-hidden="true" {...worn(house.look, letters, {})}>Aa</i>{t[letters]}</button>)}</div></section>
      <section><h3>{t.corners}</h3>{cut('corners', CORNERS, house.corners ?? 'soft', t.corners)}</section>
    </> : house.keeps ? <p>{t.kept.replace('{who}', house.keeps)}</p> : null}
    {locked ? null : <>
      <section><h3>{t.rows}</h3>{cut('spacing', SPACINGS, air, t.rows)}</section>
      <section><h3>{t.light}</h3><div className="ws-dp-cut" role="group" aria-label={t.light}>{LIGHTS.map(([mode, name]) => <button key={mode} type="button" aria-pressed={personal.mode === mode} title={mode === 'system' ? t.autoLine : undefined} onClick={() => { personal.change('app.mode', mode) }}><span className="ws-dp-sky" aria-hidden="true">{mode === 'dark' ? null : <DaySky dark={false} />}{mode === 'light' ? null : <DaySky dark />}</span>{t[name]}</button>)}</div></section>
    </>}
  </>
}
