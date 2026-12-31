// origin: siso build. A link that opens a chat with us: on WhatsApp with its code already in the first words, else at the first chat the shop names.
import type { World } from '../base/line.ts'
import { readShop } from '../shop/settings.ts'
import { mainShop } from '../shop/shops.ts'
import { chatWords } from './route.ts'

export function chatAt(here: Pick<World, 'all' | 'one'>, code: string, line?: string): string | undefined {
  const chats = readShop(mainShop(here)?.shop).chats ?? [], number = line?.replace(/\D/g, '') || chats.map((one) => /^https:\/\/(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=)(\d{7,15})/.exec(one.href)?.[1]).find(Boolean), vi = here.one('house', 'house')?.lang === 'vi'
  if (number) return `https://wa.me/${number}?text=${encodeURIComponent(chatWords(vi ? 'Chào shop, mình muốn hỏi' : 'Hello, I have a question', code))}`
  // Messenger hands a word on by itself; other chats have no place for one.
  const href = chats.find((one) => one.href.startsWith('https://'))?.href; return href && /^https:\/\/m\.me\/[\w.-]+$/.test(href) ? `${href}?ref=${code}` : href
}
