// origin: a partner's rules, taken over as code and set on the box.
// The pictures of the products as shelves in Files. The same picture is kept once, however many products it shows. A new version stands in the old one's
// place and the old one stays. Found by any word of the picture or its products, and taken home under a name that says what it shows. No page in here.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Kept, Row } from '../base/model.ts'
import { setValue } from '../fields/values.ts'
import type { Thing } from '../goods/list.ts'
import { FINE, POOR } from '../goods/look.ts'

export { FINE }
export const refOf = (file: Pick<Kept, 'id' | 'url'>): string => file.url ?? `kept:${file.id}`
export const isPic = (file: Kept): boolean => file.type.startsWith('image/') && !file.bin
const chain = (file: Kept) => file.version?.of ?? file.id
export const byRef = (files: readonly Kept[]): Map<string, Kept> => new Map(files.filter(isPic).map((one) => [refOf(one), one]))

/** Newest first; one that never changed is alone. */
export const versionsOf = (files: readonly Kept[], file: Kept): Kept[] => files.filter((one) => isPic(one) && chain(one) === chain(file)).sort((a, z) => (z.version?.n ?? 1) - (a.version?.n ?? 1))
const standing = (files: readonly Kept[], file: Kept): Kept => versionsOf(files, file).find((one) => !one.version?.old) ?? file

/** Which would sell it: large enough first, then one without a logo in its corner and sharp, then square, then the bigger one, then whichever was there first. */
export function bestFirst<T extends Pick<Kept, 'id' | 'wide' | 'high' | 'at' | 'look'>>(some: readonly T[]): T[] {
  const short = (one: T) => Math.min(one.wide ?? 0, one.high ?? 0), step = (one: T) => (short(one) >= FINE ? 2 : short(one) >= POOR ? 1 : 0), square = (one: T) => (one.wide && one.high && Math.abs(one.wide / one.high - 1) < .05 ? 1 : 0), clean = (one: T) => (one.look?.mark ? 0 : one.look?.soft ? 1 : 2)
  return [...some].sort((a, z) => step(z) - step(a) || clean(z) - clean(a) || square(z) - square(a) || (z.wide ?? 0) * (z.high ?? 0) - (a.wide ?? 0) * (a.high ?? 0) || a.at - z.at || (a.id < z.id ? -1 : 1))
}
export interface Shelf { /** What stands on the product, in its order. One from before the shelf has no file. */ on: { ref: string; file?: Kept }[]; /** What is kept for it and stands nowhere yet, the best first. */ beside: Kept[] }
export function shelfOf(thing: Pick<Thing, 'id' | 'pictures'>, files: readonly Kept[]): Shelf {
  const known = byRef(files), on = thing.pictures.map((ref) => { const file = known.get(ref); return file ? { ref, file } : { ref } }), there = new Set(thing.pictures)
  return { on, beside: bestFirst(files.filter((one) => isPic(one) && !one.version?.old && one.shows?.includes(thing.id) && !there.has(refOf(one)))) }
}

/** `none`: it has none. `small`: the first one is too small to look at closely. `mark`: a logo or words in its corner. `soft`: it is blurred. `few`: fewer than this list asks for. How large one is that came from elsewhere, nobody knows, so nothing is said of it. */
export type PicLack = 'none' | 'small' | 'mark' | 'soft' | 'few'
export function picLack(thing: Pick<Thing, 'pictures' | 'table'>, known: ReadonlyMap<string, Kept>): PicLack | null {
  const first = known.get(thing.pictures[0] ?? '')
  return !thing.pictures.length ? 'none' : first?.wide && first.high && Math.min(first.wide, first.high) < FINE ? 'small' : first?.look?.mark ? 'mark' : first?.look?.soft ? 'soft' : thing.pictures.length < (thing.table.sell!.photos ?? 1) ? 'few' : null
}

/** Every word typed stands somewhere in its name or in its products', with or without accents; a code with or without its dashes. */
export function findPics(files: readonly Kept[], things: ReadonlyMap<string, Pick<Thing, 'name' | 'code' | 'brand' | 'group'>>, words: string): Kept[] {
  const all = fold(words).split(/\s+/).filter(Boolean).slice(0, 8), shown = files.filter((one) => isPic(one) && !one.version?.old && one.shows?.length)
  return shown.filter((one) => {
    const some = one.shows!.flatMap((id) => things.get(id) ?? []), text = fold([one.name, ...some.flatMap((each) => [each.name, each.code, each.brand, each.group])].join(' ')), bare = text.replace(/[-.]/g, '')
    return all.every((word) => text.includes(word) || bare.includes(word.replace(/[-.]/g, '') || word))
  })
}
const plain = (text: string) => fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const END: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif', 'image/svg+xml': 'svg' }
/** What it is called on somebody's own machine: the code, the product, which picture, and which version when there are more. `n` counts from 1. */
export function takeName(file: Pick<Kept, 'name' | 'type' | 'version'>, thing: Pick<Thing, 'name' | 'code'> | undefined, n?: number): string {
  const end = END[file.type] ?? /\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1]?.toLowerCase() ?? 'jpg', is = thing ? [plain(thing.code), plain(thing.name).slice(0, 80), n ? String(n) : ''] : [plain(file.name.replace(/\.\w{1,5}$/, '')).slice(0, 80)]
  return `${[...is, file.version && file.version.n > 1 ? `v${file.version.n}` : ''].filter(Boolean).join('-') || 'picture'}.${end}`
}

/** One that was made small and whose bytes are kept already. */
export interface Parcel { id: string; name: string; type: string; size: number; wide: number; high: number; print?: string; look?: Kept['look'] }
export type Put = { file: Kept; /** `there`: this very picture stood here. `again`: it was kept already, and shows this product now too. */ how: 'new' | 'there' | 'again' | 'version' }
const write = (box: Box, file: Kept, part: Partial<Kept>): Kept => { box.patch('file', file.id, part); return box.one('file', file.id) ?? file }
const join = (box: Box, file: Kept, ids: readonly string[]): Kept => write(box, file, { shows: [...new Set([...(file.bin ? [] : file.shows ?? []), ...ids])], ...(file.bin ? { bin: undefined } : {}) })
/** The one with these very bytes, also from the bin: then nothing has to go up. */
export const twinOf = (files: readonly Kept[], print: string | undefined): Kept | undefined => (print ? files.find((one) => one.print === print && !one.bin) ?? files.find((one) => one.print === print) : undefined)
export function putAgain(box: Box, twin: Kept, thing: string): Put {
  const file = twin.version?.old ? standing(box.all('file'), twin) : twin, there = !file.bin && !!file.shows?.includes(thing)
  return { file: there ? file : join(box, file, [thing]), how: there ? 'there' : 'again' }
}
export function putNew(box: Box, one: Parcel, thing: string, now = Date.now()): Put { return { file: box.put('file', { ...one, folder: null, by: box.me, at: now, shows: [thing] }), how: 'new' } }

/** Where the old one stood, the new one stands: on every product that shows it and that this person may change. */
function swap(box: Box, was: Kept, now: Kept, may: (row: Row, field: string) => boolean): void {
  const from = refOf(was), to = refOf(now)
  for (const id of was.shows ?? []) {
    const row = box.one('row', id), field = row && box.one('table', row.table)?.sell?.picture; if (!row || !field || !may(row, field)) continue
    const has = [row.values[field] ?? []].flat().map(String); if (!has.includes(from)) continue
    const next = [...new Set(has.map((ref) => (ref === from ? to : ref)))]; setValue(box, row, field, next.length > 1 ? next : next[0])
  }
}
/** Another version of a picture. The old one stays, and can stand there again. */
export function putVersion(box: Box, was: Kept, one: Parcel, may: (row: Row, field: string) => boolean, now = Date.now()): Put {
  const all = versionsOf(box.all('file'), was), n = Math.max(...all.map((each) => each.version?.n ?? 1), was.version?.n ?? 1) + 1; let file!: Kept
  box.together(() => {
    file = box.put('file', { ...one, folder: was.folder, by: box.me, at: now, shows: was.shows ?? [], version: { of: chain(was), n } })
    box.patch('file', was.id, { version: { of: chain(was), n: was.version?.n ?? 1, old: true } }); swap(box, was, file, may)
  })
  return { file, how: 'version' }
}
export function bringBack(box: Box, old: Kept, may: (row: Row, field: string) => boolean): void {
  const now = standing(box.all('file'), old); if (now.id === old.id || !old.version) return
  box.together(() => {
    box.patch('file', now.id, { version: { of: chain(now), n: now.version?.n ?? 1, old: true } })
    const file = write(box, old, { shows: now.shows ?? [], version: { of: old.version!.of, n: old.version!.n } }); swap(box, { ...now, shows: now.shows ?? [] }, file, may)
  })
}
/** Off this product's shelf. One that shows no other product goes to the bin, with its older versions. */
export function takeDown(box: Box, file: Kept, thing: string, now = Date.now()): void {
  const left = (file.shows ?? []).filter((id) => id !== thing), all = versionsOf(box.all('file'), file)
  for (const one of left.length ? [file] : all) box.patch('file', one.id, left.length ? { shows: left } : { bin: now })
}

/** Attach a picture directly to a specific colour variant (syncing its file link), reversible in one undo. */
export function assignPhotoToColour(
  box: Box,
  targetId: string,
  ref: string,
  opts: { makePrimary?: boolean; file?: Kept } = {},
): boolean {
  const row = box.one('row', targetId), table = row ? box.one('table', row.table) : undefined, field = table?.sell?.picture
  if (!row || row.bin || !field || !ref) return false
  const current = [row.values[field] ?? []].flat().filter((value): value is string => typeof value === 'string' && value.length > 0)
  const next = opts.makePrimary ? [ref, ...current.filter((each) => each !== ref)] : current.includes(ref) ? current : [...current, ref]
  const linked = opts.file ? (box.one('file', opts.file.id) ?? opts.file) : byRef(box.all('file')).get(ref)
  const needsRow = next.length !== current.length || next.some((each, i) => each !== current[i])
  const needsFile = !!linked && (!!linked.bin || !(linked.shows ?? []).includes(targetId))
  if (!needsRow && !needsFile) return false
  box.together(() => {
    if (needsRow) setValue(box, row, field, next.length > 1 ? next : next[0])
    if (needsFile && linked) join(box, linked, [targetId])
  })
  return true
}
