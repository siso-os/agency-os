// origin: siso build. What a shop on the web says about itself, in one record of the store: `Site.shop`. Every part may be left out, and then
// it is worked out from what the house knows already, so a shop stands the moment it is switched on. Types and small readers only.
import type { House, Lang } from '../base/model.ts'
import type { Front } from '../shop-brand/front.ts'

/** Words in each language of the shop. The other language reads the first one there is. */
export type Said = Partial<Record<Lang, string>>
export const said = (words: Said | undefined, lang: Lang): string => words?.[lang]?.trim() || words?.en?.trim() || words?.vi?.trim() || ''

/** The small drawings a promise or a card may carry. */
export const MARKS = ['shield', 'truck', 'back', 'help', 'store', 'pin', 'paper', 'card', 'gift', 'new'] as const
export type Mark = (typeof MARKS)[number]
export interface Place { id: string; name: Said; address: string; /** Its page on a map. Left out: a search for the address. */ map?: string; /** Its front, by day and at dusk. */ picture?: string; pictureEvening?: string; /** When its doors are open. Left out: nothing is said about it. */ hours?: { days: number[]; from: string; until: string }; /** Goods lie here, and nobody is served. */ store?: boolean }
/** Where a shopper is: whom they ring, and which showroom is near. The first one is shown until they choose. */
export interface Area { id: string; name: Said; phone?: string; place?: string }
export interface Promised { id: string; mark: Mark; title: Said; note?: Said; /** The whole of it, on the sheet behind the cards. */ text?: Said }
/** A way to bring it. `price` in cents: none given means the shop says it when it confirms. `areas`: only there. */
export interface Way { id: string; name: Said; price?: number; /** Free from this many cents on. */ free?: number; /** Working days, from and until. */ days?: [number, number]; /** They fetch it. */ pickup?: boolean; areas?: string[]; off?: boolean }
export const PAYS = ['delivery', 'transfer', 'card'] as const
export type Pay = (typeof PAYS)[number]
export interface Link { id: string; label: Said; href: string; group?: 'about' | 'policy' }
/** One thing that can stand on a spot: a row that is sold. `wide`: how wide it stands in the room, in centimetres; without it, it is in the
 *  picture of the room already, and only a sign points at it. `cut`: which part of its photo it fills (left, top, width, height, in hundredths), and
 *  `shape`: how wide that photo is for its height, when it is not a square. */
export interface Stand { row: string; wide?: number; cut?: [number, number, number, number]; shape?: number
  /** A picture of the thing alone, on nothing: it stands in the room as it is, and `shape` is that picture's own. */ alone?: string
  /** A lamp: where its shade is in the picture alone, in hundredths: its middle from the left, its middle from the top, and how wide it is. In an evening room it is lit. No light comes through a solid shade (metal, concrete): it keeps its own colour, and only what is around it is lit. */ light?: [number, number, number, 'solid'?]
  /** It does not stand: it hangs on the wall, or from the ceiling. */ hung?: 'wall' | 'ceiling'
  /** It lies flat on the table, and its picture has its own shadow. */ flat?: true }
/** A place in the room, and what could stand there. `x`: its middle, `y`: its foot above the lower edge, both in hundredths of the picture. What
 *  `hangs` comes from the ceiling. What is written first stands furthest back. */
export interface Spot { id: string; name: Said; x: number; /** Its middle on a phone, where things stand bigger. */ xSmall?: number; y?: number; hangs?: boolean; /** On the wall: it casts no shadow on the floor. */ wall?: boolean; /** It shines when the lights are on. */ glows?: boolean; /** It gives a little steam when it is put down. */ steams?: boolean; things: Stand[] }
/** Optional small game in the room: pick three real things under a round sum. */
export interface SceneGame { spots?: string[]; title?: Said }
/** The shopkeeper in four pictures: hello, let me think, here it is, I write it down. Only the first has to be there. */
export interface Keeper { hello: string; think?: string; here?: string; note?: string }
/** A room whose things can be bought. Without a `picture` its wall and floor are drawn in the colours of the house. `across`: how many
 *  centimetres of wall one sees. `sets`: what stands where, ready made; the first one stands there when somebody comes in. */
export interface Scene { id: string; title: Said; picture?: string; /** Optional evening photo for the light switch; without it the day photo dims. */ pictureEvening?: string; /** The same room at night. With it the day goes by as the room fills: a full one stands in the evening light. */ pictureNight?: string; /** What stands here stands on a worktop: it shows a little in the stone. */ worktop?: true; across: number; /** And on a phone. */ acrossSmall?: number; spots: Spot[]; sets?: { id: string; name: Said; with: Record<string, string> }[]; game?: SceneGame; off?: boolean }
/** What stands at the head of a category, side by side, each as large as it is beside the others. A place holds everything that could stand there, and the
 *  first of it that can be bought does. Without a `picture` the kit's own room for a category of that name lies behind it. `shape`: how wide the picture is for
 *  its height, `stand`: how far up it things stand, in hundredths. */
export interface Lineup { picture?: string; shape?: number; stand?: number; /** A worktop or a table: things show a little in it. */ worktop?: true; /** They lie on the floor. */ lies?: true; /** It is evening there, and what gives light is on. */ evening?: true; /** None: what stands in the room of the first page. */ places: Stand[][]; /** What stands there too, once somebody chose one kind out of the category. */ more?: Stand[][] }
export const CARDS = ['framed', 'gallery', 'editorial', 'row'] as const
export type CardLook = (typeof CARDS)[number]
/** What its first page is made of, from top to bottom. */
export const HOME = ['top', 'seen', 'banner', 'tiles', 'deals', 'rooms', 'ready', 'groups', 'brands', 'visit'] as const
export type HomePart = (typeof HOME)[number]
/** Every part once: first those somebody put in order, then the rest as they come in `HOME`. Ready-made rooms came after people had chosen, so they stand behind the rooms and not at the foot of the page. */
export function homeParts(chosen: readonly { id: HomePart; off?: boolean }[] = []): { id: HomePart; off?: boolean }[] {
  const had = chosen.filter((one, i) => HOME.includes(one.id) && chosen.findIndex((each) => each.id === one.id) === i), out = [...had, ...HOME.filter((id) => id !== 'ready' && !had.some((one) => one.id === id)).map((id) => ({ id }))]
  if (!had.some((one) => one.id === 'ready')) out.splice(out.findIndex((one) => one.id === 'rooms') + 1, 0, { id: 'ready' })
  return out
}

/** A photo panel on the first page (a story, collection or reason to buy from this shop). */
export interface Panel { id: string; title: Said; note?: Said; picture: string; /** It is dark at the left, where the words stand, and needs hardly any shade from us. */ dark?: true; href?: string }
/** A website the house has already, that stands in front instead of this shop: its first page in each language, and what comes after that for one thing, the
 *  basket and the checkout. What is not said has no button. */
export interface OwnWeb { at: Said; thing?: string; basket?: string; checkout?: string }
/** A photo things stand on, and how far up it they stand, in parts of its height. */
export interface Stage { url: string; stand?: number; /** Things of the shelf that stand in it where the panel is tall. */ corner?: Corner }
/** A tall corner of a room, and what stands there at its own size. `tall`: how many centimetres one sees from top to bottom. `at`: what part of the
 *  photo a narrow panel shows, in hundredths from the left. */
export interface Corner { tall: number; at?: number; spots: CornerSpot[] }
/** Where something stands, in centimetres: its middle from the middle of the panel, its foot above the floor. What is written first stands furthest back. */
export interface CornerSpot { x: number; y?: number; things: Stand[]; /** And on top of it, `sink` centimetres under its upper edge. It goes when that goes. */ top?: { x?: number; sink?: number; things: Stand[] } }
/** Pictures made for this house alone, in its own colours: the ground of the sale, what lies on it, and the ground of the foot. Left out, those of the kit
 *  stand there in the colours of the house. `giftShape`: how wide it is for its height. */
export interface Art { band?: string; /** Alone, on nothing. */ gift?: string; giftShape?: number; foot?: string; /** How much of the house's deep colour lies over the picture of the foot, in parts of a hundred: 50 when not said. White words stand on it. */ footShade?: number; /** Over each part of the page of things good to know. */ know?: Partial<Record<'bring' | 'back' | 'promise' | 'pay', string>> }
/** One part of a thing, seen close: a picture of it and what to say. `at`: where that part is on the thing's own photo, in hundredths from the left and the
 *  top, and how many times nearer one goes to it. Left out: the whole thing, as it stands in a room. */
export interface Close { pic: string; title: Said; line?: Said; at?: [x: number, y: number, near: number] }
export interface Shopfront {
  own?: OwnWeb
  availability?: import('./availability.ts').Policy & { reviewed: string }
  searchWords?: Partial<Record<Lang, { synonyms?: string; ignore?: string }>>
  /** Only on a further shop of the same house: its place at the address of the house (`/shops/<slug>/`). The main one has none (`shops.ts`). */ slug?: string
  /** What it is called and its mark, where they are not the house's own. */ name?: string; logo?: House['logo']
  /** An address of its own on the web ("shop.example.com"), and since when it is known to lead here: only from then on it is given out. */ host?: string; hostAt?: number
  /** The shelves it sells from: a table, or one group of it (`table.option`). Left out: everything. */ only?: string[]
  tagline?: Said; /** The big words of its first page. */ title?: Said; line?: Said; /** The picture beside them. */ cover?: string
  /** The languages it speaks. The first one is the language of its goods. */ langs?: Lang[]
  areas?: Area[]; places?: Place[]; hours?: string; chats?: { id: string; name: string; href: string }[]; links?: Link[]
  promises?: Promised[]; ways?: Way[]; /** The hour after which an order counts as tomorrow's. */ closes?: number
  pays?: Pay[]; /** What somebody needs to transfer the money: bank, name, number. */ bank?: string
  /** An account a phone can pay into by its code: which bank (its number among the banks of Vietnam), the account, and whose it is. */ scan?: { bin: string; account: string; name?: string }
  /** Nothing is ordered here: they ring, or write. */ rings?: boolean
  /** What stands under everything: who sells here, as the law of the country wants it. */ seller?: string
  /** An order waits until somebody here says yes. Its goods are kept for it so many days. */ asks?: { days?: number }
  /** What there is none of may still be ordered while more is on its way. */ ahead?: boolean
  /** What brought somebody is kept in their browser for 90 days (`came/door.ts`). Left out: nothing is, and it is known only while they are here. */ remembers?: boolean
  /** Says how many are left when there are few. Otherwise only somebody who wants more than there are hears it. */ counts?: boolean
  /** Whoever finds a thing sold out can leave a number or an address, and is told once when it is back. */ back?: true
  redirects?: Record<string, string>
  giftQuotes?: true
  /** Shoppers can ask the shop something: it answers from what is written in it, and what it does not know waits in the inbox (`ask/`). */ ask?: true
  /** Who stands at the counter and answers: cut out, from the waist up. */ keeper?: Keeper
  /** The widths its pictures are there in, where their addresses end with one of them (`cup-800.webp`): a small screen then asks for a small one. */ sizes?: number[]
  card?: CardLook; /** So many goods beside each other on a wide screen. */ across?: 3 | 4 | 5 | 6; /** The colour of the bar on top. */ bar?: 'brand' | 'ink' | 'plain'
  home?: { id: HomePart; off?: boolean }[]; scenes?: Scene[]; /** Searches it offers before anybody types. */ popular?: string[]
  /** Photo panels on the first page, shown only when the house adds them. */ panels?: Panel[]; art?: Art
  /** What a shelf is called in the shop's other languages, by its id (`table.option`). In the first one it is called what the list of goods calls it. */ shelfNames?: Record<string, Said>
  /** Optional house photo behind a shelf's name, keyed by group id or slug. */ stagePictures?: Record<string, string | Stage>
  /** The room at the head of a category and what stands in it, by group id or slug. Left out: what stands in a room of the first page already. */ lineups?: Record<string, Lineup>
  /** Parts of a thing seen close on its own page, by the row it is in the list of goods: two to five of them. Left out: no such part. */ close?: Record<string, Close[]>
  /** One maker's own front instead of the big one: its first page and the page of each thing (`brand/`). */
  brand?: { on: boolean; front: Front }
}
/** What the shop wears: its words, its pictures, its sections and which front stands there. Only this is drafted and put live. */
export const WORN = ['tagline', 'title', 'line', 'cover', 'home', 'card', 'across', 'bar', 'scenes', 'brand'] as const
export type Worn = Pick<Shopfront, (typeof WORN)[number]>
/** One way it is worn, who made it so, and when. `look` and `mode` are the big shop's; a brand's front has its own. */
export interface Dress { shop: Worn; look?: string; mode?: 'light' | 'dark'; by: string; at: number }
/** At most this many areas: each has its own rule in the stylesheet (`data-area`). */
export const MOST_AREAS = 3

/** Where a link may lead: to a page, a number or a letter box, and never to something that runs. */
export const safeLink = (href: string): boolean => /^(https?:\/\/|tel:|mailto:|\/(?!\/)|#)[^\s"'<>]+$/i.test(href.trim())
// A saved bank scan may outlive the pack that configured it. Strip it before choosing payment methods.
export function regionalShop(shop: Shopfront | undefined, pack?: import('../base/country-pack.ts').PackSummary) {
  return readShop(shop?.scan && !pack?.transferQr ? { ...shop, scan: undefined } : shop)
}
/** The shop as people outside see it: what somebody is still writing (a way without a name, a link that leads nowhere) is not there yet. */
export function readShop(shop: Shopfront | undefined): Shopfront {
  if (!shop) return {}
  const named = (words: Said | undefined) => !!(words?.en?.trim() || words?.vi?.trim()), only = <T>(all: T[] | undefined, keep: (one: T) => boolean) => all?.filter(keep)
  return {
    ...shop, areas: only(shop.areas, (one) => named(one.name)), places: only(shop.places, (one) => named(one.name) && !!one.address.trim()), promises: only(shop.promises, (one) => named(one.title)), ways: only(shop.ways, (one) => named(one.name)),
    links: only(shop.links, (one) => named(one.label) && safeLink(one.href)), chats: only(shop.chats, (one) => !!one.name.trim() && safeLink(one.href)), pays: only(shop.pays, (one) => one !== 'transfer' || !!shop.bank?.trim() || !!shop.scan?.account),
  }
}
