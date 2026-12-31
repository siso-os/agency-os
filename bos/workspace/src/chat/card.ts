// origin: siso build. One question as it is written into a chat: what it is, what it comes to, and two buttons. Over the sum the owner
// set it has one button, and that opens the workspace. The page that explains it draws the same card (`chat/chats.tsx`).
import type { Ask } from '../modules.tsx'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { dateFormat } from '@siso-blocks/ui'
import type { Lang } from '../base/model.ts'
import type { ChatRules } from './names.ts'

export interface Card { words: string; /** What stands on its buttons. */ yes?: string; no?: string; /** It is answered in the workspace only. */ open?: string }
/** WhatsApp takes no more than this with a button under it, with a line of ours above or below. */
const MOST = 850
const cut = (words: string, most: number) => (words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words)
const plain = (words: string) => words.replace(/[*_~`#>]+/g, '').replace(/\s+/g, ' ').trim()
/** Whether it can be answered at all: what only says that something is late is no question. */
export const answerable = (ask: Ask) => !!(ask.yes || ask.refuse)
/** `told`: what a yes would change, line by line (`told.ts`), or null when that is too much for a card. Whatever does not stand on it whole is
 *  answered in the workspace, where it does. */
export function cardOf(box: Pick<Box, 'one'>, ask: Ask, lang: Lang, rules: Pick<ChatRules, 'most'>, told: string[] | null = []): Card {
  let whole = told !== null && !ask.unseen && (ask.facts?.length ?? 0) <= 5
  const fit = (words: string, most: number) => { const one = plain(words); if (one.length > most) whole = false; return cut(one, most) }
  const by = ask.by && called(box.one('person', ask.by)), facts = (ask.facts ?? []).slice(0, 5).map(([name, value]) => `${name}${/[?:]$/.test(name) ? '' : ':'} ${value}`), line = ask.line && plain(ask.line), more = (told ?? []).map(plain).filter((one) => one && one !== line)
  const words = [fit(by ? `${by}: ${ask.title}` : ask.title, 200), ...(ask.line ? [fit(ask.line, 500)] : []), ...facts.map((one) => fit(one, 120)), ...more].join('\n')
  if (words.length > MOST) whole = false
  const large = ask.worth !== undefined && ask.worth > (rules.most ?? 0), no = ask.no?.opens ? undefined : ask.no?.label ?? (ask.refuse ? (lang === 'vi' ? 'Không' : 'No') : undefined)
  if (large || !whole || !ask.yes || ask.yes.opens) return { words: cut(words, MOST), open: lang === 'vi' ? 'Mở để trả lời' : 'Open to answer' }
  return { words, yes: cut(ask.yes.label, 20), ...(no ? { no: cut(no, 20) } : {}) }
}

/** Where a chat draws no buttons, what they would do stands in the words, each with its number. */
export const numbered = (words: string, answers: [number: string, title: string][], lang: Lang) => (answers.length ? `${words}\n\n${lang === 'vi' ? 'Trả lời bằng số:' : 'Answer with a number:'}\n${answers.map(([n, title]) => `${n} = ${title}`).join('\n')}` : words)

export interface Ended { by?: string; yes?: boolean; at: number }
/** An answered card: what it said, and by whom and when it was answered. `who`: the first name of whoever that was. */
export function endedSays(card: Card, { yes, at }: Ended, who: string | undefined, lang: Lang, zone?: string): string {
  const vi = lang === 'vi', clock = () => dateFormat(lang, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone || undefined }).format(at)
  const how = yes === undefined ? (who ? (vi ? `Đã được ${who} trả lời.` : `Answered already, by ${who}.`) : vi ? 'Việc này không còn chờ nữa.' : 'This does not wait any more.') : `${yes ? (card.yes ?? (vi ? 'Duyệt' : 'Yes')) : (card.no ?? (vi ? 'Không' : 'No'))} · ${[who, clock()].filter(Boolean).join(', ')}`
  return `${card.words}\n\n${how}`
}
