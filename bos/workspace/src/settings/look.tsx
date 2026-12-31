// origin: siso build. How the business looks, all of it from one logo or one colour: the page round you changes as you pick, and the
// scene beside it shows what you do not see from here. The other half of the day, the front page in a customer's hand, a bill.
import { useState, type DragEvent } from 'react'
import { Bell, CalendarDays, Globe, ImageUp, Lock, Trash2, Truck, UserRound } from 'lucide-react'
import { usePersonal } from '../yours/use-personal.ts'
import { CORNERS, DaySwitch, FACES, FRAMES, GLOWS, ICONS, LETTERS, LOOKS, LogoMark, SHEETS, SIDES, SPACINGS, STYLES, faceDress, isWord, styleOf, usePageMode, wearLook, type Letters, type Style } from '@siso-blocks/bos'
import { Switch, portraitOf, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { House } from '../base/model.ts'
import { Ground, PickGround } from '../base/parts.tsx'
import { Marked } from '../base/marked.tsx'
import { Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { OwnColour, SecondColour } from './own-colour.tsx'
import Scene from './scene.tsx'
import { StyleCard } from './style-card.tsx'
import { wearsOf } from '../dress/index.ts'
import { pour, spot } from './pour.ts'
import { takeLogo } from './take-logo.ts'
import './look.css'

const useT = words(
  { style: 'Style', fine: 'Every part by itself', corners: 'Corners', sharp: 'Sharp', soft: 'Soft', spacing: 'Air', close: 'Close', normal: 'Normal', open: 'Open', sheet: 'Page', white: 'White', tint: 'Tinted', glow: 'Light', plainGlow: 'Plain', lit: 'Lit', kept: '{who} looks after how this looks.', s_night: 'Night', s_bright: 'Bright', s_studio: 'Studio', s_paper: 'Paper', s_gentle: 'Gentle', s_press: 'Press', s_gallery: 'Gallery', s_club: 'Club', logo: 'Logo', drop: 'Drop your logo here', or: 'or press to choose it', wait: 'Reading it', bad: 'There is no logo in that file. Try a PNG, an SVG or a photo of it.', away: 'Take it away', other: 'Another one', site: 'Take it all from your website', colour: 'Colour', frame: 'Frame', night: 'Night', full: 'Your colour', pale: 'Pale', side: 'At the side', bar: 'Side bar', deep: 'Your colour, deep', icons: 'Icons', iconsMove: 'Icons move', sounds: 'Sounds', faces: 'People without a photo', drawn: 'Drawn', two: 'Letters', wears: 'Your own people wear your shirt and logo. Customers keep their own.', tone: 'Two tones', line: 'Lines', letters: 'Headings', lively: 'Lively', plain: 'Plain', bookish: 'Bookish', editorial: 'Editorial', round: 'Round', tall: 'Tall', wide: 'Wide', light: 'Day or night', system: 'Follow this device', ground: 'Picture', change: 'Change it', none: 'Name' },
  { style: 'Phong cách', fine: 'Chỉnh từng phần', corners: 'Góc', sharp: 'Vuông', soft: 'Mềm', spacing: 'Độ thoáng', close: 'Khít', normal: 'Vừa', open: 'Thoáng', sheet: 'Trang', white: 'Trắng', tint: 'Pha màu', glow: 'Ánh sáng', plainGlow: 'Phẳng', lit: 'Sáng viền', kept: '{who} giữ giao diện này.', s_night: 'Đêm', s_bright: 'Rực rỡ', s_studio: 'Xưởng', s_paper: 'Giấy', s_gentle: 'Dịu', s_press: 'Nhà in', s_gallery: 'Phòng tranh', s_club: 'Câu lạc bộ', logo: 'Logo', drop: 'Thả logo của bạn vào đây', or: 'hoặc bấm để chọn', wait: 'Đang đọc', bad: 'Không thấy logo trong tệp này. Hãy thử PNG, SVG hoặc một tấm ảnh chụp.', away: 'Bỏ logo', other: 'Chọn logo khác', site: 'Lấy tất cả từ trang web của bạn', colour: 'Màu', frame: 'Khung', night: 'Đêm', full: 'Màu của bạn', pale: 'Nhạt', side: 'Ở bên cạnh', bar: 'Thanh bên', deep: 'Màu của bạn, đậm', icons: 'Biểu tượng', iconsMove: 'Biểu tượng chuyển động', sounds: 'Âm thanh', faces: 'Người chưa có ảnh', drawn: 'Hình vẽ', two: 'Chữ cái', wears: 'Người của bạn mặc áo và logo của bạn. Khách giữ áo của họ.', tone: 'Hai sắc', line: 'Nét mảnh', letters: 'Tiêu đề', lively: 'Sống động', plain: 'Giản dị', bookish: 'Cổ điển', editorial: 'Báo chí', round: 'Tròn', tall: 'Cao', wide: 'Rộng', light: 'Sáng hay tối', system: 'Theo thiết bị này', ground: 'Ảnh', change: 'Đổi', none: 'Tên' },
)

export default function Look({ boss }: { boss: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), personal = usePersonal(), dark = usePageMode() === 'dark', { toast } = useToast()
  const [over, setOver] = useState(false), [busy, setBusy] = useState(false), [draft, setDraft] = useState<string | null>(null)
  const found = house.logo?.colours ?? [], people = useAll('person').filter((one) => !one.agent && !one.left)
  /** Two of their own people and one of their customers, as each way draws them. */
  const shown = [people[0]?.name ?? t.none, people[1]?.name ?? house.name, box.all('thread')[0]?.who.name ?? '?'], isOurs = (name: string) => name !== shown[2]
  const set = (part: Partial<House>) => box.patch('house', 'house', part), look = draft ?? house.look, mine = boss && !house.keeps, style = styleOf(house), letters: Letters = house.letters ?? (house.look === 'iris' ? 'plain' : ['claret', 'brass', 'olive'].includes(house.look) ? 'bookish' : 'lively')
  const wear = (event: Parameters<typeof spot>[0], part: Partial<House>) => pour(spot(event), () => { setDraft(null); set(part) })
  const take = async (file: File | undefined, at: { x: number; y: number }) => {
    if (!file || busy) return
    setBusy(true)
    const got = await takeLogo(file).catch(() => null); setBusy(false)
    if (!got) return void toast({ type: 'error', title: t.bad })
    pour(at, () => { setDraft(null); set({ logo: got.logo, ...wearsOf(got.colours) }) })
  }
  const dropped = (event: DragEvent) => { event.preventDefault(); setOver(false); if (mine) void take(event.dataTransfer.files[0], { x: event.clientX, y: event.clientY }) }
  return (
    <div className="ws-yours" data-over={over || undefined} onDragOver={(event) => { if (!event.dataTransfer.types.includes('Files')) return; event.preventDefault(); if (!over) setOver(true) }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(false) }} onDrop={dropped}>
      <div className="ws-yours-picks">
      <fieldset className="ws-yours-picks" disabled={!mine}>
        {house.keeps ? <p className="ws-yours-kept"><Lock aria-hidden="true" />{t.kept.replace('{who}', house.keeps)}</p> : null}
        <div className="ws-yours-logo" data-has={!!house.logo || undefined} aria-busy={busy}>
          <label><input type="file" accept="image/*,.svg" className="sr-only" disabled={!mine || busy} onChange={(event) => { const at = spot({ currentTarget: event.currentTarget.parentElement }); void take(event.target.files?.[0], at); event.target.value = '' }} />
            {house.logo ? <><span className="ws-yours-day"><LogoMark of={house.logo} on="day" name={t.logo} size={isWord(house.logo) ? 40 : 58} /></span><span className="ws-yours-night"><LogoMark of={house.logo} on="night" name="" size={isWord(house.logo) ? 40 : 58} /></span><b>{busy ? t.wait : t.other}</b></>
              : <><ImageUp aria-hidden="true" /><b>{busy ? t.wait : t.drop}</b><small>{t.or}</small></>}</label>
          {house.logo ? <button type="button" className="ws-quiet" title={t.away} aria-label={t.away} onClick={() => set({ logo: undefined })}><Trash2 aria-hidden="true" /></button> : null}
          {mine ? <a className="ws-quiet" href={to('begin', 'website')}><Globe aria-hidden="true" />{t.site}</a> : null}
        </div>
        <section><h3>{t.style}</h3><div className="ws-styles">{(Object.keys(STYLES) as Style[]).map((one) => <StyleCard key={one} id={one} look={look} second={house.second} name={t[`s_${one}`]} on={style === one} onPick={(event) => wear(event, STYLES[one])} />)}</div></section>
        <section><h3>{t.colour}</h3>
          <OwnColour look={look} found={found} onTry={(hex) => { setDraft(hex); wearLook(hex, house.letters, house) }} onPick={(hex, event) => { if (event) wear(event, { look: hex }); else { setDraft(null); set({ look: hex }) } }} />
          <div className="ws-looks">{LOOKS.map((one) => <button key={one} type="button" data-look={one} aria-label={one} title={one} aria-pressed={look === one} onClick={(event) => wear(event, { look: one })}><i /><i /><i /></button>)}</div>
          <SecondColour second={house.second} found={found.slice(1)} onPick={(second) => set({ second })} />
        </section>
        <section><h3>{t.ground}</h3><div className="ws-ground-now"><Ground cover={house.ground} deep /><Pop label={t.ground} className="ws-pop-grounds" trigger={<button type="button" className="ws-do">{t.change}</button>}><PickGround business value={house.ground} onPick={(ground) => set({ ground: ground ?? 'drawn:contour', groundChosen: true })} /></Pop></div></section>
        <details className="ws-yours-fine"><summary>{t.fine}</summary><div>
        <section><h3>{t.frame}</h3><div className="ws-yours-frames">{FRAMES.map((one) => <button key={one} type="button" data-frame={one} aria-pressed={(house.frame ?? 'night') === one} onClick={(event) => wear(event, { frame: one })}><i aria-hidden="true"><i /><i /></i>{one === 'colour' ? t.full : t[one]}</button>)}</div></section>
        {house.frame === 'side' ? <section><h3>{t.bar}</h3><div className="ws-yours-cut">{SIDES.map((one) => <button key={one} type="button" data-side-pick={one} aria-pressed={(house.side ?? 'soft') === one} onClick={(event) => wear(event, { side: one })}><i aria-hidden="true" />{one === 'soft' ? t.white : t.deep}</button>)}</div></section> : null}
        <section><h3>{t.corners}</h3><div className="ws-yours-cut">{CORNERS.map((one) => <button key={one} type="button" data-corners={one} aria-pressed={(house.corners ?? 'soft') === one} onClick={() => set({ corners: one })}><i aria-hidden="true" />{t[one]}</button>)}</div></section>
        <section><h3>{t.sheet}</h3><div className="ws-yours-cut">{SHEETS.map((one) => <button key={one} type="button" data-sheet={one} aria-pressed={(house.sheet ?? 'white') === one} onClick={() => set({ sheet: one })}><i aria-hidden="true" />{t[one]}</button>)}</div></section>
        <section><h3>{t.glow}</h3><div className="ws-yours-cut">{GLOWS.map((one) => <button key={one} type="button" data-glow-pick={one} aria-pressed={(house.glow ?? 'plain') === one} onClick={() => set({ glow: one })}><i aria-hidden="true" />{one === 'plain' ? t.plainGlow : t.lit}</button>)}</div></section>
        <section><h3>{t.letters}</h3><div className="ws-yours-letters">{LETTERS.map((one) => <button key={one} type="button" data-letters={one} aria-pressed={letters === one} title={t[one]} onClick={() => set({ letters: one })}><b>{house.name || t.none}</b><small>{t[one]}</small></button>)}</div></section>
        <section><h3>{t.icons}</h3><div className="ws-yours-icons">{ICONS.map((one) => <button key={one} type="button" data-icons={one} aria-pressed={(house.icons ?? 'tone') === one} onClick={() => set({ icons: one })}><i aria-hidden="true"><Truck /><CalendarDays /><UserRound /><Bell /></i>{one === 'colour' ? t.full : t[one]}</button>)}</div><label className="ws-line" style={{ marginBlockStart: 12 }}>{t.iconsMove}<Switch checked={house.iconsMove !== false} hideLabel label={t.iconsMove} onCheckedChange={(on: boolean) => set({ iconsMove: on })} /></label><label className="ws-line" style={{ marginBlockStart: 8 }}>{t.sounds}<Switch checked={house.sounds === true} hideLabel label={t.sounds} onCheckedChange={(on: boolean) => { set({ sounds: on }); if (on) void import('@siso-blocks/bos/sounds').then((m) => { m.setSoundsEnabled(true); m.playSound('toggle-on') }) }} /></label></section>
        <section><h3>{t.faces}</h3><div className="ws-yours-icons ws-yours-faces">{FACES.map((one) => <button key={one} type="button" data-faces={one} aria-pressed={(house.faces ?? 'drawn') === one} onClick={() => set({ faces: one })}><i aria-hidden="true">{shown.map((name, at) => <img key={at} src={portraitOf(name, faceDress({ ...house, look, faces: one }, isOurs) ?? {})} alt="" draggable={false} />)}</i>{one === 'house' ? t.full : one === 'letters' ? t.two : t.drawn}</button>)}</div>{house.faces === 'house' ? <p>{t.wears}</p> : null}</section>
        </div></details>
      </fieldset>
      <fieldset className="ws-yours-picks" disabled={personal.locked || personal.safe}>
        <section className="ws-yours-light"><h3>{t.light}</h3><DaySwitch dark={dark} onDark={(on) => personal.change('app.mode', on ? 'dark' : 'light')} /><label className="ws-line">{t.system}<Switch checked={personal.mode === 'system'} hideLabel label={t.system} onCheckedChange={(on: boolean) => personal.change('app.mode', on ? 'system' : dark ? 'dark' : 'light')} /></label></section>
        <section><h3>{t.spacing}</h3><div className="ws-yours-cut">{SPACINGS.map((one) => <button key={one} type="button" data-air={one} aria-pressed={(personal.spacing ?? 'normal') === one} onClick={() => personal.change('app.spacing', one)}><i aria-hidden="true"><i /><i /><i /></i>{t[one]}</button>)}</div></section>
      </fieldset>
      </div>
      <Scene look={look} dark={dark} />
      {over ? <p className="ws-yours-over" aria-hidden="true"><Marked id="emptyPhoto" icon={<ImageUp aria-hidden="true" />} size={56} />{t.drop}</p> : null}
    </div>
  )
}
