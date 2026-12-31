// uihub: easyui:ai-response
// A model's answer, read as plain text and turned into a small tree the kit draws itself: paragraphs, headings,
// bullet and numbered lists, tables, bold, italic and code. It is a reader for the handful of marks models type by habit, not
// a Markdown engine: no HTML, no links (the server supplies links; a model's `[label](url)` keeps only its label) and
// no images. A record tag the model was told to cite, `[cash:summary]`, is taken out of the sentence: the cards under
// the answer carry the link to each record.

export type AnswerInline = string | { bold: AnswerInline[] } | { em: AnswerInline[] } | { code: string }
export type AnswerBlock =
  | { kind: 'p'; lines: AnswerInline[][] }
  | { kind: 'heading'; text: AnswerInline[] }
  | { kind: 'ul'; items: AnswerInline[][] }
  | { kind: 'ol'; start: number; items: AnswerInline[][] }
  | { kind: 'table'; head: AnswerInline[][] | null; rows: AnswerInline[][][] }

/** `module:key`, the shape of a record id (packages/core toolSource): no space after the colon. */
const RECORD_ID = /^[a-z][a-z0-9_]*:[^\s,;\]】)]+$/
/** The word some models put before the ids: "[nguồn: cash:summary]", "(source: debt:summary)". */
const SOURCE_WORD = /^(?:nguồn|nguon|source|sources|src|ref)\s*:\s*/i
/** One or more record ids in square or lenticular brackets, with the space before them. */
const RECORD_TAGS = /[ \t]*[[【]([^\]】\n]{1,160})[\]】]/g
/** The same in round brackets, only when the source word leads: ordinary brackets in a sentence are never touched. */
const RECORD_NOTES = /[ \t]*\(([^()\n]{1,160})\)/g
const MODEL_LINK = /!?\[([^\]\n]*)\]\((?:[^()\s]|\([^()\s]*\))*\)/g
const onlyRecordIds = (inside: string) => inside.split(/[,;]\s*/).every((part) => RECORD_ID.test(part.trim()))

/** The sentence without the record tags and with a model's links reduced to their label. */
export function plainAnswer(text: string): string {
  return text
    .replace(MODEL_LINK, '$1')
    .replace(RECORD_TAGS, (all, inside: string) => (onlyRecordIds(inside.trim().replace(SOURCE_WORD, '')) ? '' : all))
    .replace(RECORD_NOTES, (all, inside: string) => (SOURCE_WORD.test(inside.trim()) && onlyRecordIds(inside.trim().replace(SOURCE_WORD, '')) ? '' : all))
}

// Bold (`**`/`__`), code, and italic as one star hugging its words (`*oak side table*`). A lone star with a space or a
// digit beside it (`2 * 3`, `28*1.5`) and `_` inside a word (`sales_today`) stay as typed.
const MARK = /(\*\*|__)(?=\S)([^\n]+?)(?<=\S)\1|`([^`\n]+)`|(?<![*\w])\*(?=[^\s*\d])([^*\n]+?)(?<=[^\s*\d])\*(?![*\w])/g

export function answerInline(text: string, depth = 0): AnswerInline[] {
  const out: AnswerInline[] = []
  let last = 0
  for (const match of text.matchAll(MARK)) {
    if (match.index > last) out.push(text.slice(last, match.index))
    const [whole, , bold = '', code, em] = match
    out.push(code !== undefined ? { code } : em !== undefined ? { em: depth ? [em] : answerInline(em, 1) } : { bold: depth ? [bold] : answerInline(bold, 1) })
    last = match.index + whole.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/
const HEADING = /^\s*#{1,6}\s+(.*?)\s*#*\s*$/
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/
const TABLE_ROW = /^\s*\|.*\|\s*$/
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => answerInline(cell.trim().replace(/\\\|/g, '|')))

/** The whole answer as blocks. Unfinished marks (a `**` still being typed while the text streams in) stay as typed. */
export function answerBlocks(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = []
  const lines = plainAnswer(text).replace(/\r\n?/g, '\n').split('\n')
  // Every read below is guarded by i < lines.length; the fallback only tells the compiler so.
  const at = (index: number): string => lines[index] ?? ''
  let i = 0
  while (i < lines.length) {
    const line = at(i)
    if (!line.trim() || RULE.test(line)) { i += 1; continue }
    const heading = HEADING.exec(line)
    if (heading) { blocks.push({ kind: 'heading', text: answerInline((heading[1] ?? '').replace(/^\*\*(.*)\*\*$/, '$1')) }); i += 1; continue }
    if (TABLE_ROW.test(line)) {
      const rows: string[] = []
      while (i < lines.length && TABLE_ROW.test(at(i))) { rows.push(at(i)); i += 1 }
      const hasHead = rows.length > 1 && TABLE_RULE.test(rows[1] ?? '')
      const body = rows.filter((row, index) => !(TABLE_RULE.test(row) && index > 0)).map(cells)
      blocks.push({ kind: 'table', head: hasHead ? body[0] ?? null : null, rows: hasHead ? body.slice(1) : body })
      continue
    }
    if (BULLET.test(line)) {
      const items: AnswerInline[][] = []
      while (i < lines.length && BULLET.test(at(i)) && !RULE.test(at(i))) { items.push(answerInline(BULLET.exec(at(i))?.[1] ?? '')); i += 1 }
      blocks.push({ kind: 'ul', items })
      continue
    }
    const number = NUMBER.exec(line)
    if (number) {
      const items: AnswerInline[][] = []
      while (i < lines.length && NUMBER.test(at(i))) { items.push(answerInline(NUMBER.exec(at(i))?.[2] ?? '')); i += 1 }
      blocks.push({ kind: 'ol', start: Number(number[1]), items })
      continue
    }
    const para: AnswerInline[][] = []
    while (i < lines.length && at(i).trim() && !RULE.test(at(i)) && !HEADING.test(at(i)) && !TABLE_ROW.test(at(i)) && !BULLET.test(at(i)) && !NUMBER.test(at(i))) {
      para.push(answerInline(at(i).trim())); i += 1
    }
    blocks.push({ kind: 'p', lines: para })
  }
  return blocks
}

/** The same text while it is still being written: a mark that was opened and not closed yet is closed for now, and one that has only begun is held back, so
 *  no star, tick or half a table is ever seen. What is settled above the last line is never touched. */
export function mendTail(text: string): string {
  const at = text.lastIndexOf('\n') + 1, above = text.slice(0, at)
  let line = text.slice(at)
  // A table row, or the rule under its head, is drawn once it is whole.
  if (/^\s*\|/.test(line) && !/\|\s*$/.test(line.slice(1))) return above
  // "-", "1." or "##" with nothing behind it yet, or a record tag or link that is still open.
  if (/^\s*(?:[-*•]|#{1,6}|\d{1,3}[.)]?)\s*$/.test(line)) return above
  line = line.replace(/[ \t]*!?[[【][^\]】\n]*$/, '').replace(/(\[[^\]\n]*\])\([^)\n]*$/, '$1')
  const ticks = (line.match(/`/g) ?? []).length
  if (ticks % 2) line = /`$/.test(line) ? line.slice(0, -1) : `${line}\``
  const bold = (line.match(/\*\*/g) ?? []).length
  if (bold % 2) line = /\*\*$/.test(line) ? line.slice(0, -2) : /\*$/.test(line) ? `${line}*` : `${line.trimEnd()}**`
  else line = line.replace(/(?<=^|\s)\*$/, '')
  return above + line
}

/** A cell that holds only a number or an amount: drawn right-aligned in tabular figures. */
export const isFigure = (cell: AnswerInline[]): boolean => {
  const flat = (parts: AnswerInline[]): string => parts.map((part) => (typeof part === 'string' ? part : 'bold' in part ? flat(part.bold) : 'em' in part ? flat(part.em) : part.code)).join('')
  const text = flat(cell).trim()
  return /\d/.test(text) && /^[+\-−]?[\d.,\s]+(?:%|₫|đ|VND|VNĐ|tr|k)?$/i.test(text)
}
