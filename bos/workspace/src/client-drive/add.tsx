// origin: siso build. Files are put in a client's drive, one after another; each says for itself when it is not taken.
import { useId, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { fill } from '../base/money-say.ts'
import { tellRooms } from '../room-automations/index.ts'
import { putIn } from './acts.ts'
import { foldersOf } from './look.ts'
import { DEFAULT_ALLOWED_DRIVE_MIMES } from './model.ts'
import { useT, wrongSays } from './words.ts'

export function AddFiles({ client, onDone }: { client: string; onDone: () => void }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), folders = foldersOf(useAll('driveitem'), client), [folder, setFolder] = useState(''), [busy, setBusy] = useState(false), [wrong, setWrong] = useState<string[]>([]), pick = useRef<HTMLInputElement>(null), list = useId()
  const take = async (files: File[]) => {
    if (!files.length) return
    setBusy(true); const bad: string[] = []; let n = 0
    for (const file of files) { const said = await putIn(box, client, folder, file).catch(() => 'off' as const); if (typeof said === 'object') { n += 1; tellRooms(box, 'file.new', client, said.id) } else bad.push(`${file.name}: ${said === 'off' ? t.off : wrongSays(said, lang === 'vi')}`) }
    setBusy(false); setWrong(bad); if (n) toast({ type: 'success', title: fill(t.added, { n }) }); if (!bad.length) onDone()
  }
  return (
    <div className="cd-form">
      <Field label={t.folder} help={t.folderHelp}>{(part) => <Input {...part} list={list} value={folder} maxLength={120} onChange={(event) => setFolder(event.target.value)} />}</Field>
      <datalist id={list}>{folders.map((one) => <option key={one} value={one} />)}</datalist>
      <input ref={pick} type="file" multiple hidden aria-label={t.choose} accept={DEFAULT_ALLOWED_DRIVE_MIMES.join(',')} onChange={(event) => { const some = [...(event.target.files ?? [])]; event.target.value = ''; void take(some) }} />
      <Button type="button" disabled={busy} onClick={() => pick.current?.click()}><Upload aria-hidden="true" />{t.choose}</Button>
      {wrong.length ? <ul className="cd-wrong" role="alert">{wrong.map((one) => <li key={one}>{one}</li>)}</ul> : null}
    </div>
  )
}
