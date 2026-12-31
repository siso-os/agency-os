// uihub: siso:bos-assistant-answer
// An assistant's answer that streams word-by-word with its numbered sources folded neatly below, inline tool count,
// copy/feedback, a calm Stop control while streaming, and honest "stopped" and "could not" states (plain copy, zero
// vendor names or HTTP status codes). Rebuilt on --sys tokens from assistant-ui:elements-streaming-text (MIT) and
// ai-elements:sources (Apache-2.0), reusing @siso-blocks/ui AnswerText and TextShimmer.
import { useState } from 'react'
import { useBrief } from '../hooks/time.ts'
import { BookOpen, Check, ChevronDown, Copy, Link2, RotateCcw, Square, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react'
import { AnswerText, AskSign, Button, StatusBadge, TextShimmer, getLocale, type AiSource, type AiTool } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { guardShopAnswer, plainAiError, type AiErrorKind } from './guards.ts'
import './ai.css'

export type AssistantAnswerState = 'generating' | 'streaming' | 'complete' | 'stopped' | 'error'

export interface AssistantAnswerProps extends BosCommon {
  answerState: AssistantAnswerState
  /** Plain text answer (markdown-like bold/lists/tables handled safely by AnswerText). */
  text?: string
  author?: string
  time?: string
  sources?: AiSource[]
  tools?: AiTool[]
  /** Error class mapped through plainAiError() so no vendor or HTTP code ever shows. (#314) */
  errorKind?: AiErrorKind
  /** Optional custom safe error text. */
  errorText?: string
  /** Optional catalog prices to cross-check mentioned prices in public shop answers. (#259) */
  catalogPrices?: number[]
  /** Optional system-prompt markers that must never echo back. (#259) */
  systemMarkers?: string[]
  onStop?: () => void
  onResume?: () => void
  onFeedback?: (vote: 'up' | 'down' | null) => void
  defaultSourcesOpen?: boolean
}

export function AssistantAnswer({
  answerState,
  text = '',
  author,
  time,
  sources = [],
  tools = [],
  errorKind,
  errorText,
  catalogPrices,
  systemMarkers,
  onStop,
  onResume,
  onFeedback,
  defaultSourcesOpen = false,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: AssistantAnswerProps) {
  const t = useBosT()
  const locale = getLocale() === 'en' ? 'en' : 'vi'
  const [sourcesOpen, setSourcesOpen] = useState(defaultSourcesOpen)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [copied, setCopied] = useBrief<boolean>(false, 1600)
  const [vote, setVote] = useState<'up' | 'down' | null>(null)
  const srcWin = useWindow(sources, 25)

  const guarded = catalogPrices?.length || systemMarkers?.length
    ? guardShopAnswer(text, {
        catalogPrices: catalogPrices ?? [],
        systemMarkers,
        unknownPhrase: t('ans.unknownPrice'),
      })
    : { text, replacedPrices: [] as string[], blockedLeak: false }

  const safeText = guarded.text
  const failedTools = tools.filter((tool) => tool.status === 'failed').length

  const copy = async () => {
    if (!safeText) return
    try {
      await navigator.clipboard.writeText(safeText)
      setCopied(true)
    } catch {
      // clipboard denied
    }
  }

  const pickVote = (next: 'up' | 'down') => {
    const val = vote === next ? null : next
    setVote(val)
    onFeedback?.(val)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ans.label')} height={140}>
      {() => (
        <article
          className={['bos bos-panel bos-ans', className].filter(Boolean).join(' ')}
          data-state={answerState}
          aria-busy={answerState === 'generating' || answerState === 'streaming' || undefined}
          aria-label={author ?? t('ans.label')}
        >
          <header className="bos-ans-head">
            <span className="bos-ans-author">
              <AskSign size={18} className="bos-ans-spark" />
              <b>{author ?? t('ans.defaultAuthor')}</b>
              {time ? <time className="bos-num bos-muted">{time}</time> : null}
            </span>
            <span className="bos-ans-head-right">
              {answerState === 'stopped' ? <StatusBadge tone="warn">{t('ans.stopped')}</StatusBadge> : null}
              {answerState === 'error' ? <StatusBadge tone="crit">{t('ans.couldNot')}</StatusBadge> : null}
              {!readOnly && (answerState === 'generating' || answerState === 'streaming') && onStop ? (
                <Button size="sm" variant="outline" onClick={onStop}>
                  <Square size={11} aria-hidden="true" />
                  {t('ans.stop')}
                </Button>
              ) : null}
            </span>
          </header>

          {tools.length > 0 ? (
            <div className="bos-ans-tools">
              <button
                type="button"
                className="bos-ans-chip"
                aria-expanded={toolsOpen}
                onClick={() => setToolsOpen((v) => !v)}
              >
                <Wrench size={13} aria-hidden="true" />
                <span>{t('ans.tools', { count: tools.length })}{failedTools ? ` · ${t('ans.toolFailed', { count: failedTools })}` : ''}</span>
                <ChevronDown size={13} aria-hidden="true" className={toolsOpen ? 'bos-ans-chev-open' : undefined} />
              </button>
              {toolsOpen ? (
                <ul className="bos-ans-tool-list">
                  {tools.map((tool) => (
                    <li key={tool.id} data-status={tool.status ?? 'done'}>
                      <b>{tool.name}</b>
                      {tool.detail ? <span className="bos-muted">{tool.detail}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {answerState === 'generating' ? (
            <TextShimmer as="p" className="bos-ans-wait">{t('ans.generating')}</TextShimmer>
          ) : answerState === 'error' ? (
            <div className="bos-ans-error" role="alert">
              <p dir="auto">{errorText ?? plainAiError(errorKind, locale)}</p>
              {!readOnly && onRetry ? (
                <Button size="sm" variant="outline" onClick={onRetry}>
                  <RotateCcw size={13} aria-hidden="true" />
                  {t('core.retry')}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="bos-ans-body" aria-live={answerState === 'streaming' ? 'polite' : undefined} dir="auto">
              {safeText ? <AnswerText text={safeText} /> : <span className="bos-muted">—</span>}
              {answerState === 'streaming' ? <span className="bos-ans-caret" aria-hidden="true" /> : null}
            </div>
          )}

          {guarded.blockedLeak ? (
            <p className="bos-ans-guard" role="status">{t('ans.guardLeak')}</p>
          ) : guarded.replacedPrices.length > 0 ? (
            <p className="bos-ans-guard" role="status">{t('ans.guardPrice', { count: guarded.replacedPrices.length })}</p>
          ) : null}

          {answerState === 'stopped' ? (
            <div className="bos-ans-stopped-bar">
              <span className="bos-muted">{t('ans.stoppedNote')}</span>
              {!readOnly && onResume ? (
                <Button size="sm" variant="outline" onClick={onResume}>{t('ans.continue')}</Button>
              ) : null}
            </div>
          ) : null}

          {sources.length > 0 && (answerState === 'complete' || answerState === 'stopped') ? (
            <div className="bos-ans-sources">
              <button
                type="button"
                className="bos-ans-chip"
                aria-expanded={sourcesOpen}
                onClick={() => setSourcesOpen((v) => !v)}
              >
                <BookOpen size={13} aria-hidden="true" />
                <span>{t('ans.sources', { count: sources.length })}</span>
                <ChevronDown size={13} aria-hidden="true" className={sourcesOpen ? 'bos-ans-chev-open' : undefined} />
              </button>
              {sourcesOpen ? (
                <>
                  <ol className="bos-ans-source-list">
                    {srcWin.shown.map((src, i) => (
                      <li key={src.id}>
                        <span className="bos-ans-source-num bos-num">{i + 1}</span>
                        <span className="bos-ans-source-copy">
                          {src.href ? (
                            <a href={src.href} target="_blank" rel="noreferrer">
                              <Link2 size={12} aria-hidden="true" />
                              <Trunc>{src.label}</Trunc>
                            </a>
                          ) : (
                            <Trunc>{src.label}</Trunc>
                          )}
                          {src.note ? <small className="bos-muted">{src.note}</small> : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {srcWin.hasMore ? <MoreRow shown={srcWin.shown.length} total={srcWin.total} step={srcWin.step} onMore={srcWin.showMore} /> : null}
                </>
              ) : null}
            </div>
          ) : null}

          {answerState === 'complete' && (safeText || (!readOnly && onFeedback)) ? (
            <footer className="bos-ans-foot">
              {safeText ? (
                <button
                  type="button"
                  className="bos-ans-icon-btn"
                  onClick={() => void copy()}
                  aria-label={copied ? t('ans.copied') : t('ans.copy')}
                  title={copied ? t('ans.copied') : t('ans.copy')}
                >
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                </button>
              ) : null}
              {!readOnly && onFeedback ? (
                <>
                  <button
                    type="button"
                    className="bos-ans-icon-btn"
                    aria-pressed={vote === 'up'}
                    aria-label={t('ans.helpful')}
                    onClick={() => pickVote('up')}
                  >
                    <ThumbsUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="bos-ans-icon-btn"
                    aria-pressed={vote === 'down'}
                    aria-label={t('ans.unhelpful')}
                    onClick={() => pickVote('down')}
                  >
                    <ThumbsDown size={14} aria-hidden="true" />
                  </button>
                </>
              ) : null}
              <span className="bos-muted bos-ans-said" aria-live="polite">
                {copied ? t('ans.copied') : vote ? t('ans.thanks') : ''}
              </span>
            </footer>
          ) : null}
        </article>
      )}
    </BosFrame>
  )
}
