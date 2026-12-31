// uihub: siso:bos-tool-call
// One collapsible tool invocation in an assistant thread: clear status mark, duration, human summary, and an
// expandable panel showing cleaned arguments (nulls stripped) and result JSON with copy button. Blocks write tools
// on read-only assistants. Shape from hyperblur:tool-call-card (MIT) and ai-elements:tool (Apache-2.0).
import { useId, useState, type ReactNode } from 'react'
import { useBrief } from '../hooks/time.ts'
import { Check, ChevronDown, Clock, Copy, LoaderCircle, ShieldAlert, Wrench, X } from 'lucide-react'
import { StatusBadge, formatMs, type Tone } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { isForbiddenWriteTool, prepareToolCallArgs } from './guards.ts'
import './ai.css'

export type ToolCallStatus = 'running' | 'done' | 'error' | 'denied' | 'awaiting'

export interface ToolCallProps extends BosCommon {
  /** Machine tool name (e.g. "lookup_stock"). */
  name: string
  /** Optional plain-language title shown above the tool name. */
  title?: string
  /** Optional one-line summary of what it found or did. */
  summary?: string
  state: ToolCallStatus
  /** Duration in milliseconds. */
  durationMs?: number
  /** Input arguments passed to the tool. */
  args?: Record<string, unknown> | string
  /** Result returned by the tool. */
  result?: Record<string, unknown> | unknown[] | string
  /** Plain error explanation when state === 'error' or 'denied'. */
  error?: string
  /** If true, flags write/confirm tool names as forbidden. (#338) */
  readOnlyAssistant?: boolean
  defaultOpen?: boolean
}

const STATE_TONE: Record<ToolCallStatus, Tone> = {
  running: 'live',
  done: 'ok',
  error: 'crit',
  denied: 'warn',
  awaiting: 'next',
}

function formatJson(value: unknown): string {
  if (value === undefined) return ''
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      if (parsed && typeof parsed === 'object') return JSON.stringify(parsed, null, 2)
    } catch {
      return value
    }
    return value
  }
  return JSON.stringify(value, null, 2)
}

function highlightJson(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const re = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?|\btrue\b|\bfalse\b|\bnull\b)/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    if (match[1] !== undefined) {
      nodes.push(<span key={match.index} className={match[2] ? 'bos-tcc-k' : 'bos-tcc-s'}>{match[1]}</span>)
      if (match[2]) nodes.push(match[2])
    } else {
      nodes.push(<span key={match.index} className="bos-tcc-n">{match[3]}</span>)
    }
    last = match.index + match[0].length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

export function ToolCall({
  name,
  title,
  summary,
  state,
  durationMs,
  args,
  result,
  error,
  readOnlyAssistant = false,
  defaultOpen = false,
  status,
  why,
  onRetry,
  className,
}: ToolCallProps) {
  const t = useBosT()
  const uid = useId()
  const forbidden = isForbiddenWriteTool(name, readOnlyAssistant)
  const effectiveState: ToolCallStatus = forbidden ? 'denied' : state
  const [open, setOpen] = useState(defaultOpen || effectiveState === 'error' || forbidden)
  const [copied, setCopied] = useBrief<boolean>(false, 1500)

  const cleanedArgs = args && typeof args === 'object' ? prepareToolCallArgs(args) : args
  const argsText = formatJson(cleanedArgs)
  const resultText = formatJson(result)
  const panelId = `${uid}-panel`

  const copyResult = async () => {
    if (!resultText) return
    try {
      await navigator.clipboard.writeText(resultText)
      setCopied(true)
    } catch {
      // clipboard denied
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('tool.label')} height={60}>
      {() => (
        <div
          className={['bos bos-tcc', className].filter(Boolean).join(' ')}
          data-open={open || undefined}
          data-state={effectiveState}
        >
          <button
            type="button"
            className="bos-tcc-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="bos-tcc-icon" aria-hidden="true">
              {effectiveState === 'running' ? <LoaderCircle size={14} className="bos-ai-spin" /> :
               effectiveState === 'error' ? <X size={14} /> :
               effectiveState === 'denied' ? <ShieldAlert size={14} /> :
               effectiveState === 'awaiting' ? <Clock size={14} /> :
               <Wrench size={14} />}
            </span>
            <span className="bos-tcc-copy">
              <span className="bos-tcc-title">
                <Trunc>{title ?? name}</Trunc>
                {title ? <code className="bos-tcc-name">{name}</code> : null}
              </span>
              {summary ? <span className="bos-tcc-summary"><Trunc>{summary}</Trunc></span> : null}
            </span>
            <span className="bos-tcc-meta">
              <StatusBadge tone={STATE_TONE[effectiveState]}>{t(`tool.state.${effectiveState}`)}</StatusBadge>
              {durationMs != null ? <span className="bos-num bos-muted">{formatMs(durationMs)}</span> : null}
              <ChevronDown size={15} aria-hidden="true" className="bos-tcc-chevron" />
            </span>
          </button>

          <div id={panelId} className="bos-tcc-panel" role="region" aria-label={title ?? name}>
            <div className="bos-tcc-inner">
              {forbidden ? (
                <p className="bos-tcc-error" role="alert">{t('tool.blockedWrite')}</p>
              ) : error ? (
                <p className="bos-tcc-error" role="alert">{error}</p>
              ) : null}

              <div className="bos-tcc-row">
                <span className="bos-tcc-label">{t('tool.args')}</span>
                {argsText ? (
                  <pre className="bos-tcc-code" tabIndex={0}>{highlightJson(argsText)}</pre>
                ) : (
                  <span className="bos-muted">{t('tool.noArgs')}</span>
                )}
              </div>

              <div className="bos-tcc-row">
                <span className="bos-tcc-label">{t('tool.result')}</span>
                {resultText ? (
                  <div className="bos-tcc-res-wrap">
                    <pre className="bos-tcc-code" tabIndex={0}>{highlightJson(resultText)}</pre>
                    <button
                      type="button"
                      className="bos-tcc-copy-btn"
                      aria-label={copied ? t('tool.copied') : t('tool.copy')}
                      onClick={() => void copyResult()}
                    >
                      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                    </button>
                  </div>
                ) : (
                  <span className="bos-muted">
                    {effectiveState === 'running' ? t('tool.waiting') : t('tool.noResult')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </BosFrame>
  )
}
