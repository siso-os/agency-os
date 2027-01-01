// origin: siso build. Chooses neutral room, category stage, and promise banner photographs from the shop's own English or Vietnamese words.
// A house's own picture always wins. Nothing here invents copy or promises.
import { fold } from '../../base/fold.ts'
import { SHOP_BANNERS, SHOP_ROOMS, SHOP_STAGES, SHOP_WIDE, type ResponsivePic, type ShopBannerKind, type ShopRoomKind, type ShopRoomPics, type ShopStageKind } from '@siso-blocks/bos/pictures/shop'
import { own, type Lang } from './now.ts'
import type { PromiseCard } from './shell.ts'
import type { Group } from '../goods.ts'
import type { Corner, Lineup, Scene, Shopfront, Stage } from '../settings.ts'

/** Check whether any English or Vietnamese word/phrase appears as whole words in `text`.
 * When `text` carries Vietnamese diacritics, compare NFC-lowercased letters so "Kế toán" never matches "kệ".
 * When `text` is plain ASCII, fold both sides so unaccented Vietnamese ("ke sach", "phong khach") still matches. */
function hasWord(text: string, words: readonly string[]): boolean {
  const hasMarks = /[^\x00-\x7f]/.test(text)
  if (hasMarks) {
    const clean = ` ${text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
    if (clean.length < 3) return false
    return words.some((word) => clean.includes(` ${word.normalize('NFC').toLowerCase()} `))
  }
  const clean = ` ${fold(text).replace(/[^a-z0-9]+/g, ' ').trim()} `
  if (clean.length < 3) return false
  return words.some((word) => clean.includes(` ${fold(word)} `))
}

const ROOM_WORDS: readonly (readonly [ShopRoomKind, readonly string[]])[] = [
  ['living', ['living', 'living room', 'lounge', 'sofa', 'phòng khách', 'ghế sofa']],
  ['kitchen', ['kitchen', 'cook', 'cooking', 'bếp', 'nhà bếp', 'phòng bếp', 'nấu ăn']],
  ['bedroom', ['bedroom', 'bed', 'phòng ngủ', 'giường']],
  ['bathroom', ['bathroom', 'bath', 'phòng tắm', 'nhà tắm']],
]

export function roomKindFor(scene: Pick<Scene, 'id' | 'title'>): ShopRoomKind | null {
  const hay = [scene.id, scene.title?.en, scene.title?.vi].filter(Boolean).join(' ')
  if (!hay.trim()) return null
  for (const [kind, words] of ROOM_WORDS) if (hasWord(hay, words)) return kind
  return null
}

/** Room backdrop for a scene: house's own `Scene.picture` / `pictureEvening` first, else matched kit room, else null (plain wall). */
export function roomPicsFor(scene: Pick<Scene, 'id' | 'title' | 'picture' | 'pictureEvening' | 'pictureNight'>): { day: ResponsivePic | string; evening?: ResponsivePic | string; night?: string; own: boolean } | null {
  if (scene.picture) return { day: scene.picture, ...(scene.pictureEvening ? { evening: scene.pictureEvening, ...(scene.pictureNight ? { night: scene.pictureNight } : {}) } : {}), own: true }
  const kind = roomKindFor(scene)
  if (!kind) return null
  const kit: ShopRoomPics = SHOP_ROOMS[kind]
  return { day: kit.day, ...(kit.evening ? { evening: kit.evening } : {}), own: false }
}

const STAGE_WORDS: readonly (readonly [ShopStageKind, readonly string[]])[] = [
  ['rugs', ['rug', 'rugs', 'carpet', 'carpets', 'mat', 'mats', 'thảm']],
  ['light', ['light', 'lights', 'lighting', 'lamp', 'lamps', 'pendant', 'chandelier', 'đèn', 'chiếu sáng']],
  ['bath', ['bath', 'bathroom', 'towel', 'towels', 'shower', 'mirror', 'mirrors', 'soap', 'phòng tắm', 'nhà tắm', 'khăn', 'gương']],
  ['garden', ['garden', 'outdoor', 'outdoors', 'patio', 'terrace', 'plant', 'plants', 'vườn', 'ngoài trời', 'sân vườn']],
  ['bedroom', ['bedroom', 'bed', 'beds', 'mattress', 'duvet', 'pillow', 'pillows', 'giường', 'phòng ngủ', 'nệm', 'đệm', 'chăn ga']],
  ['storage', ['storage', 'shelf', 'shelves', 'bookcase', 'cabinet', 'wardrobe', 'drawer', 'drawers', 'lưu trữ', 'kệ', 'tủ', 'ngăn kéo']],
  ['dining', ['tables', 'dining', 'coffee table', 'desk', 'desks', 'stool', 'stools', 'bàn ghế', 'bàn ăn', 'bàn trà', 'bàn làm việc', 'phòng ăn', 'ghế đẩu']],
  ['kitchen', ['kitchen', 'cook', 'cooking', 'pan', 'pans', 'pot', 'pots', 'kettle', 'coffee', 'oven', 'blender', 'bếp', 'nồi', 'chảo', 'ấm', 'cà phê', 'máy xay', 'nướng']],
  ['table', ['table', 'plate', 'plates', 'cup', 'cups', 'mug', 'mugs', 'bowl', 'bowls', 'dish', 'dishes', 'glass', 'cutlery', 'bàn', 'chén', 'bát', 'đĩa', 'ly', 'cốc']],
  ['living', ['living', 'living room', 'sofa', 'sofas', 'lounge', 'armchair', 'armchairs', 'chair', 'chairs', 'cushion', 'cushions', 'curtain', 'curtains', 'phòng khách', 'ghế', 'rèm', 'gối']],
]

export function stageKindFor(name: string): ShopStageKind {
  for (const [kind, words] of STAGE_WORDS) if (hasWord(name, words)) return kind
  return 'plain'
}

/** Category panel stage: house's own category picture first (keyed by id or slug), else keyword-matched neutral stage, else `stage-plain`. */
export type StagePic = { src: string | (Partial<ResponsivePic> & { src: string }); own: boolean; kind: ShopStageKind | 'own'; /** What stands in it where the panel is tall. */ corner?: Corner }
export function stagePicFor(name: string, ownPicture?: string | Stage | null): StagePic {
  if (typeof ownPicture === 'string' && ownPicture.trim()) return { src: ownPicture.trim(), own: true, kind: 'own' }
  if (ownPicture && typeof ownPicture === 'object' && ownPicture.url) { const { url, stand, corner } = ownPicture; return { src: { src: url, stand, ...(corner?.at === undefined ? {} : { at: `${corner.at}% 80%` }) }, own: true, kind: 'own', ...(corner ? { corner } : {}) } }
  const kind = stageKindFor(name)
  return { src: SHOP_STAGES[kind], own: false, kind }
}
/** The stage of one shelf: the one the house keeps for it, for the shelf it lies on, or the one its name asks for. */
export const stageOf = (group: Pick<Group, 'id' | 'slug' | 'name'>, over?: Pick<Group, 'id' | 'slug'>, own: Shopfront['stagePictures'] = {}): StagePic => stagePicFor(group.name, own[group.id] ?? own[group.slug] ?? (over && (own[over.id] ?? own[over.slug])))

/** The wide room behind what stands at the head of a category: the house's own for it, the room of the first page its things stand in, or the kit's. */
export interface WideRoom { src: string; srcSet?: string; /** How wide it is for its height. */ shape: number; /** How far up it things stand, in parts of one. */ foot: number; own: boolean; worktop: boolean; evening: boolean; lies: boolean }
export function wideRoomFor(name: string, said?: Lineup, scene?: Scene): WideRoom {
  if (said?.picture) return { src: said.picture, shape: said.shape ?? 16 / 9, foot: (said.stand ?? 14) / 100, own: true, worktop: !!said.worktop, evening: !!said.evening, lies: !!said.lies }
  if (scene?.picture) return { src: scene.picture, shape: 1.5, foot: scene.worktop ? 0.2 : 0.12, own: true, worktop: !!scene.worktop, evening: false, lies: false }
  const kind = stageKindFor(name), { src, srcSet, width, height, stand = 12 } = SHOP_WIDE[kind]
  return { src, srcSet, shape: width / height, foot: stand / 100, own: false, worktop: kind === 'kitchen' || kind === 'table' || kind === 'light', evening: kind === 'light', lies: !!said?.lies }
}

export type WhyBannerItem = {
  id: string
  title: string
  note: string
  picture: string | ResponsivePic
  href: string | null
  own: boolean
  dark?: true
}

const WHY_KINDS: readonly ShopBannerKind[] = ['why-made', 'why-brought', 'why-shown', 'why-back']
/** What a promise's sign says it is about: a guarantee, bringing it, taking it back, a place to come to. */
const WHY_OF: Partial<Record<PromiseCard['mark'], ShopBannerKind>> = { shield: 'why-made', truck: 'why-brought', back: 'why-back', store: 'why-shown', pin: 'why-shown', help: 'why-shown' }
/** Each promise its own picture: the one its sign is about, and what is left for the rest. No picture twice. */
export function whyKindsFor(marks: readonly PromiseCard['mark'][]): ShopBannerKind[] {
  const taken = new Set<ShopBannerKind>(), mine = marks.map((mark) => { const kind = WHY_OF[mark]; if (!kind || taken.has(kind)) return undefined; taken.add(kind); return kind })
  const left = WHY_KINDS.filter((kind) => !taken.has(kind)); return mine.map((kind) => kind ?? left.shift()!)
}

/**
 * Three picture banners: house's own `panels` first, else generated from the house's own first three promises
 * over our neutral banners (never inventing promises). Returns `[]` when neither has enough to show.
 */
export function whyBannersFor(lang: Lang, set: Pick<Shopfront, 'panels'>, promises: readonly PromiseCard[], toHref: (path: string) => string): WhyBannerItem[] {
  const custom = (set.panels ?? [])
    .filter((one) => one.picture && own(one.title, lang))
    .map((one) => ({
      id: one.id,
      title: own(one.title, lang),
      note: own(one.note, lang),
      picture: one.picture,
      href: one.href ? toHref(one.href.replace(/^\/+/, '')) : null,
      own: true,
      ...(one.dark ? { dark: true as const } : {}),
    }))
  if (custom.length) return custom
  if (promises.length < 3) return []
  const first = promises.slice(0, 3), kinds = whyKindsFor(first.map((one) => one.mark))
  return first.map((one, idx) => ({
    id: one.id,
    title: one.title,
    note: one.note,
    picture: SHOP_BANNERS[kinds[idx]!],
    href: null,
    own: false,
  }))
}
