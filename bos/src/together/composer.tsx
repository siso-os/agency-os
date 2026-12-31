// uihub: siso:bos-composer
// The shared message box used by inbox replies, team chat and inline record comments: auto-grows, mentions people and
// records with @, attaches files by drop or paste, opens commands on /, sends on Enter (Shift+Enter for a newline,
// respecting Vietnamese IME composition), and offers a voice note button callback.
import { useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { useFollowing, useGrow } from '../hooks/page.ts'
import { AtSign, FileText, Image as ImageIcon, Mic, MicOff, Paperclip, SendHorizontal, Square, Terminal, X } from 'lucide-react'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { ActorMark, formatBytes, joinCls, type TogetherActor } from './shared.tsx'
import './together.css'

export interface ComposerMention {
  id: string
  label: string
  kind: 'person' | 'agent' | 'record'
  detail?: string
  avatar?: string
}

export interface ComposerCommand {
  id: string
  label: string
  description: string
}

export interface ComposerAttachment {
  id: string
  name: string
  size?: number
  kind?: 'image' | 'file'
  /** Optional local preview URL (e.g. from pasted screenshot). (#404) */
  previewUrl?: string
}

export interface ComposerSubmitPayload {
  text: string
  attachments: ComposerAttachment[]
}

export interface ComposerProps extends BosCommon {
  value?: string
  onChange?: (value: string) => void
  onSubmit?: (payload: ComposerSubmitPayload) => void
  mentions?: ComposerMention[]
  commands?: ComposerCommand[]
  attachments?: ComposerAttachment[]
  onAttachmentsChange?: (next: ComposerAttachment[]) => void
  /** Callback when the user clicks the voice note button. */
  onVoiceNote?: () => void
  recording?: boolean
  /** When true, render a prominent "Stop answer" button during read-aloud. (#145) */
  speaking?: boolean
  onStopSpeaking?: () => void
  placeholder?: string
  /** Optional reply banner shown above the input (e.g. "Replying to Hana Le"). */
  replyLabel?: string
  onCancelReply?: () => void
  /** Compact layout for inline record comments. */
  compact?: boolean
  /** Plain multiline project reason. The parent owns the draft until the write succeeds. */
  projectUpdate?: { ready: boolean; hasFacts?: boolean; post: string; hint: string }
  disabled?: boolean
}

function filesToAttachments(files: FileList | File[]): ComposerAttachment[] {
  return Array.from(files).map((file, idx) => {
    const isImage = file.type.startsWith('image/')
    let previewUrl: string | undefined
    if (isImage && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        previewUrl = URL.createObjectURL(file)
      } catch {
        previewUrl = undefined
      }
    }
    return {
      id: `att-${Date.now()}-${idx}-${file.name}`,
      name: file.name || 'attachment',
      size: file.size,
      kind: isImage ? 'image' : 'file',
      previewUrl,
    }
  })
}

export function Composer({
  value,
  onChange,
  onSubmit,
  mentions = [],
  commands = [],
  attachments: controlledAttachments,
  onAttachmentsChange,
  onVoiceNote,
  recording,
  speaking,
  onStopSpeaking,
  placeholder,
  replyLabel,
  onCancelReply,
  compact,
  projectUpdate,
  disabled,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ComposerProps) {
  const t = useBosT()
  const [localText, setLocalText] = useState('')
  const [localFiles, setLocalFiles] = useState<ComposerAttachment[]>([])
  const [dragging, setDragging] = useState(false)
  const [pickerDismissed, setPickerDismissed] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const text = value !== undefined ? value : localText
  const files = controlledAttachments !== undefined ? controlledAttachments : localFiles

  const setText = (next: string) => {
    setPickerDismissed(false)
    if (value === undefined) setLocalText(next)
    onChange?.(next)
  }

  const setFiles = (next: ComposerAttachment[]) => {
    if (controlledAttachments === undefined) setLocalFiles(next)
    onAttachmentsChange?.(next)
  }

  // Auto-grow height up to 160px
  useGrow(textareaRef, text, compact ? 36 : 42, 160)

  // Detect @mention or /command token at end of text
  const trigger = useMemo(() => {
    if (pickerDismissed) return null
    const mentionMatch = text.match(/(?:^|\s)@([^\s@]*)$/)
    if (mentionMatch && mentions.length) {
      const q = (mentionMatch[1] ?? '').toLowerCase()
      const items = mentions.filter((m) => `${m.label} ${m.detail ?? ''}`.toLowerCase().includes(q)).slice(0, 6)
      if (items.length) return { kind: 'mention' as const, query: mentionMatch[1] ?? '', items }
    }
    const cmdMatch = text.match(/^\/([^\s]*)$/)
    if (cmdMatch && commands.length) {
      const q = (cmdMatch[1] ?? '').toLowerCase()
      const items = commands.filter((c) => `${c.id} ${c.label} ${c.description}`.toLowerCase().includes(q)).slice(0, 6)
      if (items.length) return { kind: 'command' as const, query: cmdMatch[1] ?? '', items }
    }
    return null
  }, [text, mentions, commands, pickerDismissed])
  const [activeIdx, setActiveIdx] = useFollowing(0, `${trigger?.kind} ${trigger?.query}`)

  const insertMention = (item: ComposerMention) => {
    const next = text.replace(/@([^\s@]*)$/, `@${item.label} `)
    setText(next)
    textareaRef.current?.focus()
  }

  const insertCommand = (item: ComposerCommand) => {
    setText(`/${item.id} `)
    textareaRef.current?.focus()
  }

  const canSend = !readOnly && !disabled && (projectUpdate ? projectUpdate.ready && (!!projectUpdate.hasFacts || !!text.trim()) : Boolean(text.trim() || files.length))

  const revokeAttachment = (att: ComposerAttachment) => {
    if (att.previewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(att.previewUrl)
      } catch {
        // ignore
      }
    }
  }

  const submit = () => {
    if (!canSend) return
    onSubmit?.({ text: text.trim(), attachments: files })
    if (projectUpdate) return
    setText('')
    files.forEach(revokeAttachment)
    setFiles([])
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (projectUpdate) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing && e.keyCode !== 229) {
        e.preventDefault()
        submit()
      }
      return
    }
    if (trigger) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIdx((i) => (i + 1) % trigger.items.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIdx((i) => (i - 1 + trigger.items.length) % trigger.items.length)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setPickerDismissed(true)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        if (trigger.kind === 'mention') insertMention(trigger.items[activeIdx]!)
        else insertCommand(trigger.items[activeIdx]!)
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      submit()
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (projectUpdate || readOnly || disabled) return
    if (e.dataTransfer.files?.length) {
      setFiles([...files, ...filesToAttachments(e.dataTransfer.files)])
    }
  }

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (projectUpdate || readOnly || disabled) return
    if (e.clipboardData.files?.length) {
      e.preventDefault()
      setFiles([...files, ...filesToAttachments(e.clipboardData.files)])
    }
  }

  const actorForMention = (m: ComposerMention): TogetherActor => ({
    id: m.id,
    name: m.label,
    kind: m.kind === 'agent' ? 'agent' : m.kind === 'record' ? 'system' : 'person',
    avatar: m.avatar,
  })

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('composer.label')} height={96}>
      {() => (
        <div
          className={joinCls('bos bos-composer', className)}
          data-compact={compact || undefined}
          data-dragging={dragging || undefined}
          data-readonly={readOnly || undefined}
          onDragOver={(e) => { e.preventDefault(); if (!projectUpdate && !readOnly && !disabled) setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {trigger ? (
            <div className="bos-composer-picker" role="listbox" aria-label={trigger.kind === 'mention' ? t('composer.mentions') : t('composer.commands')}>
              {trigger.kind === 'mention'
                ? trigger.items.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIdx}
                      className="bos-composer-option"
                      onMouseDown={(e) => { e.preventDefault(); insertMention(item) }}
                    >
                      <ActorMark actor={actorForMention(item)} size={24} />
                      <span className="bos-composer-opt-copy">
                        <b>{item.label}</b>
                        {item.detail ? <small className="bos-muted">{item.detail}</small> : null}
                      </span>
                      <span className="bos-composer-opt-kind">{t(`composer.kind.${item.kind}`)}</span>
                    </button>
                  ))
                : trigger.items.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIdx}
                      className="bos-composer-option"
                      onMouseDown={(e) => { e.preventDefault(); insertCommand(item) }}
                    >
                      <span className="bos-composer-cmd-icon" aria-hidden="true"><Terminal size={13} /></span>
                      <span className="bos-composer-opt-copy">
                        <b>/{item.id}</b>
                        <small className="bos-muted">{item.description}</small>
                      </span>
                    </button>
                  ))}
            </div>
          ) : null}

          {replyLabel ? (
            <div className="bos-composer-reply">
              <span className="bos-trunc">{replyLabel}</span>
              {onCancelReply ? (
                <button type="button" aria-label={t('composer.cancelReply')} onClick={onCancelReply}>
                  <X size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          {files.length > 0 ? (
            <ul className="bos-composer-files" aria-label={t('composer.attachments')}>
              {files.map((file) => (
                <li key={file.id} className="bos-composer-file" data-has-preview={Boolean(file.previewUrl) || undefined}>
                  {file.previewUrl ? (
                    <img src={file.previewUrl} alt={file.name} className="bos-composer-thumb" />
                  ) : file.kind === 'image' ? <ImageIcon size={13} aria-hidden="true" /> : <FileText size={13} aria-hidden="true" />}
                  <span className="bos-trunc">{file.name}</span>
                  {file.size != null ? <small className="bos-num bos-muted">{formatBytes(file.size)}</small> : null}
                  {!readOnly ? (
                    <button
                      type="button"
                      aria-label={t('composer.removeFile', { name: file.name })}
                      onClick={() => {
                        revokeAttachment(file)
                        setFiles(files.filter((f) => f.id !== file.id))
                      }}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="bos-composer-row">
            <textarea
              ref={textareaRef}
              autoFocus={!!projectUpdate}
              rows={projectUpdate ? 2 : 1}
              value={text}
              disabled={readOnly || disabled}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              placeholder={placeholder ?? t('composer.placeholder')}
              aria-label={placeholder ?? t('composer.placeholder')}
            />
          </div>

          <div className="bos-composer-bar">
            {projectUpdate ? <span className="bos-muted">{projectUpdate.hint}</span> : <div className="bos-composer-tools">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) setFiles([...files, ...filesToAttachments(e.target.files)])
                  e.target.value = ''
                }}
              />
              {!readOnly ? (
                <>
                  <button type="button" className="bos-composer-tool" aria-label={t('composer.attach')} onClick={() => fileInputRef.current?.click()} disabled={disabled}>
                    <Paperclip size={15} aria-hidden="true" />
                  </button>
                  {mentions.length > 0 ? (
                    <button type="button" className="bos-composer-tool" aria-label={t('composer.mention')} onClick={() => { setText(`${text}${text && !text.endsWith(' ') ? ' ' : ''}@`); textareaRef.current?.focus() }} disabled={disabled}>
                      <AtSign size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  {commands.length > 0 ? (
                    <button type="button" className="bos-composer-tool" aria-label={t('composer.command')} onClick={() => { setText('/'); textareaRef.current?.focus() }} disabled={disabled}>
                      <Terminal size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  {onVoiceNote ? (
                    <button
                      type="button"
                      className="bos-composer-tool"
                      data-recording={recording || undefined}
                      aria-label={recording ? t('composer.stopVoice') : t('composer.voiceNote')}
                      onClick={onVoiceNote}
                      disabled={disabled}
                    >
                      {recording ? <MicOff size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
                    </button>
                  ) : null}
                </>
              ) : null}
              <span className="bos-composer-hint bos-muted">{t('composer.hint')}</span>
            </div>}

            {!readOnly ? (
              <div className="bos-composer-send-group">
                {speaking && onStopSpeaking ? (
                  <button
                    type="button"
                    className="bos-composer-stop"
                    onClick={onStopSpeaking}
                  >
                    <Square size={12} aria-hidden="true" />
                    <span>{t('composer.stopAnswer')}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="bos-composer-send"
                  disabled={!canSend}
                  onClick={submit}
                  aria-label={projectUpdate?.post ?? t('composer.send')}
                >
                  <SendHorizontal size={15} aria-hidden="true" />
                  <span>{projectUpdate?.post ?? t('composer.send')}</span>
                </button>
              </div>
            ) : null}
          </div>

          {dragging ? (
            <div className="bos-composer-drop" aria-hidden="true">
              <Paperclip size={18} />
              <span>{t('composer.dropHere')}</span>
            </div>
          ) : null}
        </div>
      )}
    </BosFrame>
  )
}
