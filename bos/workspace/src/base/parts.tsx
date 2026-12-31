// origin: siso build. What several pages draw the same way: a ground (a picture or a drawn one), faces, a word in its colour, a
// name you can type over, and the head of a page.
import { Children, cloneElement, Fragment, isValidElement, useContext, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Upload } from 'lucide-react'
import { getLocale, Live } from '@siso-blocks/bos/ui'
import { Backdrop, GROUNDS, isDrawnGround } from '@siso-blocks/bos'
import type { GroundName } from '@siso-blocks/bos/grounds'
import { STILLS, stillOf } from '@siso-blocks/bos/stills'
import { covers as masters } from './covers.ts'
import { Cover } from './cover-picture.tsx'
import { Who } from '../agents/face.tsx'
import { Ground as ArtGround, useFamily } from './art.tsx'
import { BarContext } from './bar.ts'
import { WHITE_GROUNDS, groundNameOf } from './cover.ts'
import { useHour } from './sky/living.tsx'
import { OwnPicture } from './sky/own.tsx'
import { WORLDS, isWorld } from './sky/worlds.ts'
import { Do, DoFiles, DoLink } from './do.tsx'
import type { Choice, Person } from './model.ts'
import { usePeople } from './box.ts'
import { GLYPHS, Glyph, TONE, TONES, readGlyph } from './glyph.tsx'
import { Pop } from './pop.tsx'
import { Toned } from './toned.tsx'
import { typedIn, useDraft } from './typed.ts'
import { useCovered } from './use-opened.ts'
import { useStrip } from './use-strip.ts'
import { usePictured } from './turn.ts'
import { fold, words } from './words.ts'

const useT = words(
  { worlds: 'Places that know the hour', living: 'Living', drawnNew: 'Drawn', covers: 'Covers', pictures: 'Pictures', things: 'Things on a plain colour', own: 'Use your own picture', none: 'Take it away', find: 'Search icons', colour: 'Colour', tooBig: 'That picture is over 8 MB. Choose a smaller one.', noPicture: 'That file is not a picture.' },
  { worlds: 'Nơi chốn theo giờ trong ngày', living: 'Chuyển động', drawnNew: 'Nền vẽ tay', covers: 'Ảnh bìa', pictures: 'Ảnh', things: 'Đồ vật trên nền trơn', own: 'Dùng ảnh của bạn', none: 'Bỏ đi', find: 'Tìm biểu tượng', colour: 'Màu', tooBig: 'Ảnh lớn hơn 8 MB. Hãy chọn ảnh nhỏ hơn.', noPicture: 'Tệp này không phải là ảnh.' },
)

/** What stands on the cover of a page nobody gave one: the thing its icon speaks of. */
const THING: Partial<Record<string, string>> = {
  Store: 'shopfront', Warehouse: 'shopfront', ShoppingBag: 'bag', Package: 'bag', PackageCheck: 'bag', Box: 'bag', Undo2: 'bag', Gift: 'shopping-bags', Tag: 'shopping-bags', Ticket: 'shopping-bags', Wallet: 'wallet', Banknote: 'wallet', Coins: 'wallet', Receipt: 'wallet', Calculator: 'wallet',
  CalendarDays: 'calendar', CalendarCheck: 'calendar', CalendarClock: 'calendar', Clock: 'alarm-clock', Sun: 'alarm-clock', Sunrise: 'alarm-clock', Moon: 'lantern', Sparkles: 'lantern', PartyPopper: 'lantern', MessageCircle: 'chat', Mail: 'chat', Megaphone: 'chat', Inbox: 'chat', Phone: 'phone', Bell: 'phone',
  Compass: 'map-pin', Map: 'map-pin', Route: 'map-pin', Globe: 'map-pin', Truck: 'taxi', Car: 'taxi', Bus: 'train', Plane: 'train', Coffee: 'coffee-cup', Utensils: 'noodle-bowl', ChefHat: 'noodle-bowl', Building2: 'hotel', Bed: 'hotel', Landmark: 'temple',
}
/** "harbour" is a picture of the kit, "ground:silk" one of the 26 house grounds, "clay:wallet" a thing on a plain colour,
 * "drawn:mesh" is a legacy drawn backdrop, anything else is an address. With no cover the page's icon says what stands there,
 * in the icon's own colour. "world:lake" is a place painted at eight hours. Living grounds move only where `live` is set
 * (the one open page): each needs a canvas of its own, and a browser gives out about sixteen. */
export function Ground({ cover, greeting, hour, icon, at = 50, className, deep, live }: { cover?: string; greeting?: boolean; /** The light of the hour lies over it: a picture of their own behind the greeting. */ hour?: boolean; icon?: string; at?: number; className?: string; deep?: boolean; live?: boolean }) {
  const cls = ['ws-ground', className].filter(Boolean).join(' '), gname = groundNameOf(cover), drawn = cover?.startsWith('drawn:') ? cover.slice(6) : '', { name, tone } = readGlyph(icon), Drawing = GLYPHS[name]!
  const master = cover?.startsWith('master:') ? masters.find((one) => one.id === cover.slice(7)) : undefined
  if (master || isWorld(cover) || (greeting && (!cover || cover === 'mountain road' || cover === 'first-light-harbour'))) return <Cover className={cls} master={master?.src} ground={cover} living={greeting} />
  if (gname) return <span className={cls} aria-hidden="true"><ArtGround name={gname as GroundName} still={!live} flat={!live} /></span>
  if (isDrawnGround(drawn)) return <span className={cls} aria-hidden="true"><Backdrop preview value={{ kind: 'drawn', name: drawn, tone: deep ? 'deep' : 'wash' }} /></span>
  const still = stillOf(cover?.startsWith('clay:') ? cover.slice(5) : cover || !icon ? undefined : THING[name])
  if (still || (icon && !cover)) return <span className={cls} data-still style={TONE[tone === 'neutral' ? 'action' : tone]} aria-hidden="true">{still ? <img src={still.url} alt="" loading="lazy" draggable={false} /> : <i><Drawing /></i>}</span>
  const url = GROUNDS.find((one) => one.name === cover)?.url ?? cover
  if (url && hour) return <OwnPicture className={cls} url={url} at={at} />
  if (url) return <Photo className={cls} url={url} at={at} deep={deep} side={groundSide(cover)} />
  return <span className={cls} aria-hidden="true"><Backdrop preview value={{ kind: 'drawn', name: 'contour', tone: 'wash' }} /></span>
}
/** A picture at the head of a page (`deep`) is there when its page is. On a line too slow for that, words made for a dark picture stand on the house's own dark till it comes. */
function Photo({ className, url, at, deep, side }: { className: string; url: string; at: number; deep?: boolean; side: string }) {
  usePictured(deep ? url : undefined)
  return <span className={className} data-photo={deep ? side : undefined} aria-hidden="true"><img src={url} alt="" style={{ objectPosition: `50% ${at}%` }} draggable={false} /></span>
}
export const groundSide = (cover?: string) => (cover?.startsWith('ground:') ? (WHITE_GROUNDS.has(cover.slice(7)) ? 'dark' : 'light') : cover?.startsWith('clay:') || isWorld(cover) ? 'light' : (GROUNDS.find((one) => one.name === cover)?.side ?? 'dark'))

/** Share one clock and one thumbnail catalogue across the list. Drawn backgrounds need no image. */
export function useSmallGround() {
  const all = useFamily('small'), { mix } = useHour()
  return (cover: string) => {
    if (/^(ground|drawn):/.test(cover)) return <Ground cover={cover} deep />
    const small = all?.smallOf(cover, mix.near)
    if (small && cover.startsWith('master:')) return <Toned small master={small} className="ws-ground" />
    const image = small ? <img src={small} alt="" loading="lazy" draggable={false} /> : null
    if (cover.startsWith('clay:')) return <span className="ws-ground" data-still style={TONE.action} aria-hidden="true">{image}</span>
    return <span className="ws-ground" data-photo={groundSide(cover)} aria-hidden="true">{image}</span>
  }
}

/** Reads a chosen picture small enough to keep with the page. */
export const readPicture = (file: Blob, widest = 1800): Promise<string> => createImageBitmap(file).then((picture) => {
  const scale = Math.min(1, widest / picture.width), sheet = document.createElement('canvas')
  sheet.width = Math.round(picture.width * scale); sheet.height = Math.round(picture.height * scale)
  sheet.getContext('2d')!.drawImage(picture, 0, 0, sheet.width, sheet.height); picture.close()
  return sheet.toDataURL('image/webp', .82)
})
export function PickGround({ value, onPick, business }: { business?: boolean; value?: string; onPick: (cover: string | undefined) => void }) {
  const t = useT(), vi = getLocale() === 'vi', [wrong, setWrong] = useState(''), grounds = useFamily('grounds'), list = grounds?.GROUND_LIST ?? [], small = useSmallGround()
  const living = list.filter((g) => g.kind === 'living'), drawn = list.filter((g) => g.kind === 'drawn'), covers = list.filter((g) => g.kind === 'cover')
  const read = async (file?: File) => { if (!file) return; if (file.size > 8_000_000) return setWrong(t.tooBig); try { onPick(await readPicture(file)) } catch { setWrong(t.noPicture) } }
  const one = (cover: string, name: string) => <button key={cover} type="button" aria-label={name} title={name} aria-pressed={value === cover} onClick={() => onPick(cover)}>{small(cover)}</button>
  return (
    <div className="ws-grounds">
      {business ? <><h3>{t.worlds}</h3><div>{WORLDS.map((place) => one(`world:${place.id}`, vi ? place.vi : place.en))}</div></> : null}
      <h3>{t.living}</h3><div>{living.map((g) => one(`ground:${g.name}`, vi ? g.vi : g.label))}</div>
      <h3>{t.drawnNew}</h3><div>{drawn.map((g) => one(`ground:${g.name}`, vi ? g.vi : g.label))}</div>
      <h3>{t.covers}</h3><div>{business ? masters.map((g) => one('master:' + g.id, vi ? g.vi : g.en)) : null}{covers.map((g) => one(`ground:${g.name}`, vi ? g.vi : g.label))}</div>
      <h3>{t.pictures}</h3><div>{GROUNDS.map((ground) => one(ground.name, vi && 'vi' in ground.about ? String(ground.about.vi) : ground.about.en))}</div>
      <h3>{t.things}</h3><div>{STILLS.map((still) => one(`clay:${still.name}`, still.about[vi ? 'vi' : 'en']))}</div>
      {wrong ? <p role="alert">{wrong}</p> : null}
      <footer><label className="ws-quiet"><Upload aria-hidden="true" />{t.own}<input type="file" accept="image/*" className="sr-only" onChange={(event) => void read(event.target.files?.[0])} /></label>{value ? <button type="button" className="ws-quiet" onClick={() => onPick(undefined)}>{t.none}</button> : null}</footer>
    </div>
  )
}
export function PickIcon({ icon, or, onPick, size = 18, label, className }: { icon?: string; or?: string; onPick: (icon: string) => void; size?: number; label: string; className?: string }) {
  const t = useT(), now = readGlyph(icon, or), [asked, setAsked] = useState('')
  return (
    <Pop label={label} className="ws-icons" trigger={<button type="button" className={['ws-icon-button', className].filter(Boolean).join(' ')} aria-label={label}><Glyph icon={icon} or={or} size={size} tile /></button>}>
      <label className="ws-pick-find"><input autoFocus value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} /></label>
      <div className="ws-tones" role="group" aria-label={t.colour}>{TONES.map((tone) => <button key={tone} type="button" aria-label={tone} aria-pressed={now.tone === tone} style={TONE[tone]} onClick={() => onPick(`${now.name}:${tone}`)} />)}</div>
      <div className="ws-icon-grid" style={TONE[now.tone]}>{Object.keys(GLYPHS).filter((name) => fold(name).includes(fold(asked.trim()))).map((name) => <button key={name} type="button" aria-label={name} title={name} aria-pressed={now.name === name} onClick={() => onPick(`${name}:${now.tone}`)}><Glyph icon={`${name}:${now.tone}`} size={18} /></button>)}</div>
    </Pop>
  )
}

const leftWord = () => (getLocale() === 'vi' ? 'đã nghỉ việc' : 'left')
export function Faces({ ids, size = 24, most = 4, names }: { ids: string[]; size?: number; most?: number; /** One person: the name beside the face. */ names?: boolean }) {
  const people = usePeople(), found = ids.map((id) => people.get(id)).filter((one): one is Person => !!one)
  if (!found.length) return null
  return <span className="ws-faces" title={found.map((one) => (one.left ? `${one.name}, ${leftWord()}` : one.name)).join(', ')}>{found.slice(0, most).map((one) => <Who key={one.id} person={one} size={size} className={one.left ? 'ws-left-face' : undefined} />)}{found.length > most ? <i style={{ inlineSize: size, blockSize: size }}>+{found.length - most}</i> : null}{names && found.length === 1 ? <span>{found[0]!.name}</span> : <span className="sr-only">{found.map((one) => one.name).join(', ')}</span>}</span>
}
export function Tag({ choice, dot }: { choice?: Choice; dot?: boolean }) { return choice ? <span className="ws-tag" data-dot={dot || undefined} style={TONE[choice.tone]}><Live>{choice.label}</Live></span> : null }

/** A name typed over where it stands. Enter leaves it, Escape puts the old one back. */
export function EditName({ value, onChange, placeholder, label, className, readOnly, first, onEnter }: { value: string; onChange: (value: string) => void; placeholder: string; label: string; className?: string; readOnly?: boolean; /** It was made a moment ago and has no name: the first thing to do is to give it one. */ first?: boolean; onEnter?: () => void }) {
  const [draft, setDraft] = useDraft((said) => { if (said !== value) onChange(said) }), shown = draft ?? value
  const keep = (event: FocusEvent<HTMLTextAreaElement>) => { const said = readOnly ? null : typedIn(event.currentTarget, value); setDraft(null); if (said !== null) onChange(said.replace(/\n/g, ' ')) }
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => { if (event.nativeEvent.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); onEnter?.() } else if (event.key === 'Escape') { setDraft(null); const at = event.currentTarget; queueMicrotask(() => at.blur()) } }
  return <span className={['ws-name', className].filter(Boolean).join(' ')} data-words={shown || placeholder}><textarea rows={1} aria-label={label} value={shown} placeholder={placeholder} readOnly={readOnly} autoFocus={first || undefined} spellCheck={false} onChange={(event) => setDraft(event.target.value.replace(/\n/g, ' '))} onBlur={keep} onKeyDown={keys} /></span>
}

const each = (children: ReactNode, under = ''): ReactNode[] => Children.toArray(children).flatMap((one) => {
  if (!isValidElement<{ children?: ReactNode }>(one)) return [one]
  // Each group counts its own from nought: with the group's name before it, two of them stay two.
  const key = under + one.key
  return (one.type === Fragment || one.type === 'span') && one.props.children ? each(one.props.children, key) : [cloneElement(one, { key })]
})
/** One press with a picture of its own, or the menu of the rest: what is still known by its picture where there is no room for words. */
const isPress = (one: ReactNode) => isValidElement<{ items?: unknown }>(one) && (one.type === Do || one.type === DoLink || one.type === DoFiles || (Array.isArray(one.props.items) && one.props.items.some((item) => !!item && typeof item === 'object' && 'onSelect' in item)))
/** The head of a page that is a list: its name, one line, and what can be done. */
export function Head({ title, reference, line, act, children }: { title: string; reference?: boolean; line?: ReactNode; /** @deprecated Older installed pages may request a mark. The frame now chooses it. */ mark?: boolean; /** The one thing to do that opens something of its own: always in the bar. A plain `Do` among the children finds its way there by itself. */ act?: ReactNode; children?: ReactNode }) {
  const bar = useContext(BarContext), covered = useCovered(), strip = useStrip<HTMLDivElement>(title); if (covered) return null
  // In a frame with a bar on top the name goes there, and so do the buttons. A phone's bar has room for two presses without their words; the rest stays on the page.
  if (bar) {
    const all = bar.low ? each(children) : [], up = all.filter(isPress), rest = up.length > 2 ? all : all.filter((one) => !isPress(one)), does = (some: ReactNode, track?: boolean) => <div ref={track ? strip : undefined} className="ws-head-do">{some}</div>
    return <>
      {bar.name ? createPortal(<><h1 data-long={title.length > (bar.low && up.length === 2 ? 13 : 17) ? '' : undefined} {...(reference ? { translate: "no", className: "notranslate" } as const : {})}>{title}</h1>{line ? <p>{line}</p> : null}</>, bar.name) : null}
      {bar.does && (act || (bar.low ? up.length && up.length < 3 : children)) ? createPortal(does(<>{bar.low ? (up.length < 3 ? up : null) : children}{act}</>, !bar.low), bar.does) : null}
      {bar.low && rest.length ? <div className="ws-head" data-low="">{does(rest, true)}</div> : null}
    </>
  }
  return <header className="ws-head"><div><h1 {...(reference ? { translate: "no", className: "notranslate" } as const : {})}>{title}</h1>{line ? <p>{line}</p> : null}</div>{children || act ? <div ref={strip} className="ws-head-do">{children}{act}</div> : null}</header>
}
