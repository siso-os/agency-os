// origin: siso build. What a receipt says of itself, where it is made of words: a mail, a web page, a text or a table. The sum, the day and the number are
// taken where they stand beside their name, and what is not sure is left out. A picture is not read here: it is kept, and shown.
import { cents } from '../money/sums.ts'

export interface Read { cents?: number; currency?: string; day?: string; number?: string }
const MUCH = 1_000_000
export const isReadable = (file: Pick<File, 'type' | 'name' | 'size'>) => file.size <= MUCH && (/^text\/|rfc822|json|xml/.test(file.type) || /\.(eml|txt|csv|html?)$/i.test(file.name))
const TOTAL = ['total to pay', 'amount due', 'grand total', 'total', 'gesamtbetrag', 'gesamt', 'betrag', 'tổng cộng', 'tổng tiền', 'thành tiền', 'số tiền'], NUMBER = ['invoice number', 'invoice no', 'invoice', 'receipt no', 'receipt', 'rechnung', 'hoá đơn', 'hóa đơn', 'số hđ']
const SIGN: Record<string, string> = { '€': 'EUR', '£': 'GBP', '$': 'USD', '₫': 'VND', 'đ': 'VND' }
const plain = (text: string) => text.replace(/=\r?\n/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|tr|li|h\d)>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&euro;/g, '€').replace(/&amp;/g, '&')
const two = (n: string) => n.padStart(2, '0')
function dayOf(text: string): string | undefined {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text); if (iso) return iso[0]
  // The day comes first nearly everywhere; where it could be the month, it is left to whoever looks.
  const said = /\b(\d{1,2})[./](\d{1,2})[./](20\d{2})\b/.exec(text); if (!said || Number(said[2]) > 12 || Number(said[1]) > 31) return undefined
  return text.includes('/') && Number(said[1]) <= 12 && said[1] !== said[2] && !/[đươạ€]/i.test(text) ? undefined : `${said[3]}-${two(said[2]!)}-${two(said[1]!)}`
}
export function readText(text: string, currency: string): Read {
  const lines = plain(text).split(/\r?\n/).map((one) => one.replace(/\s+/g, ' ').trim()).filter(Boolean), out: Read = {}
  for (const word of TOTAL) {
    const line = lines.findLast((one) => { const at = one.toLowerCase().indexOf(word); return at >= 0 && !/sub-?total/i.test(one) && /\d/.test(one.slice(at + word.length)) })
    const said = line && /(?:([€£$₫đ]|[A-Z]{3})\s?)?(\d[\d.,' ]*\d|\d)\s?([€£$₫đ]|[A-Z]{3}\b)?/.exec(line.slice(line.toLowerCase().indexOf(word) + word.length)); if (!said) continue
    const money = [said[1], said[3]].map((one) => (one ? SIGN[one] ?? one : undefined)).find((one) => one && /^[A-Z]{3}$/.test(one)), sum = cents(said[2]!.replace(/[' ]/g, ''), money ?? currency)
    if (sum) { out.cents = sum; if (money) out.currency = money; break }
  }
  const day = lines.map(dayOf).find((one) => one); if (day) out.day = day
  for (const word of NUMBER) { const line = lines.find((one) => one.toLowerCase().includes(word)), said = line && /[:#]?\s*([A-Z]{0,6}[-/]?\d[\w/-]{1,20})/i.exec(line.slice(line.toLowerCase().indexOf(word) + word.length)); if (said) { out.number = said[1]; break } }
  return out
}
export const readPaper = async (file: File, currency: string): Promise<Read> => (isReadable(file) ? readText(await file.text(), currency) : {})
