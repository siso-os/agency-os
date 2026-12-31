// A message's text drawn with a small, safe subset of
// Markdown, so an agent's answer reads as text, not as marks. Lines that start "- ", "* " or "• " are a bulleted
// list, "1. " or "1) " a numbered one, "# " to "###### " a bold line; **bold** and __bold__ are bold and `code` is
// code. Everything else is drawn as written (line breaks kept). Only React elements are made from the text, never
// HTML, so no markup in a message ever reaches the page. Each run of plain text goes through `inline` (the screen's
// @mention chips, named links and files).
import type { ReactNode } from 'react'

export type Inline = (text: string, key: string) => ReactNode

type Block =
  | { kind: 'text'; lines: string[] }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; start: number; items: string[] }

const BULLET = /^\s{0,6}[-*•]\s+(.*)$/
const NUMBERED = /^\s{0,6}(\d{1,3})[.)]\s+(.*)$/
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/
// An agent's reply starts with "@asker " in front of its first line; when that line is a list item, the mention is
// its own line, so the list starts with its first item.
const LEAD_MENTION = /^((?:@[\w.-]+[\s,:]*)+?)\s*((?:[-*•]|\d{1,3}[.)])\s+.*)$/

/** The message's lines as blocks: runs of plain lines, headings and lists. */
export function blocks(text: string): Block[] {
  const out: Block[] = []
  const lines = text.split('\n')
  const lead = LEAD_MENTION.exec(lines[0] ?? '')
  if (lead) lines.splice(0, 1, lead[1]!.trim(), lead[2]!)
  for (const line of lines) {
    const last = out[out.length - 1]
    const bullet = BULLET.exec(line)
    const numbered = bullet ? null : NUMBERED.exec(line)
    const heading = bullet || numbered ? null : HEADING.exec(line)
    if (bullet || numbered) {
      const ordered = Boolean(numbered)
      const item = bullet ? bullet[1]! : numbered![2]!
      if (last?.kind === 'list' && last.ordered === ordered) last.items.push(item)
      else out.push({ kind: 'list', ordered, start: numbered ? Number(numbered[1]) : 1, items: [item] })
    } else if (heading) {
      out.push({ kind: 'heading', text: heading[1]! })
    } else if (last?.kind === 'text') {
      last.lines.push(line)
    } else if (line.trim() || out.length) {
      out.push({ kind: 'text', lines: [line] })
    }
  }
  // A blank line between a list and what follows is spacing, not text.
  for (const b of out) if (b.kind === 'text') while (b.lines.length && !b.lines[0]!.trim()) b.lines.shift()
  for (const b of out) if (b.kind === 'text') while (b.lines.length && !b.lines[b.lines.length - 1]!.trim()) b.lines.pop()
  return out.filter((b) => b.kind !== 'text' || b.lines.length)
}

const INLINE = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+`)/g

/** One line's bold and code, and the rest through `inline`. */
export function inlineMarks(text: string, inline: Inline, key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}.${i}`
    if (i % 2 === 0) return part ? inline(part, k) : null
    if (part.startsWith('`')) return <code key={k} className="rounded-sm bg-sunken px-1 font-mono text-[0.85em]">{part.slice(1, -1)}</code>
    return <strong key={k} className="font-semibold">{inline(part.slice(2, -2), `${k}.b`)}</strong>
  })
}

/** A message body: its blocks, each drawn with React elements only. */
export function MessageBody({ text, inline, className = '' }: { text: string; inline: Inline; className?: string }) {
  const parts = blocks(text)
  return (
    <div className={`grid gap-1 break-words text-sm leading-relaxed ${className}`} data-message-body="">
      {parts.map((b, i) => {
        const k = `b${i}`
        if (b.kind === 'heading') return <p key={k} className="m-0 font-semibold">{inlineMarks(b.text, inline, k)}</p>
        if (b.kind === 'text') return <p key={k} className="m-0 whitespace-pre-wrap">{inlineMarks(b.lines.join('\n'), inline, k)}</p>
        const items = b.items.map((item, j) => <li key={j} className="pl-0.5">{inlineMarks(item, inline, `${k}.${j}`)}</li>)
        return b.ordered
          ? <ol key={k} start={b.start} className="m-0 grid list-decimal gap-0.5 pl-5">{items}</ol>
          : <ul key={k} className="m-0 grid list-disc gap-0.5 pl-5">{items}</ul>
      })}
    </div>
  )
}
