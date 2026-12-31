// uihub: siso:bos-files
// Folders and files as a grid of real previews or a list, with a folder tree, breadcrumbs, drag-and-drop upload showing
// progress per file, an in-place large previewer (no leaving the page), who can see it, and version history.
import { useMemo, useRef, useState, type DragEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  File as FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderOpen,
  History,
  LayoutGrid,
  List,
  Lock,
  Play,
  RotateCcw,
  Search,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Button, StatusBadge } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { ActorMark, formatBytes, formatDayShort, joinCls, type TogetherActor } from './shared.tsx'
import './together.css'

export type FileKind = 'folder' | 'doc' | 'sheet' | 'image' | 'pdf' | 'video' | 'other'
export type FileAccessLevel = 'everyone' | 'team' | 'restricted'

export interface FileVersion {
  id: string
  label: string
  at: string
  by: TogetherActor
  size: number
  current?: boolean
}

export interface FileEntry {
  id: string
  name: string
  kind: FileKind
  parentId: string | null
  size?: number
  updatedAt: string
  updatedBy: TogetherActor
  /** Optional real thumbnail/image URL. */
  previewUrl?: string
  access?: { level: FileAccessLevel; people: TogetherActor[] }
  versions?: FileVersion[]
  note?: string
}

export interface UploadProgress {
  id: string
  name: string
  size: number
  /** 0 to 100. */
  progress: number
  state: 'uploading' | 'done' | 'failed'
  error?: string
}

export interface FilesManagerProps extends BosCommon {
  items: FileEntry[]
  uploads?: UploadProgress[]
  currentFolderId?: string | null
  onFolderChange?: (folderId: string | null) => void
  onUpload?: (files: File[]) => void
  onRetryUpload?: (uploadId: string) => void
  onRestoreVersion?: (fileId: string, versionId: string) => void
  onDownload?: (file: FileEntry) => void
  /** Accepted MIME types / extensions for mixed image, video, and doc uploads. (#230) */
  accept?: string
  /** Optional disk headroom warning shown before uploads exhaust storage. (#209) */
  diskWarning?: string
  /** When true, show an honest "off until turned on" empty line with an optional toggle. (#223) */
  archivingOff?: boolean
  onToggleArchiving?: (on: boolean) => void
  initialView?: 'grid' | 'list'
  /** Open a file in the large previewer by default. */
  initialPreviewId?: string | null
  title?: string
}

function FileGlyph({ kind, size = 18 }: { kind: FileKind; size?: number }) {
  if (kind === 'folder') return <Folder size={size} strokeWidth={1.75} />
  if (kind === 'sheet') return <FileSpreadsheet size={size} strokeWidth={1.75} />
  if (kind === 'image') return <FileImage size={size} strokeWidth={1.75} />
  if (kind === 'video') return <FileVideo size={size} strokeWidth={1.75} />
  if (kind === 'doc' || kind === 'pdf') return <FileText size={size} strokeWidth={1.75} />
  return <FileIcon size={size} strokeWidth={1.75} />
}

/** Real <img> when previewUrl is provided, otherwise a tactile drawn preview matching the file's real shape. */
function FilePreviewThumb({ file, large = false }: { file: FileEntry; large?: boolean }) {
  if (file.previewUrl) {
    return <img src={file.previewUrl} alt={file.name} className={large ? 'bos-files-img-large' : 'bos-files-img'} />
  }
  if (file.kind === 'folder') {
    return (
      <div className="bos-files-art" data-kind="folder" aria-hidden="true">
        <FolderOpen size={large ? 56 : 36} strokeWidth={1.5} />
      </div>
    )
  }
  if (file.kind === 'sheet') {
    return (
      <div className="bos-files-art" data-kind="sheet" aria-hidden="true">
        <div className="bos-files-mini-sheet">
          {Array.from({ length: 12 }, (_, i) => <span key={i} />)}
        </div>
      </div>
    )
  }
  if (file.kind === 'pdf' || file.kind === 'doc') {
    return (
      <div className="bos-files-art" data-kind={file.kind} aria-hidden="true">
        <div className="bos-files-mini-doc">
          <i data-head="" />
          <i />
          <i data-short="" />
          <i />
          <i data-mid="" />
        </div>
      </div>
    )
  }
  if (file.kind === 'video') {
    return (
      <div className="bos-files-art" data-kind="video" aria-hidden="true">
        <span className="bos-files-play"><Play size={large ? 28 : 18} /></span>
      </div>
    )
  }
  if (file.kind === 'image') {
    return (
      <div className="bos-files-art" data-kind="image" aria-hidden="true">
        <svg viewBox="0 0 120 76" className="bos-files-mini-img">
          <circle cx="34" cy="24" r="9" />
          <path d="M12 64 L44 34 L68 54 L88 38 L108 64 Z" />
        </svg>
      </div>
    )
  }
  return (
    <div className="bos-files-art" data-kind="other" aria-hidden="true">
      <FileIcon size={large ? 48 : 30} strokeWidth={1.5} />
    </div>
  )
}

export function FilesManager({
  items,
  uploads = [],
  currentFolderId,
  onFolderChange,
  onUpload,
  onRetryUpload,
  onRestoreVersion,
  onDownload,
  accept = 'image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt',
  diskWarning,
  archivingOff,
  onToggleArchiving,
  initialView = 'grid',
  initialPreviewId = null,
  title,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: FilesManagerProps) {
  const t = useBosT()
  const [localFolder, setLocalFolder] = useState<string | null>(null)
  const [view, setView] = useState<'grid' | 'list'>(initialView)
  const [query, setQuery] = useState('')
  const [previewId, setPreviewId] = useState<string | null>(initialPreviewId)
  const [zoom, setZoom] = useState(1)
  const [dragging, setDragging] = useState(false)
  const [busyUpload, setBusyUpload] = useState(false)
  const [localUploads, setLocalUploads] = useState<UploadProgress[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const folderId = currentFolderId !== undefined ? currentFolderId : localFolder
  const setFolder = (id: string | null) => {
    if (currentFolderId === undefined) setLocalFolder(id)
    onFolderChange?.(id)
  }

  const folders = useMemo(() => items.filter((f) => f.kind === 'folder'), [items])

  const breadcrumbs = useMemo(() => {
    const chain: FileEntry[] = []
    let cur = folderId
    const map = new Map(items.map((it) => [it.id, it]))
    let guard = 0
    while (cur && guard++ < 12) {
      const f = map.get(cur)
      if (!f) break
      chain.unshift(f)
      cur = f.parentId
    }
    return chain
  }, [items, folderId])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = items.filter((it) => {
      if (q) return it.name.toLowerCase().includes(q)
      return it.parentId === folderId
    })
    return list.sort((a, b) => {
      if (a.kind === 'folder' && b.kind !== 'folder') return -1
      if (a.kind !== 'folder' && b.kind === 'folder') return 1
      return a.name.localeCompare(b.name)
    })
  }, [items, folderId, query])

  const win = useWindow(visible, 48)
  const previewable = useMemo(() => visible.filter((f) => f.kind !== 'folder'), [visible])
  const previewFile = useMemo(() => items.find((f) => f.id === previewId) ?? null, [items, previewId])
  const previewIdx = previewFile ? previewable.findIndex((f) => f.id === previewFile.id) : -1

  const allUploads = useMemo(() => [...uploads, ...localUploads], [uploads, localUploads])

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files)
    if (!arr.length || readOnly) return
    setBusyUpload(true)
    try {
      await onUpload?.(arr)
      if (!onUpload) {
        setLocalUploads((prev) => [
          ...arr.map((f, i) => ({
            id: `up-${Date.now()}-${i}`,
            name: f.name,
            size: f.size,
            progress: 64,
            state: 'uploading' as const,
          })),
          ...prev,
        ])
      }
    } finally {
      // Always release busy flag even if an upload throws so Retry works immediately. (#202)
      setBusyUpload(false)
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files)
  }

  const openEntry = (entry: FileEntry) => {
    if (entry.kind === 'folder') {
      setFolder(entry.id)
      setQuery('')
    } else {
      setPreviewId(entry.id)
      setZoom(1)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('files.label')} height={560}>
      {() => (
        <div
          className={joinCls('bos bos-files', className)}
          data-dragging={dragging || undefined}
          onDragOver={(e) => { e.preventDefault(); if (!readOnly) setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          aria-label={title ?? t('files.label')}
        >
          <aside className="bos-files-tree" aria-label={t('files.folders')}>
            <div className="bos-files-tree-head">
              <h1>{title ?? t('files.label')}</h1>
            </div>
            <ul>
              <li>
                <button
                  type="button"
                  data-selected={folderId === null || undefined}
                  onClick={() => setFolder(null)}
                >
                  <Folder size={15} aria-hidden="true" />
                  <span>{t('files.root')}</span>
                </button>
              </li>
              {folders.map((folder) => (
                <li key={folder.id}>
                  <button
                    type="button"
                    data-selected={folderId === folder.id || undefined}
                    onClick={() => setFolder(folder.id)}
                  >
                    {folderId === folder.id ? <FolderOpen size={15} aria-hidden="true" /> : <Folder size={15} aria-hidden="true" />}
                    <span className="bos-trunc">{folder.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <section className="bos-files-main">
            <header className="bos-files-bar">
              <nav className="bos-files-crumbs" aria-label={t('files.path')}>
                <button type="button" onClick={() => setFolder(null)}>{t('files.root')}</button>
                {breadcrumbs.map((crumb) => (
                  <span key={crumb.id} className="bos-files-crumb">
                    <ChevronRight size={13} aria-hidden="true" />
                    <button type="button" onClick={() => setFolder(crumb.id)}>{crumb.name}</button>
                  </span>
                ))}
              </nav>

              <div className="bos-files-tools">
                <label className="bos-files-search">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('files.search')}
                    aria-label={t('files.search')}
                  />
                </label>

                <div className="bos-cal-views" role="group" aria-label={t('files.view')}>
                  <button type="button" aria-selected={view === 'grid'} aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label={t('files.grid')}>
                    <LayoutGrid size={14} aria-hidden="true" />
                  </button>
                  <button type="button" aria-selected={view === 'list'} aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label={t('files.list')}>
                    <List size={14} aria-hidden="true" />
                  </button>
                </div>

                {!readOnly ? (
                  <>
                    <input ref={fileInputRef} type="file" accept={accept} multiple hidden onChange={(e) => { if (e.target.files) void handleFiles(e.target.files); e.target.value = '' }} />
                    <Button size="sm" disabled={busyUpload} onClick={() => fileInputRef.current?.click()}>
                      <Upload size={14} aria-hidden="true" />
                      {t('files.upload')}
                    </Button>
                  </>
                ) : null}
              </div>
            </header>

            {diskWarning ? (
              <div className="bos-notif-failed" role="alert" data-kind="disk">
                <span>{diskWarning}</span>
              </div>
            ) : null}

            {allUploads.length > 0 ? (
              <div className="bos-files-uploads" role="status" aria-live="polite">
                {allUploads.map((up) => (
                  <div key={up.id} className="bos-files-upload-row" data-state={up.state}>
                    <FileGlyph kind="other" size={14} />
                    <span className="bos-files-up-name bos-trunc">{up.name}</span>
                    <span className="bos-files-up-bar" aria-hidden="true">
                      <span style={{ inlineSize: `${Math.min(100, Math.max(0, up.progress))}%` }} />
                    </span>
                    <span className="bos-num bos-files-up-pct">
                      {up.state === 'failed' ? t('files.uploadFailed') : up.state === 'done' ? t('files.uploadDone') : `${Math.round(up.progress)}%`}
                    </span>
                    {up.state === 'failed' && onRetryUpload ? (
                      <button type="button" className="bos-files-up-retry" onClick={() => onRetryUpload(up.id)}>
                        <RotateCcw size={12} aria-hidden="true" />{t('core.retry')}
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="bos-files-content">
              {!visible.length ? (
                <div className="bos-files-empty">
                  <Folder size={28} aria-hidden="true" />
                  <p>{archivingOff ? t('files.archivingOff') : t('files.empty')}</p>
                  {archivingOff && onToggleArchiving && !readOnly ? (
                    <Button size="sm" variant="outline" onClick={() => onToggleArchiving(true)}>
                      {t('files.turnOnArchiving')}
                    </Button>
                  ) : null}
                </div>
              ) : view === 'grid' ? (
                <>
                  <div className="bos-files-grid">
                    {win.shown.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        className="bos-files-card"
                        data-selected={previewId === file.id || undefined}
                        onClick={() => openEntry(file)}
                      >
                        <div className="bos-files-thumb">
                          <FilePreviewThumb file={file} />
                        </div>
                        <div className="bos-files-card-meta">
                          <b className="bos-trunc" dir="auto">{file.name}</b>
                          <small className="bos-muted">
                            {file.kind === 'folder' ? t('files.folder') : file.size != null ? formatBytes(file.size) : '—'}
                            {' · '}
                            {formatDayShort(file.updatedAt)}
                          </small>
                        </div>
                      </button>
                    ))}
                  </div>
                  {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
                </>
              ) : (
                <>
                  <div className="bos-files-list">
                    {win.shown.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        className="bos-files-list-row"
                        data-selected={previewId === file.id || undefined}
                        onClick={() => openEntry(file)}
                      >
                        <span className="bos-files-list-icon" data-kind={file.kind} aria-hidden="true">
                          <FileGlyph kind={file.kind} size={16} />
                        </span>
                        <span className="bos-files-list-name bos-trunc" dir="auto">{file.name}</span>
                        <span className="bos-files-list-who">
                          <ActorMark actor={file.updatedBy} size={20} />
                          <span className="bos-trunc">{file.updatedBy.name}</span>
                        </span>
                        <span className="bos-files-list-access bos-muted">
                          {file.access ? t(`files.access.${file.access.level}`) : '—'}
                        </span>
                        <span className="bos-files-list-size bos-num bos-muted">
                          {file.kind === 'folder' ? '—' : file.size != null ? formatBytes(file.size) : '—'}
                        </span>
                        <span className="bos-files-list-date bos-num bos-muted">{formatDayShort(file.updatedAt)}</span>
                      </button>
                    ))}
                  </div>
                  {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
                </>
              )}
            </div>
          </section>

          {previewFile ? (
            <aside className="bos-files-preview" aria-label={previewFile.name}>
              <header className="bos-files-prev-head">
                <b className="bos-trunc" dir="auto">{previewFile.name}</b>
                <div className="bos-files-prev-btns">
                  <button type="button" aria-label={t('files.zoomOut')} onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}>
                    <ZoomOut size={15} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={t('files.zoomIn')} onClick={() => setZoom((z) => Math.min(2, z + 0.25))}>
                    <ZoomIn size={15} aria-hidden="true" />
                  </button>
                  {previewIdx > 0 ? (
                    <button type="button" aria-label={t('files.prev')} onClick={() => { setPreviewId(previewable[previewIdx - 1]!.id); setZoom(1) }}>
                      <ChevronLeft size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  {previewIdx >= 0 && previewIdx < previewable.length - 1 ? (
                    <button type="button" aria-label={t('files.next')} onClick={() => { setPreviewId(previewable[previewIdx + 1]!.id); setZoom(1) }}>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  {onDownload ? (
                    <button type="button" aria-label={t('files.download')} onClick={() => onDownload(previewFile)}>
                      <Download size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  <button type="button" aria-label={t('files.close')} onClick={() => setPreviewId(null)}>
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              </header>

              <div className="bos-files-prev-stage">
                <div style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }}>
                  <FilePreviewThumb file={previewFile} large />
                </div>
              </div>

              <div className="bos-files-prev-info">
                <dl className="bos-files-dl">
                  <div><dt>{t('files.size')}</dt><dd className="bos-num">{previewFile.size != null ? formatBytes(previewFile.size) : '—'}</dd></div>
                  <div><dt>{t('files.updated')}</dt><dd>{formatDayShort(previewFile.updatedAt)}</dd></div>
                </dl>

                {previewFile.access ? (
                  <div className="bos-files-section">
                    <h3>
                      {previewFile.access.level === 'restricted' ? <Lock size={13} aria-hidden="true" /> : <Users size={13} aria-hidden="true" />}
                      {t('files.whoCanSee')}
                    </h3>
                    <div className="bos-files-access-row">
                      <StatusBadge tone={previewFile.access.level === 'restricted' ? 'warn' : 'info'}>
                        {t(`files.access.${previewFile.access.level}`)}
                      </StatusBadge>
                      <div className="bos-files-faces">
                        {previewFile.access.people.slice(0, 4).map((p) => (
                          <ActorMark key={p.id} actor={p} size={22} />
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {previewFile.versions?.length ? (
                  <div className="bos-files-section">
                    <h3><History size={13} aria-hidden="true" />{t('files.versions')}</h3>
                    <ul className="bos-files-versions">
                      {previewFile.versions.map((ver) => (
                        <li key={ver.id}>
                          <div>
                            <b>{ver.label}</b>
                            {ver.current ? <StatusBadge tone="ok">{t('files.current')}</StatusBadge> : null}
                            <small className="bos-muted">{ver.by.name} · {formatDayShort(ver.at)} · {formatBytes(ver.size)}</small>
                          </div>
                          {!ver.current && !readOnly && onRestoreVersion ? (
                            <Button size="sm" variant="ghost" onClick={() => onRestoreVersion(previewFile.id, ver.id)}>
                              {t('files.restore')}
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </aside>
          ) : null}

          {dragging ? (
            <div className="bos-files-drop" aria-hidden="true">
              <Upload size={24} />
              <span>{t('files.dropHere')}</span>
            </div>
          ) : null}
        </div>
      )}
    </BosFrame>
  )
}
