// origin: siso build. What a person is called, in one place: the name they chose for themselves, else the part of their full name people use.
// In a Vietnamese name that is the last word: Nguyễn Thị Lan is Lan, and "Good morning, Nguyễn" greets her family.
import type { Lang } from './kind.ts'
import type { Person } from './model-people.ts'

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ''
const lastName = (name: string) => name.trim().split(/\s+/).at(-1) ?? ''
const TITLE = /^(mr|mrs|ms|miss|mx|dr|prof|sir)\b\.?\s+(?=\S)/i
/** Two people, a firm, a number or an address: called by all of it. */
const WHOLE = /&|\b(and|ltd|llc|inc|gmbh|limited|co)\b|[\d@]|^(the|cafe|công ty|cửa hàng)\s/i
/** Letters no other language has. "Inês" and "Zoë" have none. */
const VIET = /[ơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i
/** A family name. One of these at the front, and the last word is what they are called: Nguyễn Thị Lan is Lan. */
const FAMILY = /^(nguyen|tran|pham|phan|hoang|huynh|truong|trinh|bui|duong|dinh|doan|ngo|vu|vo|dang|phung|nguyễn|trần|phạm|phan|hoàng|huỳnh|trương|trịnh|lê|lý|bùi|đỗ|đặng|đào|đinh|đoàn|đàm|dương|tô|hà|hồ|vũ|võ|ngô|cao|lâm|thái|văn|mai|tạ|phùng|lương|lưu|quách|triệu|tống|châu|vương|kiều|nghiêm|chu)$/i
/** A family name that is hardly ever anything else. One of these at the end, and the name is written the other way round: Mai Trần is Mai. */
const FAMILY_LAST = /^(nguyễn|trần|phạm|phan|huỳnh|trương|trịnh|lê|lý|bùi|đỗ|đặng|đoàn|võ|ngô)$/i
/** The same without its marks. Only where there are two words: Hoang Nguyen is Hoang, and Kevin Michael Nguyen stays Kevin. */
const PLAIN_LAST = /^(nguyen|tran|pham)$/i
/** From a full name alone, by the shop's language. In Vietnamese a name with no family name in it stays whole: Thu Hà, Anh Minh, Chị Lan, Thủ kho. */
export function calledBy(name: string, lang?: Lang): string {
  const said = name.trim(), title = TITLE.exec(said)?.[0].trim()
  if (title) return `${title} ${lastName(said)}`
  if (WHOLE.test(said)) return said
  const words = said.split(/\s+/), first = words[0]!.normalize('NFC'), last = words.at(-1)!, turned = words.length > 1 && (FAMILY_LAST.test(last.normalize('NFC')) || (words.length === 2 && PLAIN_LAST.test(last) && !PLAIN_LAST.test(first)))
  if (words.length > 1 && FAMILY.test(first) && !(turned && !FAMILY_LAST.test(first))) return last
  if (turned) return words.slice(0, -1).join(' ')
  if (lang === 'vi' || VIET.test(said.normalize('NFC')) || (words.length > 1 && FAMILY.test(last.normalize('NFC')) && /[^\x00-\x7f]/.test(last))) return said
  return words[0]!
}
/** Somebody in the workspace: as they asked to be called, else from their name in the shop's language. An agent: by all of its name. Nobody: nothing. */
export const called = (who: Pick<Person, 'name' | 'called' | 'agent'> | undefined, lang?: Lang): string => who?.called?.trim() || (who?.agent ? who.name.trim() : calledBy(who?.name ?? '', lang))
/** Whether a line names them already: by what they are called, or by the first word of their name when they are called by a single word. */
export function namesThem(line: string, who: Pick<Person, 'name' | 'called' | 'agent'>, lang?: Lang): boolean {
  const name = called(who, lang)
  if (name && line.includes(name)) return true
  if (who.agent || !who.name.trim()) return false
  const said = calledBy(who.name, lang)
  return line.includes(said) || (!/\s/.test(said) && line.includes(firstName(who.name)))
}
