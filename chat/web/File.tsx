// uihub: arc:drawer. Every file read goes through the room membership check before a signed URL is issued.
import { useState } from 'react';
import { Button, Drawer, Skeleton, useT } from '@siso-blocks/ui';
import { FileText } from 'lucide-react';
import { call } from './api';
import { messages } from './i18n';
import { isPictureName } from './paste';
import { usePicture } from './use-picture.ts';
type FileInfo = { url: string; name: string; size: number; type: string };
export function ChatFile({ id, name }: { id: string; name?: string }) {
  const t = useT(messages);
  const picture = isPictureName(name);
  const [open, setOpen] = useState(false), [file, setFile] = useState<FileInfo | null>(null), [error, setError] = useState<string | null>(null);
  const load = async (show = true) => {
    if (show) setOpen(true);
    setFile(null); setError(null);
    const r = await call<FileInfo>(`/attachments/${id}`);
    if (r.kind === 'ok') setFile(r.data); else setError(r.message);
  };
  // A picture is drawn in the message as a small thumbnail (the same signed read), and opens large on a tap.
  usePicture(id, picture, () => void load(false));
  const thumb = picture && file && /^image\/(png|jpeg|gif|webp)$/.test(file.type);
  return <>
    {thumb ? <button type="button" className="my-1 block max-w-full rounded-md border border-border bg-sunken p-1" onClick={() => setOpen(true)} aria-label={name || t('file')}>
      <img src={file.url} alt={file.name} loading="lazy" className="max-h-48 max-w-full rounded object-contain" />
    </button> : <button type="button" className="my-1 inline-flex max-w-full items-center gap-2 rounded-md border border-border bg-sunken px-3 py-2 text-left text-sm text-action-ink" onClick={() => void load()}>
      <FileText className="size-4 shrink-0" /><span className="break-all">{name || t('file')}</span>
    </button>}
    <Drawer open={open} onClose={() => setOpen(false)} title={file?.name ?? name ?? t('file')} closeLabel={t('close')}>
      {error ? <p role="alert">{error}<Button variant="outline" onClick={() => void load()}>{t('retry')}</Button></p> : !file ? <Skeleton className="h-64" /> : <div className="grid gap-4">
        {/^image\/(png|jpeg|gif|webp)$/.test(file.type) ? <img src={file.url} alt={file.name} className="h-auto max-h-[70svh] w-full object-contain" /> : <FileText className="size-12 text-muted-foreground" />}
        <span className="text-sm text-muted-foreground">{Math.ceil(file.size / 1024)} KB · {file.type}</span>
        <a className="break-all text-sm text-action-ink underline" href={`/api/b/chat/attachments/${id}?mo=1&tai=1`} download>{t('download')} · {file.name}</a>
      </div>}
    </Drawer>
  </>;
}
