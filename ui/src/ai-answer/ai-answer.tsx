// uihub: easyui:ai-response
// An assistant's answer, rebuilt on the --sys roles from EasyUI's AI Response (MIT; the hub holds its shot, not its
// code): who answered and when, the tools it used folded into one line ("Đã dùng 3 công cụ"), the answer, numbered
// sources, and copy / helpful / not helpful. Four states that each look different (house rule 9): generating (a calm
// shimmer, Arc's text-shimmer, before the first word), streaming (the text grows, a caret at its end), complete, and
// error with Thử lại. Text is plain: answer-blocks.ts reads the marks a model types by habit (bold, lists, tables)
// and hides the record tags; pass children for anything richer. Nothing here renders HTML or a link from the model.
import { Fragment, memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { AskSign } from '../ask-box/ask-sign.tsx'
import { Check, ChevronDown, Copy, RotateCcw, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react'
import { TextShimmer } from '../arc/text-shimmer/text-shimmer.tsx'
import { answerBlocks, isFigure, mendTail, plainAnswer, type AnswerBlock, type AnswerInline } from './answer-blocks.ts'
import './ai-answer.css'

export type AiAnswerState = 'generating' | 'streaming' | 'complete' | 'error'

export interface AiTool { id: string; name: string; status?: 'done' | 'failed' | 'running'; detail?: string }
export interface AiSource { id: string; label: string; href?: string; note?: string }

export interface AiAnswerProps {
  state: AiAnswerState
  /** The answer as the model typed it: plain text with its habitual marks (bold, italic, lists, tables). */
  text?: string
  /** Or the answer as nodes, for tables or links the caller builds. */
  children?: ReactNode
  author?: string
  /** The model or agent behind it, quiet beside the author. */
  model?: string
  /** When, already formatted: "14:20". */
  time?: string
  tools?: AiTool[]
  sources?: AiSource[]
  error?: { title: string; why?: string }
  onRetry?: () => void
  /** Helpful or not; the buttons show only when it is given. */
  onFeedback?: (value: 'up' | 'down' | null) => void
  /** The line that shimmers before the first word. */
  generatingText?: string
  className?: string
}

/** How one string of the answer is drawn: as it is, or word by word while it settles. */
type Draw = (words: string) => ReactNode
const inline = (parts: AnswerInline[], draw: Draw): ReactNode => parts.map((part, index) => (
  typeof part === 'string' ? <Fragment key={index}>{draw(part)}</Fragment> : 'bold' in part ? <strong key={index}>{inline(part.bold, draw)}</strong> : 'em' in part ? <em key={index}>{inline(part.em, draw)}</em> : <code key={index}>{part.code}</code>
))
const wordsIn = (words: string) => words.split(/\s+/).filter(Boolean).length
const wordsOf = (parts: AnswerInline[]): number => parts.reduce<number>((n, part) => n + (typeof part === 'string' ? wordsIn(part) : 'bold' in part ? wordsOf(part.bold) : 'em' in part ? wordsOf(part.em) : 0), 0)
const linesOf = (block: AnswerBlock): AnswerInline[][] => (block.kind === 'heading' ? [block.text] : block.kind === 'p' ? block.lines : block.kind === 'table' ? [...(block.head ?? []), ...block.rows.flat()] : block.items)

/** One paragraph, list or table. Drawn again only when its own words changed: what stands above the line being written is never touched. */
const Block = memo(function Block({ block, first, after }: { block: AnswerBlock; /** The number of its first word in the whole answer. */ first: number; /** When each word comes up. Left out, all of it simply stands. */ after?: readonly number[]; said: string }) {
  let n = first
  const draw: Draw = (text) => (after ? text.split(/(\s+)/).map((word, i) => (!word || /^\s/.test(word) ? word : <span key={i} className="aa-w" style={{ animationDelay: `${after[n++] ?? 0}ms` }}>{word}</span>)) : text)
  if (block.kind === 'heading') return <p className="aa-heading">{inline(block.text, draw)}</p>
  if (block.kind === 'ul') return <ul>{block.items.map((item, i) => <li key={i}>{inline(item, draw)}</li>)}</ul>
  if (block.kind === 'ol') return <ol start={block.start}>{block.items.map((item, i) => <li key={i}>{inline(item, draw)}</li>)}</ol>
  if (block.kind === 'table') {
    return (
      <div className="aa-table" tabIndex={0}>
        <table>
          {block.head ? <thead><tr>{block.head.map((cell, i) => <th key={i} scope="col">{inline(cell, draw)}</th>)}</tr></thead> : null}
          <tbody>
            {block.rows.map((row, r) => (
              <tr key={r}>{row.map((cell, c) => <td key={c} data-figure={isFigure(cell) || undefined}>{inline(cell, draw)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return <p>{block.lines.map((line, i) => <span key={i}>{i ? <br /> : null}{inline(line, draw)}</span>)}</p>
}, (was, now) => was.said === now.said && was.first === now.first && was.after === now.after)

/** The most a whole answer may take to settle when all of it is there at once, in milliseconds: it is an arrival, never a wait. */
const SETTLE = 280

/** A model's plain text as paragraphs, headings, lists and tables (answer-blocks.ts): never HTML, never its links. `coming`: more is on its way, so an
 *  open mark at the end is mended and the word being written is held until it is whole. `settles`: each new word comes up where it will stay, one after
 *  another, so no line moves; all of them are in the page at once for whoever reads with their ears. */
export function AnswerText({ text, coming = false, settles = false }: { text: string; coming?: boolean; settles?: boolean }) {
  const blocks = answerBlocks(coming ? mendTail(text.replace(/\S+$/, '')) : text), counts = blocks.map((block) => linesOf(block).reduce((n, line) => n + wordsOf(line), 0)), many = counts.reduce((n, one) => n + one, 0)
  // A word keeps the moment it was given, or it would come up a second time.
  const after = useRef<number[]>([]), from = after.current.length, step = Math.min(18, SETTLE / Math.max(1, many - from))
  if (settles) while (after.current.length < many) after.current.push(Math.round((after.current.length - from) * step))
  let first = 0
  return <>{blocks.map((block, index) => { const at = first; first += counts[index]!; return <Block key={index} block={block} first={at} after={settles ? after.current : undefined} said={JSON.stringify(block)} /> })}</>
}

export function AiAnswer({
  state, text, children, author = kitT('ai.author'), model, time, tools, sources, error, onRetry, onFeedback,
  generatingText = kitT('ai.generating'), className,
}: AiAnswerProps) {
  const t = useKitT()
  const [toolsOpen, setToolsOpen] = useState(false)
  const [vote, setVote] = useState<'up' | 'down' | null>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const usedTools = tools ?? []
  const failedTools = usedTools.filter((tool) => tool.status === 'failed').length

  const copy = async () => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(plainAnswer(text))
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // the clipboard refused (no permission): the button stays as it was
    }
  }
  const pick = (next: 'up' | 'down') => {
    const value = vote === next ? null : next
    setVote(value)
    onFeedback?.(value)
  }

  return (
    <article className={['aa', className].filter(Boolean).join(' ')} data-state={state} aria-busy={state === 'generating' || state === 'streaming' || undefined}>
      <header className="aa-head">
        <AskSign size={18} className="aa-spark" />
        <span className="aa-author">{author}</span>
        {model ? <span className="aa-quiet">{model}</span> : null}
        {time ? <time className="aa-quiet aa-time">{time}</time> : null}
      </header>

      {usedTools.length ? (
        <div className="aa-tools">
          <button type="button" className="aa-chip" aria-expanded={toolsOpen} onClick={() => setToolsOpen((open) => !open)}>
            <Wrench size={13} strokeWidth={1.75} aria-hidden="true" />
            {t('ai.tools', { count: usedTools.length })}{failedTools ? t('ai.toolErrors', { count: failedTools }) : ''}
            <ChevronDown size={14} strokeWidth={1.75} className="aa-chevron" aria-hidden="true" />
          </button>
          {toolsOpen ? (
            <ul className="aa-tool-list">
              {usedTools.map((tool) => (
                <li key={tool.id} data-status={tool.status ?? 'done'}>
                  <span className="aa-tool-name">{tool.name}</span>
                  {tool.detail ? <span className="aa-quiet">{tool.detail}</span> : null}
                  {tool.status === 'failed' ? <span className="aa-tool-failed">{t('run.failedLower')}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {state === 'generating' ? (
        <TextShimmer as="p" className="aa-wait">{generatingText}</TextShimmer>
      ) : state === 'error' ? (
        <div className="aa-error" role="alert">
          <p><strong>{error?.title ?? t('ai.error')}</strong>{error?.why ? `. ${error.why}` : ''}</p>
          {onRetry ? <button type="button" className="aa-link" onClick={onRetry}><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />{t('table.retry')}</button> : null}
        </div>
      ) : (
        <div className="aa-body" aria-live={state === 'streaming' ? 'polite' : undefined}>
          {children ?? (text ? <AnswerText text={text} /> : null)}
          {state === 'streaming' ? <span className="aa-caret" aria-hidden="true" /> : null}
        </div>
      )}

      {state === 'complete' && sources?.length ? (
        <div className="aa-sources">
          <p className="aa-quiet">{t('ai.sources')}</p>
          <ol>
            {sources.map((source) => (
              <li key={source.id}>
                {source.href ? <a href={source.href}>{source.label}</a> : <span>{source.label}</span>}
                {source.note ? <span className="aa-quiet"> · {source.note}</span> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {state === 'complete' && (text || onFeedback) ? (
        <div className="aa-actions">
          {text ? (
            <button type="button" className="aa-icon" onClick={() => void copy()} aria-label={copied ? t('ai.copied') : t('ai.copyAnswer')} title={copied ? t('ai.copied') : t('ai.copy')}>
              {copied ? <Check size={15} strokeWidth={1.75} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.75} aria-hidden="true" />}
            </button>
          ) : null}
          {onFeedback ? (
            <>
              <button type="button" className="aa-icon" aria-pressed={vote === 'up'} aria-label={t('ai.helpful')} title={t('ai.helpful')} onClick={() => pick('up')}><ThumbsUp size={15} strokeWidth={1.75} aria-hidden="true" /></button>
              <button type="button" className="aa-icon" aria-pressed={vote === 'down'} aria-label={t('ai.unhelpful')} title={t('ai.unhelpful')} onClick={() => pick('down')}><ThumbsDown size={15} strokeWidth={1.75} aria-hidden="true" /></button>
            </>
          ) : null}
          <span className="aa-quiet aa-said" aria-live="polite">{copied ? t('ai.copied') : vote ? t('ai.thanks') : ''}</span>
        </div>
      ) : null}
    </article>
  )
}
