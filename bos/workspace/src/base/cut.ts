// origin: siso build. A long text is told short. Cut first and hidden afterwards, half of an address or a number is nobody's any more, and it goes out as it
// is. So what a tool tells short is marked and goes on whole up to the door: there it is hidden, and cut where it would have been.
/** So much more goes along as the longest thing that has to be known whole. */
const MORE = 400, MOST = 6_000
const OPEN = '\ue0f0', END = '\ue0f1', AT = 0xe100, MARKS = /[\ue0f0\ue0f1]/g, CUT = /\ue0f0([^\ue0f0\ue0f1]*)\ue0f1([\ue100-\uf8ff])/g
/** For a text that a model reads and nobody else: it is `most` long once it is told. */
export const later = (said: string, most: number): string => (said.length <= most ? said : `${OPEN}${said.slice(0, most + MORE).replace(MARKS, ' ')}${END}${String.fromCharCode(AT + Math.min(most, MOST))}`)
/** What may be the beginning of somebody: a number with all that stands between its figures, and the capitals beside each other before it. */
const BEGUN = /(?:(?<![\p{L}\p{M}\p{N}])(?:\p{Lu}[\p{L}\p{M}]*|\+?\d[\p{L}\p{N}]*)[\s.,_/()·-]*){1,8}$/u, LETTER = /[\p{L}\p{M}\p{N}]/u
/** For a text that is kept short, so nobody can hide later what was cut off: whatever may go on behind the cut is left out whole. */
export function short(said: string, most: number): string {
  if (said.length <= most) return said
  let head = said.slice(0, most)
  const within = LETTER.test(said[most]!) && LETTER.test(head.at(-1)!), word = within ? /[\p{L}\p{M}\p{N}]+$/u.exec(head)![0] : said.slice(most).trimStart()
  if (/^[\p{Lu}\d]/u.test(word)) head = head.replace(BEGUN, ''); else if (within) head = head.slice(0, -word.length)
  return `${head.trimEnd()}…`
}
/** Where nothing is hidden: cut now. */
export const atOnce = (text: string): string => (text.includes(OPEN) ? text.replace(CUT, (_, said: string, most: string) => short(said, most.charCodeAt(0) - AT)).replace(MARKS, '') : text)
/** Without the marks, and which part of it is not to be told. */
export function opened(text: string): { text: string; cuts: { start: number; end: number }[] } {
  if (!text.includes(OPEN)) return { text, cuts: [] }
  const cuts: { start: number; end: number }[] = []; let out = '', at = 0
  for (const one of text.matchAll(CUT)) { out += text.slice(at, one.index); const start = out.length + one[2]!.charCodeAt(0) - AT; out += one[1]!; if (start < out.length) cuts.push({ start, end: out.length }); at = one.index + one[0].length }
  return { text: out + text.slice(at), cuts }
}
