// origin: siso build. What people do here: write down a sale or a rate, make the invoice, say it was paid or take it back. The rules are asked first; the server asks them again.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { rowName } from '../base/href.ts'
import { inDays } from '../money/index.ts'
import { ratesOf } from '../pay/index.ts'
import { billFor, billId, checkRate, checkSale, made, overlaps, standing, type Asked, ratesFor } from './kept.ts'
import type { FxRate, ShareInvoice, ShareSale } from './kinds.ts'
import { RevshareError, type RevshareErrorCode } from './model.ts'

export type Wrong = RevshareErrorCode | 'overlap'
const oneLine = (words: string) => words.replace(/\s+/g, ' ').trim()
const asked = <T,>(run: () => T): T | Wrong => { try { return run() } catch (error) { if (error instanceof RevshareError) return error.code; throw error } }

export type SaleSaid = Pick<ShareSale, 'client' | 'on' | 'currency' | 'net' | 'words' | 'state'> & { claim?: string }
export const addSale = (box: Box, said: SaleSaid, now = Date.now()): Wrong | undefined => { const one: ShareSale = { ...said, words: oneLine(said.words), id: newId(), by: box.me, at: now }, wrong = asked(() => checkSale(one)); if (wrong) return wrong; box.put('sharesale', one); return undefined }
export const setSale = (box: Box, one: ShareSale, state: ShareSale['state']) => { box.put('sharesale', { ...one, state }) }
export const addRate = (box: Box, said: Pick<FxRate, 'from' | 'into' | 'rate' | 'asOf' | 'source'>, now = Date.now()): Wrong | undefined => { const one: FxRate = { ...said, rate: said.rate.trim().replace(',', '.'), source: oneLine(said.source), asOf: Math.min(said.asOf, now), id: newId(), by: box.me, at: now }, wrong = asked(() => checkRate(one)); if (wrong) return wrong; box.put('fxrate', one); return undefined }

const invoicesOf = (box: Box) => box.all('shareinvoice').map((one) => standing(one, box.one('bill', billId(one))))
/** What the invoice would say, or why there is none. Nothing is kept. */
export const tried = (box: Box, said: Omit<Asked, 'by' | 'at'>, now = Date.now()): ShareInvoice | Wrong => overlaps(invoicesOf(box), said) ? 'overlap' : asked(() => made(box.all('sharesale'), ratesFor(box.all('fxrate'), ratesOf(box), box.one('house', 'house')!.currency, said.currency, now), { ...said, by: box.me, at: now }))
/** The invoice and the bill it stands as in Money are written in one step: the server takes neither without the other. */
export const makeInvoice = (box: Box, said: Omit<Asked, 'by' | 'at'>): Wrong | undefined => {
  // Pressed twice, it is there already: nothing is written over it or its bill.
  if (box.one('shareinvoice', said.id)) return 'overlap'
  const one = tried(box, said)
  if (typeof one === 'string') return one
  const words = `Revenue share ${inDays(0, one.from)} – ${inDays(0, one.until)}`
  box.together(() => { box.put('bill', billFor(one, rowName(box, one.client), words, box.all('bill'), inDays(0), inDays(14))); box.put('shareinvoice', one) })
  return undefined
}
/** Paid or cancelled here is paid or cancelled in Money too. */
export const closeInvoice = (box: Box, one: ShareInvoice, state: 'paid' | 'void', why?: string) => {
  const bill = box.one('bill', billId(one)), kept = box.one('shareinvoice', one.id) ?? one
  box.together(() => {
    if (bill && bill.state !== state) box.put('bill', { ...bill, state, ...(state === 'paid' ? { paid: inDays(0) } : {}) })
    // Its bill was taken back in Money after it was marked here: what was said then stays as it was said.
    if (kept.state === 'issued') box.put('shareinvoice', { ...kept, state, closed: { by: box.me, at: Date.now(), ...(why?.trim() ? { why: oneLine(why) } : {}) } })
  })
}
