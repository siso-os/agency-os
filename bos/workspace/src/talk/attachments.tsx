// uihub: chat-attachments
import { ChatProgress } from '@siso-blocks/bos'
import { Check, FileText, RotateCw, X } from 'lucide-react'
import type { UploadJob } from '../base/upload.ts'
import { words } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { usePhoto, useAttachments, type Add } from './use-attachments.ts'
import './photos.css'

const useT = words(
  { list:'Attachments', remove:'Remove', retry:'Try again', error:'Upload failed', waiting:'Waiting for network', missing:'Choose this file again', ready:'Uploaded', progress:'Uploading' },
  { list:'Tệp đính kèm', remove:'Bỏ', retry:'Thử lại', error:'Tải lên thất bại', waiting:'Đang chờ mạng', missing:'Chọn lại tệp này', ready:'Đã tải lên', progress:'Đang tải lên' },
)

function AttachmentTile({at,id,job,progress,add,retry,remove}: {
  at:string; id:string; job?:UploadJob; progress:number; add:Add; retry:()=>void; remove:()=>void
}) {
  const t = useT(), { saved, name, url, error, missing } = usePhoto(at, id, add, job)
  return <li data-upload={saved ? 'done' : missing ? 'missing' : job?.state ?? 'waiting'}>
    {url ? <img src={url} alt={name}/> : <span className="ws-attachment-name"><FileText/>{name}</span>}
    {saved ? <span className="ws-upload-done" aria-label={t.ready} role="img"><Check/></span>
      : missing ? <span role="alert">{t.missing}</span>
      : error ? <div role="alert"><span>{navigator.onLine ? t.error : t.waiting}</span>
          <button type="button" onClick={retry} aria-label={t.retry+' '+name}><RotateCw/>{t.retry}</button></div>
      : <ChatProgress label={t.progress+' '+name} max={1} value={progress}/>}
    <button type="button" className="ws-attachment-remove" aria-label={t.remove+' '+name} onClick={remove}><X/></button>
  </li>
}

export function Attachments({at,files,remove}:{at:string; files:string[]; remove:(id:string)=>void}) {
  const t = useT(), { queue, addFiles, retryOne, forget, progress, person } = useAttachments(at, t)
  return <><span hidden><Who person={person} size={36}/></span><ul className="ws-attachments" aria-label={t.list}>{files.map(id => {
    const job = queue.find(one => one.scope === id)
    return <AttachmentTile key={id} at={at} id={id} job={job} add={addFiles} progress={progress[id] ?? 0}
      retry={() => job && retryOne(job.id)} remove={() => { if (job) forget(job.id); remove(id) }}/>
  })}</ul></>
}
