// uihub: siso:kit-base-ui
import { useId, useState } from 'react'
import { Button, Textarea } from '@siso-blocks/bos/ui'
import type { PackClient } from '../base/country-pack.ts'
import { words } from '../base/words.ts'

const useT = words(
  { tax: 'Tax number', taxHint: 'Business tax number', lookup: 'Look up company', busy: 'Looking up…', missing: 'No company found.', blocked: 'Check the business tax number.', unavailable: 'Lookup unavailable. Try again later.' },
  { tax: 'Mã số thuế', taxHint: 'Mã số thuế doanh nghiệp', lookup: 'Tra cứu doanh nghiệp', busy: 'Đang tra cứu…', missing: 'Không tìm thấy doanh nghiệp.', blocked: 'Kiểm tra mã số thuế doanh nghiệp.', unavailable: 'Chưa thể tra cứu. Vui lòng thử lại sau.' },
)

export function BusinessTax({ value, lookup, save }: {
  value?: string; lookup: PackClient['taxLookup']; save: (tax?: string) => void
}) {
  const t = useT()
  const fieldId = useId()
  const [draft, setDraft] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ id: string; text: string }>()
  const id = (draft ?? value ?? '').trim()
  async function check() {
    if (!lookup || !id || busy) return
    setBusy(true)
    try {
      const found = await lookup(id)
      const text = found.status === 'ok' ? [found.legalName, found.address].filter(Boolean).join(' · ')
        : found.status === 'blocked' ? t.blocked : found.status === 'not_found' ? t.missing : t.unavailable
      setResult({ id, text })
    } catch { setResult({ id, text: t.unavailable }) }
    finally { setBusy(false) }
  }
  return <section>
    <label htmlFor={fieldId}>{t.tax}</label>
    <Textarea id={fieldId} rows={1} maxLength={32} value={draft ?? value ?? ''} placeholder={t.taxHint}
      onChange={event => setDraft(event.target.value)}
      onBlur={() => { if ((id || undefined) !== value) save(id || undefined); setDraft(undefined) }} />
    {lookup && <Button type="button" variant="outline" disabled={!id || busy} onClick={check}>{busy ? t.busy : t.lookup}</Button>}
    {result?.id === id && !busy && <p role="status">{result.text}</p>}
  </section>
}
