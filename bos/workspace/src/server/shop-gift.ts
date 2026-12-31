// A quote is a private conversation. No reservation, customer account or order starts here.
import { createHash } from 'node:crypto'
import type { Box } from '../base/box.ts'
import { newId, type Lang } from '../base/model.ts'
import { addressOk, EMAIL, said } from '../booking/book.ts'
import { dayIn } from '../calendar/times.ts'
import { isDay } from '../fields/comes.ts'
import { cardOptions, checkGiftFile, CONSENT, giftProduct, giftWords, MAX_GIFT_FILE } from '../shop/gift.ts'
import type { Goods } from '../shop/goods.ts'
import { answered, keepAnswer, ONCE } from './once.ts'
import type { Keep, Run } from './sql.ts'

interface Upload { name: string; type: string; bytes: Uint8Array<ArrayBuffer> }
const fields = ['company', 'name', 'email', 'phone', 'quantity', 'budget', 'delivery', 'model', 'card', 'note', 'contact', 'privacy', 'marketing', 'version', 'once', 'extra_ref', 'source']
interface RequestData { read: (key: string) => string; files: Upload[]; card: typeof cardOptions[number]; fingerprint: string }
export async function receiveGift(form: FormData, zone: string): Promise<RequestData | 'discard' | 'size' | 'refused' | 'content' | 'invalid'> {
  if (form.get('extra_ref')) return 'discard'
  const values = new Map<string, string>(), files: Upload[] = []
  for (const [key, value] of form) {
    if (form.getAll(key).length > 1) return 'invalid'
    if (typeof value === 'string') {
      if (!fields.includes(key) || value.length > (key === 'note' ? 1200 : 120) || (key !== 'note' && /[\r\n]/.test(value))) return 'invalid'
      values.set(key, value.trim())
    } else {
      if (key !== 'recipients' && key !== 'logo') return 'invalid'
      if (!value.name && !value.size) continue
      if (value.size > MAX_GIFT_FILE) return 'size'
      const bytes = new Uint8Array(await value.arrayBuffer()), type = checkGiftFile(key, value.name, bytes, MAX_GIFT_FILE)
      if (type === 'content' || type === 'size' || type === 'refused') return type
      files.push({ name: value.name, bytes, type })
    }
  }
  const read = (key: string) => values.get(key) ?? ''
  const card = cardOptions.find(option => option === read('card')), delivery = read('delivery')
  if (!ONCE.test(read('once')) || !read('company') || !read('name') || !EMAIL.test(read('email')) || !addressOk(read('phone')) ||
      !card || !/^[1-9]\d{0,8}$/.test(read('quantity')) || read('version') !== CONSENT || read('contact') !== 'on' || read('privacy') !== 'on' ||
      delivery && (!isDay(delivery) || new Date(delivery).toISOString().slice(0, 10) !== delivery || delivery < dayIn(Date.now(), zone))) return 'invalid'
  const digest = createHash('sha256').update(JSON.stringify([...values].sort()))
  for (const file of files) digest.update(JSON.stringify([file.name, file.type, file.bytes.length])).update(file.bytes)
  return { read, files, card, fingerprint: digest.digest('hex') }
}

export async function saveGift(input: RequestData, site: string, lang: Lang, goods: Goods,
  box: Box, keep: Keep, beside: (also?: (run: Run) => void) => void): Promise<'sent' | 'invalid'> {
  const { read, files, card, fingerprint } = input, ask = { key: 'gift/' + site + '/' + read('once'), fingerprint }
  const before = await answered(keep, ask)
  if (before) return before === 'other' ? 'invalid' : 'sent'
  const at = Date.now(), id = newId(), w = giftWords[lang], title = giftProduct(goods, read('model'))
  const company = read('company'), quantity = Number(read('quantity')), marketing = read('marketing') === 'on'
  const source = read('source') === 'campaign' ? 'campaign' : 'quote'
  const words = [w.title, ...(['company', 'name', 'email', 'phone', 'quantity', 'budget', 'delivery'] as const).map(key => read(key) && w[key] + ' — ' + read(key)),
    title && w.model + ' — ' + title, w.card + ' — ' + w[card], read('note'), w.contact, w.privacy, marketing && w.marketing].filter(Boolean).join('\n')
  const uploads = files.map(file => ({ ...file, id: newId() }))
  const was = box.saving
  try {
    for (const file of uploads) await keep.putFile(file.id, { bytes: file.bytes, type: file.type, by: '' })
    box.together(() => {
      const thread = box.put('thread', { id, wire: 'web', state: 'open', read: {}, who: { name: read('name'), phone: read('phone').replace(/\D/g, ''), handle: read('email') },
        subject: w.title + ' — ' + company, at, made: at, giftQuote: { site, source, company, quantity, card, ...(title ? { model: read('model') } : {}), version: CONSENT, acceptedAt: at, marketing } })
      for (const file of uploads) box.put('file', { id: file.id, name: file.name, size: file.bytes.length, type: file.type, by: '', at, folder: null, of: 'thread/' + id })
      said(box, thread, words, at, { files: uploads.map(file => file.id) })
      beside(keepAnswer(ask, true))
    })
    const saved = await box.settled()
    if (saved !== was && saved.state !== 'saved') throw new Error('Quote was not saved')
    return 'sent'
  } catch (error) {
    for (const file of uploads) if (!box.one('file', file.id)) await keep.dropFile(file.id)
    throw error
  } finally { beside() }
}
