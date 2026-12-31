// origin: siso build. The files module: folders, and files as big as you want to see them. Drop files anywhere on the page.
import { Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Download, FileCheck2, FileText, Film, FolderPlus, Images, LayoutGrid, Music, RotateCw, Sheet, Star, Trash2, Upload, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { Moment, Waiting } from '../base/art.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { newId, type Folder, type Kept } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { useUploadQueue, wayUp } from '../base/upload.ts'
import { TONE, TONES } from '../base/glyph.tsx'
import { EditName, Faces, Head } from '../base/parts.tsx'
import { Marked } from '../base/marked.tsx'
import { Pop } from '../base/pop.tsx'
import { DoFiles } from '../base/do.tsx'
import { count, go, to, when, words } from '../base/words.ts'
import { late } from '../base/late.ts'
import { mayManageConsent } from './consent.ts'
import { sizeWords, useKept } from './use-kept.ts'
import './files.css'

const useT = words(
  { files: 'Files', gone: 'This file is not here', lately: 'Put in last', line: 'file|files', add: 'Add files', folder: 'New folder', name: 'Name', drop: 'Drop them here', none: 'Nothing in here yet', noneLine: 'Drop files anywhere on this page.', back: 'All files', big: 'That file is over {n} MB, the most for its kind. Put it somewhere else and link to it.', off: 'This workspace has nowhere to keep files yet.', bin: 'Delete', get: 'Download', star: 'Star', shut: 'Close', noView: 'This kind of file opens on your own machine.', pics: 'Product pictures', picLine: 'picture|pictures', tracker: 'Missing pictures & shelves', consents: 'Consents & releases', consentLine: 'release|releases', uploading: 'Uploading', waiting: 'Waiting a moment…', stored: 'Saved', retryOne: 'Try again', retryAll: 'Try all again', dismiss: 'Dismiss' },
  { files: 'Tệp', gone: 'Không có tệp này', lately: 'Mới thêm', line: 'tệp', add: 'Thêm tệp', folder: 'Thư mục mới', name: 'Tên', drop: 'Thả vào đây', none: 'Chưa có gì', noneLine: 'Thả tệp vào bất cứ đâu trên trang này.', back: 'Tất cả tệp', big: 'Tệp lớn hơn {n} MB, mức tối đa cho loại này. Hãy để nơi khác và dán liên kết.', off: 'Chưa có nơi lưu tệp.', bin: 'Xoá', get: 'Tải xuống', star: 'Đánh dấu sao', shut: 'Đóng', noView: 'Loại tệp này mở trên máy của bạn.', pics: 'Ảnh sản phẩm', picLine: 'ảnh', tracker: 'Ảnh còn thiếu & kệ media', consents: 'Đồng ý & bản quyền', consentLine: 'bản ghi', uploading: 'Đang tải lên', waiting: 'Đợi một chút…', stored: 'Đã lưu', retryOne: 'Thử lại', retryAll: 'Thử lại tất cả', dismiss: 'Bỏ qua' },
)
const kindOf = (file: Kept) => (file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'sound' : file.type.includes('pdf') ? 'pdf' : /sheet|csv|excel/.test(file.type) || /\.(csv|xlsx?)$/.test(file.name) ? 'sheet' : 'doc')
const ICON = { image: FileText, video: Film, sound: Music, pdf: FileText, sheet: Sheet, doc: FileText }
const MARK = { image: 'fileImage', video: 'fileVideo', sound: 'fileAudio', pdf: 'filePdf', sheet: 'fileSheet', doc: 'filePdf' } as const
const COLOUR = { image: 'info', video: 'action', sound: 'warn', pdf: 'crit', sheet: 'ok', doc: 'info' } as const

/** The pictures of what is for sale, a shelf for each. Fetched when somebody opens it. */
const Pics = late(() => import('../goods-pics/pics.tsx'))
const ConsentView = late(() => import('./consent-view.tsx'))
const TrackerView = late(() => import('./tracker-view.tsx'))
export default function Files({ path: [id, of] }: { path: string[] }) {
  if (id === 'products') return <Suspense fallback={null}><Pics key={of} id={of} /></Suspense>
  if (id === 'consent') return <Suspense fallback={null}><ConsentView key={of} id={of} /></Suspense>
  if (id === 'tracker') return <Suspense fallback={null}><TrackerView /></Suspense>
  return <All id={id} />
}
function All({ id }: { id?: string }) {
  const box = useBox(), me = useMe(), t = useT(), { toast } = useToast(), folders = useAll('folder'), files = useAll('file').filter((one) => !one.bin && !one.of).sort((a, z) => z.at - a.at), consents = useAll('consent'), [over, setOver] = useState(false), [stored, setStored] = useState(0)
  const savedBatch = useRef(0), wasBusy = useRef(false)
  const uploads = useUploadQueue<string | null>({
    concurrency: 3,
    smallestFirst: true,
    resetDoneOnAdd: true,
    autoRetryOnline: true,
    validate: (one) => { const way = wayUp(one, box.one('house', 'house')?.uploadCaps); return 'most' in way ? fill(t.big, { n: Math.max(1, Math.floor(way.most / 1024 / 1024)) }) : null },
    send: async (item) => {
      if (!box.source.keepFile) throw new Error(t.off)
      const fresh = newId()
      const way = wayUp(item.file, box.one('house', 'house')?.uploadCaps)
      await box.source.keepFile(fresh, item.blob, 'as' in way ? way.as : undefined)
      box.put('file', { id: fresh, name: item.file.name, folder: item.meta ?? null, type: item.file.type, size: item.file.size, by: box.me, at: Date.now() })
    },
    onDone: () => { savedBatch.current += 1 },
    onError: (job) => { toast({ type: 'error', title: job.name, description: job.error || t.off }) },
  })
  useEffect(() => {
    if (wasBusy.current && !uploads.busy && savedBatch.current > 0) {
      savedBatch.current = 0
      setStored((n) => n + 1)
    }
    wasBusy.current = uploads.busy
  }, [uploads.busy])
  const file = files.find((one) => one.id === id), folder = folders.find((one) => one.id === (file ? file.folder : id)), sold = useAll('table').some((one) => one.sell?.picture), pics = files.filter((one) => one.shows?.length && !one.version?.old), here = files.filter((one) => one.folder === (folder?.id ?? null) && (folder || !one.shows?.length)), lately = folder || here.length ? [] : files.slice(0, 8), mayConsent = mayManageConsent(box, me)
  if (id && !file && !folder) return <NotHere title={t.gone} back={['files']} backLabel={t.back} />
  const keep = async (list: FileList | null | undefined) => {
    if (!list?.length) return
    if (!box.source.keepFile) return toast({ type: 'error', title: t.off })
    const targetFolder = folder?.id ?? null
    await uploads.addFiles(list, { scope: targetFolder ?? 'root', meta: targetFolder })
  }
  const done = uploads.queue.filter((one) => one.state === 'done' || one.state === 'failed').length, total = uploads.queue.length
  const failed = uploads.queue.filter((one) => one.state === 'failed'), retryable = failed.filter((one) => one.retryable !== false)
  const throttled = uploads.queue.some((one) => one.throttled)
  return (
    <div className="ws-sheet ws-files" data-over={over || undefined} onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) } }} onDragLeave={(event) => { if (event.target === event.currentTarget) setOver(false) }} onDrop={(event) => { event.preventDefault(); setOver(false); void keep(event.dataTransfer.files) }}>
      <Head title={folder?.name ?? t.files} line={folder ? <a href={to('files')}>{t.back}</a> : count(files.length, t.line)}>
        {folder ? null : <button type="button" className="ws-quiet" onClick={() => go('files', box.put('folder', { id: newId(), name: t.folder, parent: null, tone: TONES[(folders.length % 5) + 1]! }).id)}><FolderPlus aria-hidden="true" />{t.folder}</button>}
        <DoFiles icon={<Upload aria-hidden="true" />} label={t.add} multiple onFiles={(files) => { void keep(files) }} /></Head>
      {folder ? <FolderHead folder={folder} /> : folders.length ? <div className="ws-folders">{folders.map((one) => <a key={one.id} href={to('files', one.id)} style={TONE[one.tone]} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { const moved = event.dataTransfer.getData('ws/file'); if (moved) { event.preventDefault(); event.stopPropagation(); box.patch('file', moved, { folder: one.id }) } }}><i aria-hidden="true"><b /><b /><b /></i><strong>{one.name}</strong><small>{count(files.filter((other) => other.folder === one.id).length, t.line)}</small></a>)}</div> : null}
      {sold && !folder ? <a className="ws-files-pics" href={to('files', 'products')}><Images aria-hidden="true" /><b>{t.pics}</b><small>{pics.length ? count(pics.length, t.picLine) : null}</small><ChevronRight aria-hidden="true" /></a> : null}
      {!folder ? <a className="ws-files-pics" href={to('files', 'tracker')}><LayoutGrid aria-hidden="true" /><b>{t.tracker}</b><ChevronRight aria-hidden="true" /></a> : null}
      {mayConsent && !folder ? <a className="ws-files-pics" href={to('files', 'consent')}><FileCheck2 aria-hidden="true" /><b>{t.consents}</b><small>{consents.length ? count(consents.length, t.consentLine) : null}</small><ChevronRight aria-hidden="true" /></a> : null}
      {here.length ? <div className="ws-file-grid">{here.map((one) => <Tile key={one.id} file={one} />)}</div> : lately.length ? <section className="ws-block"><h2>{t.lately}</h2><div className="ws-file-grid">{lately.map((one) => <Tile key={one.id} file={one} />)}</div></section> : <Nothing scene="stock-room" title={t.none} line={t.noneLine} under />}
      {file ? <Look file={file} onClose={() => go('files', folder?.id)} /> : null}
      {over ? <p className="ws-drop"><Upload aria-hidden="true" />{t.drop}</p> : null}
      {uploads.busy || stored || failed.length ? createPortal(
        <div className="ws-files-tray">
          {failed.length ? (
            <div className="ws-files-failed" role="alert">
              <ul>
                {failed.map((job) => (
                  <li key={job.id}>
                    <div><b>{job.name}</b>{job.error ? <small>{job.error}</small> : null}</div>
                    {job.retryable !== false ? <button type="button" onClick={() => uploads.retryOne(job.id)}><RotateCw size={14} aria-hidden="true" />{t.retryOne}</button> : null}
                    <button type="button" className="ws-files-drop" aria-label={t.dismiss} onClick={() => uploads.remove(job.id)}><X size={14} aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
              {retryable.length > 1 ? <button type="button" className="ws-files-all" onClick={uploads.retryFailed}><RotateCw size={14} aria-hidden="true" />{t.retryAll}</button> : null}
            </div>
          ) : null}
          {uploads.busy || stored ? (
            <div className="ws-files-state" role="status">
              {uploads.busy ? <><Waiting name="uploading" size={28} progress={done / Math.max(1, total)} /><span>{throttled ? t.waiting : `${t.uploading} ${done}/${total}`}</span></> : <><Moment name="file-stored" size={28} playKey={stored} onRest={() => setStored(0)} /><span>{t.stored}</span></>}
            </div>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
function FolderHead({ folder }: { folder: Folder }) {
  const box = useBox(), t = useT()
  return <p className="ws-folder-head"><EditName value={folder.name} label={t.name} placeholder={t.name} onChange={(name) => box.patch('folder', folder.id, { name })} /><span className="ws-tones">{TONES.map((tone) => <button key={tone} type="button" aria-label={tone} aria-pressed={folder.tone === tone} style={TONE[tone]} onClick={() => box.patch('folder', folder.id, { tone })} />)}</span></p>
}
function Tile({ file }: { file: Kept }) {
  const kind = kindOf(file), url = useKept(file, kind === 'image'), Icon = ICON[kind]
  return <a href={to('files', file.id)} draggable onDragStart={(event) => event.dataTransfer.setData('ws/file', file.id)} style={TONE[COLOUR[kind]]}><span>{kind === 'image' && url ? <img src={url} alt="" loading="lazy" draggable={false} /> : <span className="ws-files-mark"><Marked id={MARK[kind]} icon={<Icon aria-hidden="true" />} size={56} /></span>}<em>{file.name.split('.').at(-1)}</em></span><b>{file.name}</b><small><Faces ids={[file.by]} size={16} />{sizeWords(file.size)} · {when(file.at)}</small></a>
}
function Look({ file, onClose }: { file: Kept; onClose: () => void }) {
  const box = useBox(), t = useT(), url = useKept(file), kind = kindOf(file)
  return (
    <div className="ws-look" role="dialog" aria-modal="true" aria-label={file.name} onKeyDown={(event) => { if (event.key === 'Escape') onClose() }} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <header><EditName value={file.name} label={t.name} placeholder={t.name} onChange={(name) => box.patch('file', file.id, { name })} /><small>{sizeWords(file.size)}</small><button type="button" aria-label={t.star} aria-pressed={!!file.star} onClick={() => box.patch('file', file.id, { star: !file.star })}><Star aria-hidden="true" /></button>{url ? <a href={url} download={file.name} aria-label={t.get}><Download aria-hidden="true" /></a> : null}<Pop label={t.bin} align="end" trigger={<button type="button" aria-label={t.bin}><Trash2 aria-hidden="true" /></button>}><button type="button" className="ws-quiet" data-danger="" onClick={() => { box.patch('file', file.id, { bin: Date.now() }); onClose() }}><Trash2 aria-hidden="true" />{t.bin}</button></Pop><button type="button" autoFocus aria-label={t.shut} onClick={onClose}><X aria-hidden="true" /></button></header>
      {url && kind === 'image' ? <img src={url} alt={file.name} /> : url && kind === 'video' ? <video src={url} controls /> : url && kind === 'sound' ? <audio src={url} controls /> : url && kind === 'pdf' ? <iframe src={url} title={file.name} /> : <p>{t.noView}</p>}
    </div>
  )
}
