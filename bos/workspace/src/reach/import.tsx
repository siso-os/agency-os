// origin: siso build. Bring a list in from paste, CSV file, or photo of a business card, with duplicate and opt-out detection.
import { useMemo, useState, type ChangeEvent } from 'react'
import { Button, Input, SearchSelect, SegmentedControl, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { commitImport, dedupeImport, parseCardText, parseList } from './import.ts'
import { Word } from './parts.tsx'
import { useReachT } from './words.ts'

export function ImportDrawer({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const box = useBox(), t = useReachT(), { toast } = useToast()
  const chases = useAll('chase').filter((c) => !c.off)
  const [mode, setMode] = useState<'paste' | 'file' | 'card'>('paste')
  const [raw, setRaw] = useState('')
  const [source, setSource] = useState('')
  const [chaseId, setChaseId] = useState<string>('')
  const [photoName, setPhotoName] = useState<string>()

  const candidates = useMemo(() => {
    if (!raw.trim()) return []
    if (mode === 'card') {
      const one = parseCardText(raw, source.trim() || 'Business card', photoName)
      return one ? [one] : []
    }
    return parseList(raw, source.trim())
  }, [raw, mode, source, photoName])

  const checked = useMemo(() => dedupeImport(box, candidates), [box, candidates])
  const newCount = checked.filter((c) => c.status === 'new').length
  const dupBatchCount = checked.filter((c) => c.status === 'dup_batch').length
  const dupKnownCount = checked.filter((c) => c.status === 'dup_known').length
  const stoppedCount = checked.filter((c) => c.status === 'stopped').length
  const summaryParts = [
    newCount ? `${newCount} ${t.importNew}` : '',
    dupBatchCount ? `${dupBatchCount} ${t.importDupBatch}` : '',
    dupKnownCount ? `${dupKnownCount} ${t.importDupKnown}` : '',
    stoppedCount ? `${stoppedCount} ${t.importStopped}` : '',
  ].filter(Boolean)

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (mode === 'card') {
      setPhotoName(file.name)
      return
    }
    const text = await file.text()
    setRaw(text)
    if (!source) setSource(file.name.replace(/\.[^.]+$/, ''))
  }

  const commit = () => {
    const added = commitImport(box, checked, { source: source.trim() || (mode === 'card' ? 'Business card' : 'List'), ...(chaseId ? { chaseId } : {}) })
    toast({ type: 'success', title: t.importDone.replace('{n}', String(added.length)).replace('{source}', source.trim() || 'List') })
    onDone()
  }

  return (
    <div className="rc-drawer-form">
      <SegmentedControl label={t.importTitle} value={mode} onValueChange={(next) => setMode(next as typeof mode)} options={[{ value: 'paste', label: t.importPaste }, { value: 'file', label: t.importFile }, { value: 'card', label: t.importCard }]} />
      <div className="rc-field">
        <label htmlFor="rc-imp-src">{t.importSource}</label>
        <Input id="rc-imp-src" value={source} placeholder={t.importSourceHint} onChange={(e) => setSource(e.target.value)} />
      </div>
      {mode === 'file' ? (
        <div className="rc-field">
          <label htmlFor="rc-imp-file">{t.importFile}</label>
          <input id="rc-imp-file" className="rc-file-input" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(e) => void readFile(e)} />
        </div>
      ) : null}
      {mode === 'card' ? (
        <div className="rc-field">
          <label htmlFor="rc-imp-photo">{t.importCard}</label>
          <input id="rc-imp-photo" className="rc-file-input" type="file" accept="image/*" onChange={(e) => void readFile(e)} />
          {photoName ? <span className="rc-small-note">{t.importKeepPhoto}: {photoName}</span> : null}
        </div>
      ) : null}
      <div className="rc-field">
        <label htmlFor="rc-imp-raw">{mode === 'card' ? t.importCardHint : t.importPaste}</label>
        <Textarea id="rc-imp-raw" rows={5} value={raw} placeholder={mode === 'card' ? 'Maya Patel\nStudio Lead\nmaya@example.com\n+1-555-0123' : t.importPasteHint} onChange={(e) => setRaw(e.target.value)} />
      </div>
      {chases.length ? (
        <SearchSelect label={t.importSteps} placeholder={t.stepsNone} options={chases.map((one) => ({ value: one.id, label: one.name }))} value={chaseId || null} onValueChange={(next) => setChaseId(next ?? '')} />
      ) : null}
      {checked.length ? (
        <>
          <p className="rc-preview-sum">{summaryParts.join(' · ')}</p>
          <ul className="rc-preview-list">
          {checked.map((row) => (
            <li key={row.tempId}>
              <div>
                <b>{row.name}</b>
                <small>{[row.email, row.phone, row.source].filter(Boolean).join(' · ')}</small>
              </div>
              {row.status === 'new' ? <Word tone="ok">{t.importNew}</Word>
                : row.status === 'dup_batch' ? <Word tone="warn">{t.importDupBatch}</Word>
                : row.status === 'dup_known' ? <Word tone="info">{t.importDupKnown}</Word>
                : <Word>{t.importStopped}</Word>}
            </li>
          ))}
          </ul>
        </>
      ) : null}
      <div className="rc-compose-tools">
        <Button onClick={commit} disabled={!newCount}>{t.importAddCount.replace('{n}', String(newCount))}</Button>
        <Button variant="ghost" onClick={onClose}>{t.cancel}</Button>
      </div>
    </div>
  )
}
