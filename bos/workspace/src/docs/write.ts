// origin: siso build. A page's blocks from plain lines, and a page's words back out of its blocks. Samples, templates and agents
// write this way; the editor keeps blocks.
//   # Heading      - point      1. step      [ ] to do      [x] done      > quote      ---
//   ! info Lightbulb | a note   ::page <doc>   ::view <table> <view>   ::board <board>   ::card <card>
//   Inside a line: **bold**, `code`, [words](https://…), @[person:id], @[doc:id], @[row:id]
import { newId } from '../base/model.ts'

type Words = { type: 'text'; text: string; styles: Record<string, boolean> }
export type Bit = Words | { type: 'mention'; props: { of: string; id: string } } | { type: 'link'; href: string; content: Words[] }
export interface Block { id: string; type: string; props?: Record<string, unknown>; content?: Bit[]; children?: Block[] }

const bits = (line: string): Bit[] => line.split(/(\*\*[^*]+\*\*|`[^`]+`|@\[\w+:[^\]]+\]|\[[^[\]]+\]\((?:https?:\/\/|mailto:|tel:)[^\s()<>"']+\))/).filter(Boolean).map((part): Bit => {
  const at = /^@\[(\w+):([^\]]+)\]$/.exec(part)
  if (at) return { type: 'mention', props: { of: at[1]!, id: at[2]! } }
  const link = /^\[([^[\]]+)\]\((\S+)\)$/.exec(part)
  if (link) return { type: 'link', href: link[2]!, content: [{ type: 'text', text: link[1]!, styles: {} }] }
  if (part.startsWith('**')) return { type: 'text', text: part.slice(2, -2), styles: { bold: true } }
  if (part.startsWith('`')) return { type: 'text', text: part.slice(1, -1), styles: { code: true } }
  return { type: 'text', text: part, styles: {} }
})
const LINES: [RegExp, (found: RegExpExecArray) => Omit<Block, 'id'>][] = [
  [/^(#{1,3}) (.*)$/, ([, marks, text]) => ({ type: 'heading', props: { level: marks!.length }, content: bits(text!) })],
  [/^\[( |x)\](?: (.*))?$/, ([, tick, text]) => ({ type: 'checkListItem', props: { checked: tick === 'x' }, content: bits(text ?? '') })],
  [/^- (.*)$/, ([, text]) => ({ type: 'bulletListItem', content: bits(text!) })],
  [/^\d+\. (.*)$/, ([, text]) => ({ type: 'numberedListItem', content: bits(text!) })],
  [/^> (.*)$/, ([, text]) => ({ type: 'quote', content: bits(text!) })],
  [/^---$/, () => ({ type: 'divider' })],
  [/^! (\w+) (\w+) \| (.*)$/, ([, tone, icon, text]) => ({ type: 'callout', props: { icon: `${icon}:${tone}` }, content: bits(text!) })],
  [/^::page (\S+)$/, ([, doc]) => ({ type: 'page', props: { doc } })],
  [/^::board (\S+)$/, ([, board]) => ({ type: 'board', props: { board } })],
  [/^::card (?:card\/)?(\S+)$/, ([, card]) => ({ type: 'number', props: { card } })],
  [/^::view (\S+) (\S+)$/, ([, table, view]) => ({ type: 'view', props: { table, view } })],
]
export function write(text: string): Block[] {
  const out: Block[] = []
  for (const raw of text.trim().split('\n')) {
    const line = raw.trimStart()
    if (!line.trim()) continue
    const block: Block = { id: newId(), ...(LINES.map(([shape, make]) => { const found = shape.exec(line); return found && make(found) }).find(Boolean) ?? { type: 'paragraph', content: bits(line) }) }
    const under = raw.startsWith('  ') && out.at(-1)
    if (under) (under.children ??= []).push(block); else out.push(block)
  }
  return out
}

/** What a mention is called now: `nameOf(box)` (base/links.ts). Without it a mention is left out. */
export type Naming = (of: string, id: string) => string
const wordsOf = (content: unknown, name?: Naming): string => Array.isArray(content) ? content.map((bit) => { const { type, text, props, content: under } = bit as { type: string; text?: string; props?: { of: string; id: string }; content?: unknown }; return type === 'text' ? text ?? '' : type === 'mention' && props ? name?.(props.of, props.id) ?? '' : wordsOf(under, name) }).join('') : ''
export interface Line { id: string; type: string; level: number; text: string }
/** Every line of a page, in order, with the ones inside others. */
export const linesOf = (body: unknown[], name?: Naming): Line[] => (body as Block[]).flatMap((block) => [{ id: block.id, type: block.type, level: Number(block.props?.level ?? 0), text: wordsOf(block.content, name) }, ...linesOf(block.children ?? [], name)])
export const textOf = (body: unknown[], name?: Naming): string => linesOf(body, name).map((line) => line.text).filter(Boolean).join('\n')
/** A place that still has to be filled in: "[your address]". An answer with one of them is not ready. */
export const gapsIn = (doc: { title: string; body: unknown[] }): string[] => [...new Set([doc.title, textOf(doc.body)].join('\n').match(/\[[^\]\n]{2,80}\]/g) ?? [])]
/** The first sentence or two, for a card. */
export const opening = (body: unknown[], most = 140, name?: Naming): string => { const text = linesOf(body, name).filter((line) => line.type !== 'heading' && line.text).map((line) => line.text).join(' '); return text.length > most ? `${text.slice(0, most).replace(/\s\S*$/, '')}…` : text }
/** Every page, row and person a page mentions or holds, as "doc:abc": things of two kinds can have one id. */
export const mentionsOf = (body: unknown[]): string[] => (body as Block[]).flatMap((block) => [...(Array.isArray(block.content) ? block.content : []).flatMap((bit) => (bit.type === 'mention' ? [`${bit.props.of}:${bit.props.id}`] : [])), ...(block.type === 'page' ? [`doc:${block.props?.doc}`] : []), ...mentionsOf(block.children ?? [])])
