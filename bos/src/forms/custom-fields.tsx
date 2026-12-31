// uihub: siso:bos-custom-fields
// Lets a business add, remove, and retype custom fields on a record. Changing a field's type previews exactly how
// many values convert cleanly and how many would be lost before applying.
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Input, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  previewTypeChange,
  type CustomFieldDef,
  type CustomFieldType,
  type FieldValue,
  type TypeChangePreview,
} from './custom-fields-engine.ts'
import './forms.css'

const FIELD_TYPES: readonly CustomFieldType[] = [
  'text', 'number', 'money', 'date', 'bool', 'email', 'phone', 'url', 'select',
]

export interface CustomFieldsProps extends BosCommon {
  fields: readonly CustomFieldDef[]
  /** Sample/existing values keyed by field id so changing a type warns about exact data loss. */
  valuesByField?: Readonly<Record<string, readonly FieldValue[]>>
  onAdd?: (field: CustomFieldDef) => void
  onRemove?: (id: string) => void
  onTypeChange?: (id: string, nextType: CustomFieldType, preview: TypeChangePreview) => void
}

export function CustomFields({
  fields,
  valuesByField = {},
  onAdd,
  onRemove,
  onTypeChange,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: CustomFieldsProps) {
  const t = useBosT()
  const [name, setName] = useState('')
  const [newType, setNewType] = useState<CustomFieldType>('text')
  const [optionsText, setOptionsText] = useState('')
  const [pending, setPending] = useState<{ field: CustomFieldDef; nextType: CustomFieldType; preview: TypeChangePreview } | null>(null)

  const add = () => {
    const label = name.trim()
    if (!label || readOnly) return
    const id = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `field_${fields.length + 1}`
    const opts = newType === 'select' ? optionsText.split(',').map((s) => s.trim()).filter(Boolean) : undefined
    onAdd?.({ id, label, type: newType, ...(opts ? { options: opts } : {}) })
    setName('')
    setOptionsText('')
  }

  const requestTypeChange = (field: CustomFieldDef, nextType: CustomFieldType) => {
    if (readOnly || field.type === nextType) return
    const vals = valuesByField[field.id] ?? []
    const preview = previewTypeChange(vals, nextType, { options: field.options, minorScale: field.minorScale })
    if (preview.lost > 0) {
      setPending({ field, nextType, preview })
    } else {
      setPending(null)
      onTypeChange?.(field.id, nextType, preview)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('cfd.label')} height={200}>{() => (
      <div className={['bos bos-cfd', className].filter(Boolean).join(' ')}>
        {!fields.length ? (
          <p style={{ margin: 0, color: 'var(--sys-ink-muted)' }}>{t('cfd.empty')}</p>
        ) : (
          <ul className="bos-cfd-list">
            {fields.map((field) => {
              const vals = valuesByField[field.id] ?? []
              const pendingHere = pending && pending.field.id === field.id ? pending : null
              return (
                <li key={field.id} className="bos-cfd-item">
                  <div style={{ minInlineSize: 0 }}>
                    <strong>{field.label}</strong>
                    {vals.length > 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--sys-ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatNumber(vals.length)}
                      </div>
                    ) : null}
                  </div>
                  <select
                    className="bos-cfd-select"
                    aria-label={`${t('cfd.type')}: ${field.label}`}
                    value={pendingHere ? pendingHere.nextType : field.type}
                    disabled={readOnly}
                    onChange={(e) => requestTypeChange(field, e.target.value as CustomFieldType)}
                  >
                    {FIELD_TYPES.map((ft) => (
                      <option key={ft} value={ft}>{t(`cfd.type.${ft}`)}</option>
                    ))}
                  </select>
                  {!readOnly && onRemove ? (
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={t('cfd.remove', { name: field.label })}
                      onClick={() => { if (pendingHere) setPending(null); onRemove(field.id) }}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  ) : null}

                  {pendingHere ? (
                    <div className="bos-cfd-warn" role="alert">
                      <strong>{t('cfd.warnTitle', { lost: formatNumber(pendingHere.preview.lost) })}</strong>
                      <p>
                        {t('cfd.warnBody', {
                          converted: formatNumber(pendingHere.preview.converted),
                          lost: formatNumber(pendingHere.preview.lost),
                          samples: pendingHere.preview.samplesLost.join(', '),
                        })}
                      </p>
                      <div className="bos-cfd-warn-btns">
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            onTypeChange?.(field.id, pendingHere.nextType, pendingHere.preview)
                            setPending(null)
                          }}
                        >
                          {t('cfd.warnOk')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setPending(null)}>
                          {t('cfd.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}

        {!readOnly && onAdd ? (
          <div className="bos-cfd-add">
            <label>
              <span>{t('cfd.name')}</span>
              <Input value={name} placeholder={t('cfd.name')} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={{ flex: '0 1 150px' }}>
              <span>{t('cfd.type')}</span>
              <select className="bos-cfd-select" value={newType} onChange={(e) => setNewType(e.target.value as CustomFieldType)}>
                {FIELD_TYPES.map((ft) => <option key={ft} value={ft}>{t(`cfd.type.${ft}`)}</option>)}
              </select>
            </label>
            {newType === 'select' ? (
              <label>
                <span>{t('cfd.options')}</span>
                <Input value={optionsText} placeholder="A, B, C" onChange={(e) => setOptionsText(e.target.value)} />
              </label>
            ) : null}
            <Button size="sm" disabled={!name.trim()} onClick={add}>
              <Plus aria-hidden="true" />{t('cfd.add')}
            </Button>
          </div>
        ) : null}
      </div>
    )}</BosFrame>
  )
}
