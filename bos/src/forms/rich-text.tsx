// uihub: siso:bos-rich-text
// Lightweight dependency-free rich text editor. Sanitizer and link normalizer adapted from arc:rich-text-editor (MIT).
import { useRef, useState } from 'react'
import { useShownHtml } from './use-shown-html.ts'
import { Code, Link2, List, ListOrdered, Redo2, Undo2, Unlink } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

const SAFE_URL = /^(https?:|mailto:|tel:|\/|#)/i
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'CANVAS', 'META', 'LINK', 'IMG', 'VIDEO', 'AUDIO'])
const KEEP_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'S', 'DEL', 'STRIKE', 'UL', 'OL', 'LI', 'CODE', 'PRE', 'BLOCKQUOTE', 'A', 'H1', 'H2', 'H3'])

export function normalizeLinkUrl(input: string): string {
  const url = input.trim()
  if (!url) return ''
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('/') || url.startsWith('#')) return url
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) return `mailto:${url}`
  return `https://${url}`
}

/** Strip unsafe tags, event handlers, inline styles, and javascript: URLs while preserving basic formatting. */
export function sanitizeRichHtml(html: string): string {
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/on\w+="[^"]*"/gi, '')
  }
  const src = new DOMParser().parseFromString(html, 'text/html').body
  const cleanNode = (node: Node, out: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        out.appendChild(document.createTextNode(child.textContent ?? ''))
        continue
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue
      const el = child as HTMLElement
      if (DROP_TAGS.has(el.tagName)) continue
      if (!KEEP_TAGS.has(el.tagName)) {
        cleanNode(el, out)
        continue
      }
      const next = document.createElement(el.tagName.toLowerCase())
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') ?? ''
        if (!SAFE_URL.test(href.trim())) {
          cleanNode(el, out)
          continue
        }
        next.setAttribute('href', href.trim())
        next.setAttribute('rel', 'noopener noreferrer')
      }
      cleanNode(el, next)
      out.appendChild(next)
    }
  }
  const container = document.createElement('div')
  cleanNode(src, container)
  return container.innerHTML
}

export interface RichTextProps extends BosCommon {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  label?: string
}

export function RichText({
  value,
  onChange,
  placeholder,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: RichTextProps) {
  const t = useBosT()
  const ref = useRef<HTMLDivElement>(null)
  const [chars, setChars] = useState(() => value.replace(/<[^>]*>/g, '').length)

  useShownHtml(ref, sanitizeRichHtml, value, setChars)

  const emit = () => {
    const el = ref.current
    if (!el) return
    const clean = sanitizeRichHtml(el.innerHTML)
    setChars(el.textContent?.length ?? 0)
    onChange(clean)
  }

  const exec = (cmd: string, arg?: string) => {
    if (readOnly) return
    ref.current?.focus()
    try { document.execCommand(cmd, false, arg) } catch { /* jsdom fallback */ }
    emit()
  }

  const addLink = () => {
    if (readOnly || typeof window === 'undefined') return
    const raw = window.prompt(t('rch.urlPrompt'))
    if (!raw) return
    const normalized = normalizeLinkUrl(raw)
    if (SAFE_URL.test(normalized)) exec('createLink', normalized)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('rch.label')} height={180}>{() => (
      <div className={['bos bos-rch', className].filter(Boolean).join(' ')}>
        {!readOnly ? (
          <div className="bos-rch-bar" role="toolbar" aria-label={label ?? t('rch.label')}>
            <button type="button" title={t('rch.bold')} aria-label={t('rch.bold')} onClick={() => exec('bold')}>B</button>
            <button type="button" title={t('rch.italic')} aria-label={t('rch.italic')} onClick={() => exec('italic')}><em>I</em></button>
            <button type="button" title={t('rch.strike')} aria-label={t('rch.strike')} onClick={() => exec('strikeThrough')}><s>S</s></button>
            <button type="button" title={t('rch.list')} aria-label={t('rch.list')} onClick={() => exec('insertUnorderedList')}><List size={15} aria-hidden="true" /></button>
            <button type="button" title={t('rch.ordered')} aria-label={t('rch.ordered')} onClick={() => exec('insertOrderedList')}><ListOrdered size={15} aria-hidden="true" /></button>
            <button type="button" title={t('rch.code')} aria-label={t('rch.code')} onClick={() => exec('formatBlock', 'PRE')}><Code size={15} aria-hidden="true" /></button>
            <button type="button" title={t('rch.link')} aria-label={t('rch.link')} onClick={addLink}><Link2 size={15} aria-hidden="true" /></button>
            <button type="button" title={t('rch.unlink')} aria-label={t('rch.unlink')} onClick={() => exec('unlink')}><Unlink size={15} aria-hidden="true" /></button>
            <button type="button" title={t('rch.undo')} aria-label={t('rch.undo')} onClick={() => exec('undo')}><Undo2 size={15} aria-hidden="true" /></button>
            <button type="button" title={t('rch.redo')} aria-label={t('rch.redo')} onClick={() => exec('redo')}><Redo2 size={15} aria-hidden="true" /></button>
          </div>
        ) : null}
        <div
          ref={ref}
          className="bos-rch-editor"
          role="textbox"
          aria-multiline="true"
          aria-label={label ?? t('rch.label')}
          contentEditable={!readOnly}
          suppressContentEditableWarning
          data-placeholder={placeholder ?? t('rch.placeholder')}
          onInput={emit}
          onPaste={(e) => {
            if (readOnly) return
            const html = e.clipboardData?.getData('text/html')
            if (html) {
              e.preventDefault()
              try { document.execCommand('insertHTML', false, sanitizeRichHtml(html)) } catch { /* noop */ }
              emit()
            }
          }}
        />
        <div className="bos-rch-foot">{t('rch.chars', { n: formatNumber(chars) })}</div>
      </div>
    )}</BosFrame>
  )
}
