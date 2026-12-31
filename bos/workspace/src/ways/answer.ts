// origin: siso build. A question in plain words finds one of the written answers, or nothing: only words that are told apart count, a pair of them more than two alone,
// and unless one answer is clearly ahead there is none. No model, and nothing leaves the page. Pure.
import { fold } from '../base/fold.ts'
import type { Doc } from '../base/model.ts'
import { textOf } from '../docs/door.ts'
import { isDraft, waysOf } from './ways.ts'

/** Words a question is made of, whatever it is about. Without marks, as they are compared. */
const SMALL = new Set(`a an the is are am be was were do does did done can could may might shall should will would must have has had i me my you your we us our he she him his her they them it its this that these those there here to of in on at by for from with into out up and or but if so as not no yes
  what when where why who whom which how please help tell show need want wanna get got let make way thing things something somebody someone anything about question questions
  la gi the nao lam sao cach toi minh em anh chi ban muon can cho mot cua va co duoc o dau khi phai de hay voi thi ma roi nhu vay ai bao gio a oi nhe giup xin hoi khong bi may nay do kia cac nhung`.split(/\s+/))
/** One word in its forms: returns, returned and returning are one. Only for words of plain letters that are long enough to have an ending. */
const root = (word: string) => (word.length < 5 ? word.replace(/^(\w{3})s$/, '$1') : word.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/([b-df-hj-np-tv-z])\1$/, '$1').replace(/e$/, ''))
const wordsIn = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
/** The words that tell, and each pair that stands together: "tra hang" says more than "tra" and "hang" apart. */
export function said(text: string): { ones: string[]; pairs: string[] } {
  const all = wordsIn(text), tells = (one: string) => !SMALL.has(one) && !SMALL.has(root(one))
  return { ones: [...new Set(all.filter(tells).map(root))], pairs: [...new Set(all.slice(1).flatMap((one, n) => (tells(one) || tells(all[n]!) ? [`${root(all[n]!)} ${root(one)}`] : [])))] }
}
export interface Answer { doc: Doc; /** 0 to 1. */ sure: number }
/** What a word is worth where it stands: in the name, or in another way to ask, it says what the page is about. */
const NAMED = 1, WRITTEN = .3, PAIR = .86
const LEAST = .5, AHEAD = .14

export const rank = (docs: readonly Doc[], asked: string): Answer[] => rankOf(waysOf([...docs]).filter((doc) => !isDraft(doc)), asked)
/** The same among any pages of words. */
export function rankOf(docs: readonly Doc[], asked: string): Answer[] {
  const ask = said(asked); if (!ask.ones.length) return []
  const all = docs.map((doc) => { const names = [doc.title, ...(doc.asked ?? [])].map(said), body = said(textOf(doc.body)); return { doc, names, body: new Set(body.ones) } })
  const spread = (one: string) => all.filter(({ names, body }) => body.has(one) || names.some(({ ones }) => ones.includes(one))).length, worth = new Map(ask.ones.map((one) => [one, Math.log(1 + all.length / Math.max(.7, spread(one)))])), whole = [...worth.values()].reduce((a, z) => a + z, 0)
  return all.map(({ doc, names, body }): Answer => {
    // Each way to ask is one sentence: words from two of them do not make a third.
    const best = Math.max(...names.map(({ ones, pairs }) => { const hit = ask.ones.reduce((sum, one) => sum + worth.get(one)! * (ones.includes(one) ? NAMED : body.has(one) ? WRITTEN : 0), 0) / whole, near = ask.pairs.some((one) => pairs.includes(one)), covers = ones.length ? ones.filter((one) => ask.ones.includes(one)).length / ones.length : 0; return hit * (near || ask.ones.length === 1 ? 1 : PAIR) * (.75 + .25 * covers) }))
    return { doc, sure: best }
  }).sort((a, z) => z.sure - a.sure)
}
/** The one answer, or nothing at all. */
export function answerTo(docs: readonly Doc[], asked: string): Answer | undefined {
  const [first, second] = rank(docs, asked)
  return first && first.sure >= LEAST && first.sure - (second?.sure ?? 0) >= AHEAD ? first : undefined
}
/** The address a page is about, as somebody may write or paste it: "orders", "#/orders", or the whole of it. Nothing that leads out of here. */
export function placeFrom(text: string): string | undefined { const at = text.includes('#') ? text.slice(text.indexOf('#') + 1) : text, path = at.trim().replace(/^\/+|\/+$/g, ''); return path && /^[\w.%-]+(\/[\w.%-]+)*$/.test(path) ? path : undefined }
