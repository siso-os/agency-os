// origin: siso build. The files on one shelf of a client's drive.
import { ListEnd } from '../base/work-ends.tsx'
import { FileImage, FileText, FileVideo, Music } from 'lucide-react'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { formatNumber, StatusBadge } from '@siso-blocks/bos/ui'
import { useBox, usePeople } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { when } from '../base/words.ts'
import { usePicture } from '../files/use-kept.ts'
import type { DriveFile } from './kinds.ts'
import { calledOf, folderOf, sizeSays, type Shelf, unopened } from './look.ts'
import { TONE_OF, useT } from './words.ts'

const Drawn = ({ type }: { type: string }) => type.startsWith('image/') ? <FileImage /> : type.startsWith('video/') ? <FileVideo /> : type.startsWith('audio/') ? <Music /> : <FileText />
/** A photo stands there as itself, everything else (and a photo that cannot be fetched) as a drawing of what it is. */
function Named({ one, top, under }: { one: DriveFile; top: string; under: string }) {
  const picture = usePicture(one.type.startsWith('image/') ? `kept:${one.id}` : undefined)
  return <span className="cd-named" translate="no"><Two {...(picture ? { picture } : { mark: <Drawn type={one.type} /> })} top={top} under={under} /></span>
}
export function Files({ shelf, rows, any, onOpen, onAll }: { onAll: () => void; shelf: Shelf; rows: DriveFile[]; /** There are files, only none here. */ any: boolean; onOpen: (id: string) => void }) {
  const t = useT(), box = useBox(), people = usePeople()
  if (!rows.length) return shelf === 'away' ? <p className="ws-none">{t.nothingAway}</p> : any ? <ListEnd place="drive" state="done" line={t.clear} action={<button type="button" onClick={onAll}>{t.tabAll}</button>} /> : <Nothing under scene="stock-room" title={t.empty} line={t.emptyLine} />
  const columns: DeskColumn<DriveFile>[] = [
    { id: 'file', header: t.file, sortable: false, value: (one) => one.path, cell: (one) => <Named one={one} top={calledOf(box, one)} under={[folderOf(one.path), people.get(one.by)?.name].filter(Boolean).join(' · ')} /> },
    { id: 'size', header: t.size, sortable: true, numeric: true, priority: 3, phone: 'end', value: (one) => one.size, cell: (one) => sizeSays(one.size, formatNumber) },
    { id: 'came', header: t.came, sortable: true, priority: 2, value: (one) => one.at, cell: (one) => when(one.at) },
    { id: 'state', header: t.state, sortable: false, value: (one) => t[one.state], cell: (one) => unopened(one) ? <StatusBadge tone="warn"><span className="cd-long">{t.unopened}</span><span className="cd-short">{t.unopenedShort}</span></StatusBadge> : <StatusBadge tone={TONE_OF[one.state]}>{t[one.state]}</StatusBadge> },
  ]
  return <DataTable<DriveFile> label={t.title} columns={columns} rows={rows} rowKey={(one) => one.id} openIn="file" columnFilters={false} maxHeight="none" pageSize={50} state="ready" onOpen={(one) => onOpen(one.id)} />
}
