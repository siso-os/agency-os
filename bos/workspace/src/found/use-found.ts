// origin: siso build. What the page of how the shop is found takes from the store, and the two things only a browser can do: draw a picture smaller, and read a file.
import { useMemo } from 'react'
import { newId, type Site } from '../base/model.ts'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { shrink } from '../goods-pics/shrink-canvas.ts'
import type { Box } from '../base/box.ts'
import type { Kept, Row } from '../base/model.ts'
import { useMayChange } from '../goods/use.ts'
import { dayKey } from '../fields/values.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import { openSheets, wordsOf } from '../sheets-in/xlsx.ts'
import { lighter, mend } from './mend.ts'
import { answersIn, pagesIn, standIn, type Page, type Stand, type Wrong } from './pages.ts'
import { readConsole, type Console } from './phrase.ts'

export interface Shop { stand: Stand | undefined; pages: Page[]; site: Site | undefined }
/** Every page of the shop with what is wrong with it, worked out again when something of it changed. */
export function useShop(): Shop {
  const box = useBox(), rows = useAll('row'), tables = useAll('table'), sites = useAll('site'), leaves = useAll('leaf'), docs = useAll('doc'), headings = useAll('heading'), files = useAll('file'), house = useHouse()
  return useMemo(() => { const stand = standIn(box); return { stand, pages: pagesIn(box, stand), site: stand?.site } }, [box, rows, tables, sites, leaves, docs, headings, files, house])
}
export const useAnswers = () => { const box = useBox(), { stand } = useShop(); return useMemo(() => answersIn(box), [box, stand]) }
export const useMayMend = () => { const box = useBox(), may = useMayChange(); return (row: Row | undefined, field: string) => { const table = row && box.one('table', row.table); return !!table && may(table, row, field) } }
const fromHere = async (box: Box, ref: string, file: Kept | undefined): Promise<Blob | null> => (ref.startsWith('kept:') ? (await box.source.openFile?.(file!.id)) ?? null : fetch(ref, { signal: AbortSignal.timeout(30_000) }).then((got) => (got.ok ? got.blob() : null), () => null))
/** Puts one thing right. No: it has to be done by hand. */
export async function putRight(box: Box, stand: Stand, page: Page, wrong: Wrong, may: (row: Row | undefined, field: string) => boolean): Promise<boolean> {
  if (wrong.is !== 'heavy') return mend(box, stand, page, wrong)
  const file = wrong.ref.startsWith('kept:') ? box.one('file', wrong.ref.slice(5)) : undefined, blob = await fromHere(box, wrong.ref, file).catch(() => null); if (!blob || !box.source.keepFile) return false
  const small = await shrink(blob).catch(() => null); if (!small || small.blob.size >= wrong.bytes) return false
  const id = newId(); await box.source.keepFile(id, small.blob)
  lighter(box, wrong.ref, { id, name: `${(file?.name ?? page.name).replace(/\.\w{1,5}$/, '')}.jpg`, type: small.blob.type, size: small.blob.size, wide: small.wide, high: small.high }, (row, field) => may(box.one('row', row), field)); return true
}
/** The file of the search console as it is handed out: a bundle of lists, one list, or a workbook. */
export async function readStandings(file: File): Promise<Console | undefined> { return readConsole(await openSheets(file, cellsOf)) }
export async function readAddresses(file: File): Promise<string> { const sheets = await openSheets(file, (text) => cellsOf(text)); return sheets[0] ? sheets[0].cells.map((row) => row.slice(0, 2).join('\t')).join('\n') : wordsOf(new Uint8Array(await file.arrayBuffer())) }
