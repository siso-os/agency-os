// One-tap capture sheet (390 px phone first): type, speak, photo, link, or file. Stored at once as private ("Chỉ mình tôi"), read in the background.
import { useRef } from 'react'
import { Camera, FileUp, Link2, Lock, Mic, Pencil, Square, X } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle } from '@siso-blocks/bos/ui'
import type { CaptureKind } from './kinds.ts'
import { words } from '../base/words.ts'
import { useCapture } from './use-capture.ts'
import './capture.css'

const useT = words(
  {
    only: 'Only me',
    type: 'Type',
    speak: 'Speak',
    photo: 'Photo',
    link: 'Link',
    file: 'File',
    placeholder: 'Write an idea, memo, or reminder…',
    linkPlaceholder: 'Paste a web link (https://…)',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved privately',
    savedBg: 'Saved. Reading in background…',
    waiting: 'Offline. Waiting to send…',
    revoked: 'You no longer have access to save here.',
    cleared: 'Note cleared',
    undo: 'Undo',
    badLink: 'Please enter a valid public http/https link.',
    noMic: 'Microphone unavailable. Choose an audio file instead.',
    recStop: 'Stop and save',
    recHint: 'Tap to record a voice note.',
    recAiOn: 'Optional AI speech reading is enabled for this shop.',
    recAiOff: 'Audio stays on this server until the owner enables AI reading in Settings.',
    pickAudio: 'Pick audio',
    pickPhoto: 'Take or pick photo',
    pickFile: 'Choose file',
    saveFail: 'Could not save right now. Try again.',
    close: 'Close',
    open: 'Open',
  },
  {
    only: 'Chỉ mình tôi',
    type: 'Gõ',
    speak: 'Nói',
    photo: 'Ảnh',
    link: 'Liên kết',
    file: 'Tệp',
    placeholder: 'Ghi nhanh ý tưởng, việc nhớ, ghi chú…',
    linkPlaceholder: 'Dán đường dẫn (https://…)',
    save: 'Lưu',
    saving: 'Đang lưu…',
    saved: 'Đã lưu riêng tư',
    savedBg: 'Đã lưu. Đang đọc nội dung ngầm…',
    waiting: 'Đang mất mạng. Sẽ gửi khi có mạng lại…',
    revoked: 'Bạn không còn quyền lưu ở đây.',
    cleared: 'Đã xoá nội dung ghi chú',
    undo: 'Hoàn tác',
    badLink: 'Vui lòng dán đường dẫn công khai hợp lệ (http/https).',
    noMic: 'Không mở được micro. Bạn có thể chọn tệp ghi âm.',
    recStop: 'Dừng và lưu',
    recHint: 'Bấm để bắt đầu ghi âm.',
    recAiOn: 'Cửa hàng đang bật tuỳ chọn đọc ghi âm bằng khoá AI.',
    recAiOff: 'Bản ghi giữ nguyên trên máy chủ (tuỳ chọn đọc bằng AI đang tắt trong Cài đặt).',
    pickAudio: 'Chọn tệp ghi âm',
    pickPhoto: 'Chụp hoặc chọn ảnh',
    pickFile: 'Chọn tệp',
    saveFail: 'Chưa lưu được lúc này. Hãy thử lại.',
    close: 'Đóng',
    open: 'Mở',
  },
)

type Props = { label: string; allowed: boolean; layered: boolean; close(): void }

export default function CaptureSheet({ label, allowed, layered, close }: Props) {
  const t = useT()
  const {
    house, note, mode, setMode, text, dirty, url, setUrl, busy, error, setError,
    recording, secs, textRef, composingRef, noteStatus, flushDraft, changeText,
    saveBlob, saveType, saveLink, toggleRecord, dismiss,
  } = useCapture({ allowed, layered, close, t })
  const photoRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLInputElement>(null)

  const tabs: { key: CaptureKind; label: string; Icon: typeof Pencil; onTap?: () => void }[] = [
    { key: 'type', label: t.type, Icon: Pencil },
    { key: 'speak', label: t.speak, Icon: Mic },
    { key: 'photo', label: t.photo, Icon: Camera, onTap: () => photoRef.current?.click() },
    { key: 'link', label: t.link, Icon: Link2 },
    { key: 'file', label: t.file, Icon: FileUp, onTap: () => fileRef.current?.click() },
  ]

  const fmtSecs = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !busy) dismiss() }}>
      <DialogContent className="ws-cap-dialog" showCloseButton={false} initialFocus={textRef}>
        <header className="ws-cap-head">
          <DialogTitle>{label}</DialogTitle>
          <span className="ws-cap-lock"><Lock size={14} aria-hidden="true" />{t.only}</span>
          <button type="button" className="ws-cap-close" aria-label={t.close} onClick={dismiss}><X size={18} aria-hidden="true" /></button>
        </header>

        <nav className="ws-cap-tabs" aria-label={label}>
          {tabs.map(({ key, label: tabLabel, Icon, onTap }) => (
            <button key={key} type="button" aria-pressed={mode === key} disabled={busy || recording} onClick={() => { setError(''); setMode(key); onTap?.() }}>
              <Icon size={20} aria-hidden="true" />
              <span>{tabLabel}</span>
            </button>
          ))}
        </nav>

        <input ref={photoRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void saveBlob('photo', f, f.name || 'anh.jpg') }} />
        <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.txt,.md,.markdown,.html,.htm,.csv,.json,.eml" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void saveBlob('file', f, f.name) }} />
        <input ref={audioRef} type="file" accept="audio/*" capture className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void saveBlob('speak', f, f.name || 'ghi-am.webm') }} />

        {mode === 'type' ? (
          <textarea
            ref={textRef}
            autoFocus
            rows={5}
            value={text}
            placeholder={t.placeholder}
            aria-label={t.type}
            disabled={!allowed || busy}
            onCompositionStart={() => { composingRef.current = true }}
            onCompositionEnd={(e) => { composingRef.current = false; changeText(e.currentTarget.value) }}
            onChange={(e) => { if ((e.nativeEvent as InputEvent).isComposing) composingRef.current = true; changeText(e.target.value) }}
            onBlur={() => { if (!composingRef.current && dirty) flushDraft() }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !composingRef.current) { e.preventDefault(); saveType() } }}
          />
        ) : mode === 'link' ? (
          <input
            type="url"
            inputMode="url"
            autoFocus
            value={url}
            placeholder={t.linkPlaceholder}
            aria-label={t.link}
            disabled={!allowed || busy}
            onChange={(e) => { setUrl(e.target.value); setError('') }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveLink() } }}
          />
        ) : mode === 'speak' ? (
          <div className="ws-cap-zone">
            <Button type="button" variant={recording ? 'destructive' : 'default'} disabled={busy} onClick={() => void toggleRecord()}>
              {recording ? <Square size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
              {recording ? `${t.recStop} (${fmtSecs})` : t.speak}
            </Button>
            <button type="button" className="ws-quiet" disabled={busy || recording} onClick={() => audioRef.current?.click()}>{t.pickAudio}</button>
            <small>{house.knowledgeAiSpeech ? t.recAiOn : t.recAiOff}</small>
          </div>
        ) : mode === 'photo' ? (
          <div className="ws-cap-zone">
            <Button type="button" disabled={busy} onClick={() => photoRef.current?.click()}><Camera size={18} aria-hidden="true" />{t.pickPhoto}</Button>
          </div>
        ) : (
          <div className="ws-cap-zone">
            <Button type="button" disabled={busy} onClick={() => fileRef.current?.click()}><FileUp size={18} aria-hidden="true" />{t.pickFile}</Button>
          </div>
        )}

        {error ? <p className="ws-cap-error" role="alert">{error}</p> : null}
        {mode === 'type' && noteStatus ? <p className="ws-cap-status" role="status">{noteStatus}</p> : null}

        {mode === 'type' || mode === 'link' ? (
          <footer className="ws-cap-foot">
            <Button type="button" disabled={!allowed || busy || (mode === 'type' ? (!text.trim() && !note.started) : !url.trim())} onClick={mode === 'type' ? saveType : saveLink}>
              {busy ? t.saving : t.save}
            </Button>
          </footer>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
