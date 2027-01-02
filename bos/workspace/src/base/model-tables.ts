// origin: siso build. Tables, fields, views, shelves, rows, and inline remarks.
import type { RowFields } from './kind.ts'
import type { FactInfo, Specs } from '../goods/ready.ts'
import type { Chosen } from '../print/onto.ts'
import type { Also, Day } from './model-aliases.ts'
import type { Again, Came, Partner } from './model-house.ts'
import type { Choice, Tone } from './model-people.ts'

export const PROJECT_HEALTH = ['on-track', 'at-risk', 'off-track'] as const
export type ProjectHealth = typeof PROJECT_HEALTH[number]
export interface Remark {
  /** The author’s words stand alone. Generated spending follows the permissions of the two source fields. */
  projectFacts?: { only: boolean; lines: string[]; spent?: string }
  /** Staff update on a project, always a root remark. */ health?: ProjectHealth; /** Written by an app of theirs (`apps/`): its name. */ app?: string; id: string; on: { of: 'doc' | 'row' | 'commission'; id: string }; quote?: string; by: string; at: number; words: string; /** When its writer last changed the words. */ edited?: number; done?: boolean; under?: string }

export type FieldType = 'text' | 'long' | 'number' | 'money' | 'percent' | 'date' | 'choice' | 'choices' | 'person' | 'check' | 'link' | 'url' | 'email' | 'phone' | 'rating' | 'picture' | 'file' | 'sum' | 'live'
export interface Field { /** Omitted is public. An empty list is owner only. */ seenBy?: string[]; id: string; name: string; type: FieldType; options?: Choice[]; currency?: string
  fact?: FactInfo
  /** `link`: the table whose rows it points at. */
  to?: string
  /** `sum`: worked out from the row's other fields, `{Price} * {Count}`. */
  sum?: string
  /** `date`: a deadline. Past it the row is late, and it stands on the first page of whoever is on it. */
  due?: boolean
  /** `date`: the hour counts as well. The value is `2026-12-24T14:30`, by the clock on the wall; everything that asks for the day reads the first ten letters. */
  hour?: boolean
  /** `live`: added up from the clock and the invoices of this row, and of the rows that point at it. `rate` is what an hour costs, `of` the field it is measured against. */
  live?: 'hours' | 'cost' | 'invoiced' | 'paid' | 'left'; rate?: number; of?: string
  help?: string }
export type Test = { field: string; is: 'is' | 'not' | 'has' | 'over' | 'under' | 'empty' | 'filled' | 'soon' | 'late' | 'mine' | /** Somebody of my team. */ 'team' | /** On a shelf: it has to be ordered. */ 'short'; value?: unknown }
export type ViewKind = 'grid' | 'board' | 'calendar' | 'diary' | 'gallery' | 'timeline' | 'form' | 'chart' | 'shelf'
export interface View { id: string; name: string; kind: ViewKind; tests: Test[]; any?: boolean; sort: { field: string; down?: boolean; /** Rows with nothing there stand last, unless this says first. */ empty?: 'first' }[]; group?: string; /** Groups inside the groups: up to two more fields. */ within?: string[]; hidden: string[]; order?: string[]; widths?: Record<string, number>
  /** The date a calendar, a diary and a timeline stand on, the end of a bar (in a diary also a field with so many minutes), the picture of a gallery, the figure of a chart. */
  date?: string; until?: string; cover?: string; figure?: string; intro?: string
  /** A row takes the colour of the first of these it answers to. */
  tints?: Tint[]
  /** How many fields stay in sight on the left (1), and how tall a row is. */
  frozen?: number; tall?: 'low' | 'high' | 'tall'
  /** Only this person has it. */
  own?: string }
export interface Tint { id: string; tests: Test[]; any?: boolean; tone: Tone }
export interface Table { id: string; name: string; icon: string; one: string; order: number; fields: Field[]; views: View[]; by: string; at: number; star?: boolean
  /** "Own" uses this single person column. Orders and bills follow unless narrowed. */
  assignment?: false | { field: string; /** Only explicit person or @team assignments, including linked records. */ teamScoped?: boolean; unassigned?: boolean; follows?: ('orders' | 'bills')[]; reassign?: boolean }
  /** The tables it came with and belongs to. They stand together on the first page, and each shows the way to the others. */
  set?: string
  /** `tasks`: where a task goes that somebody jots down. `book`: its rows can be taken for an hour, a room or a car. `customers`: who buys from you. */
  use?: 'tasks' | 'book' | 'customers'
  /** One of its numbers goes up and down by itself (`stock/stock.ts`). */
  stock?: Stock
  /** Its rows are for sale at the counter (`till/`). */
  sell?: Sells
  /** Its labels as they were printed last: the sheet, what stands on each, the code (`print/labels.tsx`). */
  labels?: Chosen
  /** Optional cover key (`ground:<name>` or picture address). */
  cover?: string }
/** What a thing that is sold says about itself, column by column. The till, the shop front, stock and buying read this one row. `weighed`: sold by weight, and
 *  its price is for one whole kilo. */
export interface Sells { price: string; group?: string; picture?: string; code?: string; /** The number printed on its box, where `code` is a number of the house. A scan finds either. */ barcode?: string; tax?: string; weighed?: string; /** The price before, struck through. */ was?: string; /** Who makes it. */ brand?: string
  names?: {kind:'synonym'|'series_brand';from:string;to:string}[]
  specs?: Specs
  /** What it says of itself on its page. */ words?: string; /** Facts in a list there: size, weight, what it is made of. */ facts?: string[]
  /** Rows with the same word here are one product with a choice, and `options` are the columns they differ in. */ family?: string; options?: string[]
  /** It stands in the shop front once this is ticked. Left out, everything that has a price does. */ online?: string; /** So many pictures it needs for that; one, when nothing is said. */ photos?: number
  /** What it needs besides a name and a price before it stands there (`goods/ready.ts`). Left out: a picture. */ needs?: string[]; /** Once it has all of it, it goes there by itself, the first time. */ self?: true
  /** The address of its solid model (.glb), turned by hand on its own page. */ model?: string
  /** What it costs elsewhere: over the counter it is `price`. */ channels?: Channel[] }
/** One more place it is sold at. A price in the money column `field` was set by hand and holds; an empty one is worked out: so many percent off `price`. */
export interface Channel { id: string; name: string; field: string; less?: number; /** The tick that says a product stands there, and so many pictures it asks for. */ on?: string; photos?: number }
/** A place goods lie at. `id` is what a trip says of where (`Trip.place`); the main one also has all that says nothing. */
export interface Store { id: string; name: string; line?: string; main?: true; off?: true }
/** What stands on a shelf: the number, the fields that say something about it, and what moves it. */
export interface Stock { field: string; ageing?: { slowDays?: number; deadDays?: number; leadDays?: number; windowDays?: number; inStockDays?: number; orderDays?: number }; /** At this many it is time to order. */ low?: string; /** A full shelf. */ full?: string; /** It is bought by the box of so many. */ pack?: string; /** They sell no fewer than this. */ least?: string; unit?: string; /** Where it is kept, and who it is bought from. */ place?: string; from?: string; /** The date it is good until. */ until?: string; cost?: string; /** How an order is worded, where it is not the usual way. */ ask?: string; /** How many days their goods take, by supplier, where somebody said so. */ comes?: Record<string, number>; /** Days a supplier takes of whom nobody said it and nothing shows it. Two weeks where this is not said. */ usually?: number; /** What one piece takes: cubic metres and kilos, or a column that says its size and its weight. */ m3?: string; kg?: string; /** Who sends a container or a pallet every so many days, by supplier. */ loads?: Record<string, Load>; moves: Move[] }
export interface Load { size: 'c20' | 'c40' | 'hc40' | 'pallet'; every: number }
/** Rows of another table that take from it, or add to it: the link that says of what, and the number that says how many (without one, one each). */
export interface Move { id: string; table: string; link: string; count?: string; /** The day it happened. */ day?: string; /** It counts once this is one of these; a tick counts once it is ticked. */ when?: { field: string; any: string[] }; up?: boolean }
/** Somebody counted: so many, on that day. `less`: of what the movements of that day add up to, this much had happened already. `was`: what it should have been. */
export interface Count { n: number; on: string; less?: number; was?: number; at: number; by: string
  /** So many were on their way, and the count found them on the shelf. */
  got?: number }
/** Some more came, or some were taken out, without a row anywhere that says so. */
export interface Slip { id: string; n: number; at: number; by: string; why?: string; /** The order it went out for, or came back from. */ order?: string; /** The batch somebody named. */ batch?: string; /** It is what a count found too many or too few. */ count?: boolean }
/** One thing on a shelf is kept by batch: which batch goes out first, and from when that holds. `pieces`: each piece has a number of its own.
 *  `had`: what the rows that move it had taken or brought by then, by row. */
export interface Lots { by: 'soon' | 'first'; pieces?: boolean; /** Warranty, in months from the day one goes out. */ months?: number; at: number; on: string; had?: Record<string, number> }
/** Where the words of something a rule made came from: "table/row/field", or "bill/id". `words` is how they stood then. Only the server writes it. */
export interface Took { from: string[]; words: string }
/** What the money column `field` says from one moment until another, the last one not counted. Called off, it stays with who and why. */
export interface Deal { id: string; field: string; cents: number; from: number; until: number; why: string; by: string; at: number; off?: { at: number; by: string; why: string } }
/** One part of what a product is made of (`making/recipe.ts`). `loss`: percent extra for offcuts or waste. */
export interface MakePart { row: string; n: number; loss?: number }
/** What a product is made of: `set` leaves parts on the shelf until it is sold; `made` is built ahead in production runs. */
export interface MakeOf { as: 'set' | 'made'; parts: MakePart[]; /** Usual minutes of work for one unit. */ minutes?: number }
/** `values` is kept by the id of each column, not by its name: `tables/named.ts` reads and writes them by the words on the page. The
 *  first column is what the row is called (`rowName` in `base/links.ts`). */
export interface Row extends RowFields { erased?: true; /** On a page only: columns whose long text is there and was left out of what came (`base/far.ts`). Never kept. */ far?: string[]; took?: Took; /** It has stood in the shop on the web, or somebody decides on it by hand: from then on it never goes there by itself. */ stood?: true; /** On its way to a finished page: the step it is at, and since when (`goods/way.ts`). Only the server writes it. */ way?: { is: 'price' | 'picture' | 'details' | 'words' | 'shop'; at: number }; /** Filled in by somebody outside: its words are theirs, not ours. */ outside?: true; id: string; table: string; order: number; values: Record<string, unknown>; body?: unknown[]; also?: Also; by: string; at: number; made: number; bin?: number
  /** What this product is made of (`making/`). */
  make?: MakeOf
  /** Finished, it is there again for the next day this falls on. */
  again?: { repeat: NonNullable<Day['repeat']>; start: string; /** Counted from the day it was finished, not by the calendar. */ after?: true }
  /** It cannot be begun before this day ("2026-12-28"), whenever it is wanted by. */
  notBefore?: string
  /** Rows of this table that must finish before this one starts. */
  waitsFor?: string[]
  /** Named checkpoints belonging to this row. */
  milestones?: { id: string; name: string; day: string }[]
  /** Prices for some days, of what is sold (goods/deals.ts). */
  deals?: Deal[]
  /** Normal prices share a static minimum. A sign applies only to the edit which created it. */
  priceCheckedAt?: number
  rivalRules?: import('../prices/alerts.ts').Limits
  priceRule?: { floor: number; soft?: boolean; limit?: number }
  priceSign?: { id: string; field: string; large?: boolean; reason?: string }
  /** Somebody looked, and these are not the same product as this one, however alike they are written (`goods/twins.ts`). */
  distinct?: { from:string; reason:string; by:string; at:number }
  unlike?: string[]
  /** It was the same customer or the same product as another one, and is part of that page now (`customers/join.ts`, `goods/same.ts`). What came over from here, and what the other took from it. */
  joined?: { to: string; by: string; at: number; moved: string[]; customer?: { keep: number; gone: number; final: boolean; people: string[]; main?: string; places: string[]; copied: string[]; referrals: [string, string][]; links: [string, string, string[]][] }; gave?: Record<string, { was: unknown; now: unknown }>; /** The wall and the share it brought along (`trade/walls.ts`), and what stood there before. */ terms?: { group?: { was?: string; now: string }; partner?: { now: Partner } } }
  /** What holds after it is sold: warranty in months where it is not kept by batch, and the care that comes back (`after/care.ts`). */
  after?: { months?: number; again?: Again[] }
  /** What somebody here said goes with it: rows of what is sold, in their order (till/along.ts). */
  goes?: string[]
  /** The meeting it came out of. */
  from?: string
  /** When it was finished. Not there on what came in finished. */
  done?: number
  /** Who was told of it, by the row they are, and of which day and hour: moved since, they have to hear it again. */
  told?: Record<string, { at: number; for: string; by: string; /** The message it went out as; without one somebody sent it from their own phone. */ turn?: string }>
  /** On a shelf: what came and went by hand, and what is on its way. */
  slips?: Slip[]; coming?: { n: number; at: number; by: string }; lots?: Lots
  /** Who put it in, when their role lets them see only their own. The server writes it. */
  maker?: string
  intake?: { file?: string; source?: string; seller?: string; before?: number }
  /** Flagged to be approved again after migration (`ho_so_duyet` `can_duyet_lai`). */ reapprove?: { at: number; by?: string; channels?: string[] }
  /** They wrote it in over a form of ours: what brought them there (`came/`). */ came?: Came }
