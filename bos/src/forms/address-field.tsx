// uihub: siso:bos-address-field
// Structured address picker driven by country schemas (none assumed). Blocks partial submits by reporting every
// missing required field clearly, with an optional legacy free-text paste splitter.
import { useState } from 'react'
import { Button, Input } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export type AddressPart = 'street' | 'ward' | 'district' | 'province' | 'city' | 'state' | 'postcode'

export interface AddressValue {
  country: string
  street?: string
  ward?: string
  district?: string
  province?: string
  city?: string
  state?: string
  postcode?: string
}

export interface CountryAddressSchema {
  code: string
  name: string
  fields: readonly AddressPart[]
  required: readonly AddressPart[]
  /** Optional known province/region options to avoid free-text mismatches. */
  provinces?: readonly string[]
  /** Optional ward/suburb options keyed by province. */
  wardsByProvince?: Readonly<Record<string, readonly string[]>>
}

export const DEFAULT_ADDRESS_SCHEMAS: readonly CountryAddressSchema[] = [
  {
    code: 'VN',
    name: 'Việt Nam',
    fields: ['street', 'ward', 'province'],
    required: ['street', 'ward', 'province'],
    provinces: ['TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ'],
    wardsByProvince: {
      'TP. Hồ Chí Minh': ['Phường Bến Nghé', 'Phường Bến Thành', 'Phường Thảo Điền', 'Phường Tân Phú'],
      'Hà Nội': ['Phường Tràng Tiền', 'Phường Láng Hạ', 'Phường Dịch Vọng', 'Phường Hoàng Liệt'],
      'Đà Nẵng': ['Phường Hải Châu 1', 'Phường Thạch Thang', 'Phường Mỹ An'],
      'Cần Thơ': ['Phường Tân An', 'Phường An Khánh', 'Phường Hưng Lợi'],
    },
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    fields: ['street', 'city', 'postcode'],
    required: ['street', 'city', 'postcode'],
  },
  {
    code: 'US',
    name: 'United States',
    fields: ['street', 'city', 'state', 'postcode'],
    required: ['street', 'city', 'state', 'postcode'],
  },
]

export function schemaForCountry(country: string, schemas: readonly CountryAddressSchema[] = DEFAULT_ADDRESS_SCHEMAS): CountryAddressSchema | undefined {
  return schemas.find((s) => s.code.toUpperCase() === country.trim().toUpperCase())
}

/** Return the list of missing required fields for this country. Empty country is always incomplete. */
export function missingAddressFields(
  value: AddressValue,
  schemas: readonly CountryAddressSchema[] = DEFAULT_ADDRESS_SCHEMAS,
): Array<'country' | AddressPart> {
  const schema = schemaForCountry(value.country, schemas)
  if (!schema) return ['country']
  const missing: Array<'country' | AddressPart> = []
  for (const field of schema.required) {
    if (!(value[field] ?? '').trim()) missing.push(field)
  }
  return missing
}

export function isAddressComplete(
  value: AddressValue,
  schemas: readonly CountryAddressSchema[] = DEFAULT_ADDRESS_SCHEMAS,
): boolean {
  return missingAddressFields(value, schemas).length === 0
}

/** Best-effort splitter for a comma-separated legacy address string into the country's structured fields. */
export function parseLegacyAddress(
  text: string,
  country: string,
  schemas: readonly CountryAddressSchema[] = DEFAULT_ADDRESS_SCHEMAS,
): Partial<AddressValue> {
  const schema = schemaForCountry(country, schemas)
  if (!schema) return {}
  const parts = text.split(',').map((p) => p.trim()).filter(Boolean)
  if (!parts.length) return {}
  const out: Partial<AddressValue> = {}
  const fields = schema.fields
  if (parts.length >= 1) out[fields[0]!] = parts[0]
  if (parts.length >= 2) out[fields[fields.length - 1]!] = parts[parts.length - 1]
  if (parts.length >= 3 && fields.length >= 3) out[fields[1]!] = parts[1]
  if (parts.length >= 4 && fields.length >= 4) out[fields[2]!] = parts[2]
  return out
}

export interface AddressFieldProps extends BosCommon {
  value: AddressValue
  onChange: (next: AddressValue) => void
  /** Supported country schemas; none is pre-selected unless passed in `value.country`. */
  schemas?: readonly CountryAddressSchema[]
  allowPasteSplit?: boolean
  label?: string
}

export function AddressField({
  value,
  onChange,
  schemas = DEFAULT_ADDRESS_SCHEMAS,
  allowPasteSplit = true,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: AddressFieldProps) {
  const t = useBosT()
  const [paste, setPaste] = useState('')
  const schema = schemaForCountry(value.country, schemas)
  const missing = missingAddressFields(value, schemas)
  const fieldLabel = (part: AddressPart | 'country') => t(`adr.${part}`)

  const setPart = (part: AddressPart, val: string) => {
    const next: AddressValue = { ...value, [part]: val }
    // Changing province clears ward so a mismatched province/ward pair cannot survive.
    if (part === 'province' && val !== value.province) next.ward = ''
    onChange(next)
  }

  const applyPaste = () => {
    if (!value.country || !paste.trim()) return
    const parsed = parseLegacyAddress(paste, value.country, schemas)
    onChange({ ...value, ...parsed })
    setPaste('')
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('adr.label')} height={180}>{() => (
      <div className={['bos bos-adr', className].filter(Boolean).join(' ')} role="group" aria-label={label ?? t('adr.label')}>
        <div className="bos-adr-grid">
          <div className="bos-adr-field bos-adr-span">
            <label htmlFor="bos-adr-country">{t('adr.country')}</label>
            <select
              id="bos-adr-country"
              className="bos-adr-select"
              value={value.country}
              disabled={readOnly}
              onChange={(e) => onChange({ country: e.target.value })}
            >
              <option value="">{t('adr.chooseCountry')}</option>
              {schemas.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            </select>
          </div>

          {schema ? schema.fields.map((part) => {
            const val = value[part] ?? ''
            const provinces = schema.provinces
            const wards = part === 'ward' && value.province ? schema.wardsByProvince?.[value.province] : undefined
            const isFull = part === 'street'
            const id = `bos-adr-${part}`

            if (part === 'province' && provinces && provinces.length > 0) {
              return (
                <div key={part} className="bos-adr-field">
                  <label htmlFor={id}>{fieldLabel(part)}</label>
                  <select id={id} className="bos-adr-select" value={val} disabled={readOnly} onChange={(e) => setPart(part, e.target.value)}>
                    <option value="">—</option>
                    {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              )
            }
            if (part === 'ward' && wards && wards.length > 0) {
              return (
                <div key={part} className="bos-adr-field">
                  <label htmlFor={id}>{fieldLabel(part)}</label>
                  <select id={id} className="bos-adr-select" value={val} disabled={readOnly} onChange={(e) => setPart(part, e.target.value)}>
                    <option value="">—</option>
                    {wards.map((w) => <option key={w} value={w}>{w}</option>)}
                  </select>
                </div>
              )
            }
            return (
              <div key={part} className={`bos-adr-field${isFull ? ' bos-adr-span' : ''}`}>
                <label htmlFor={id}>{fieldLabel(part)}</label>
                <Input
                  id={id}
                  value={val}
                  readOnly={readOnly}
                  onChange={(e) => setPart(part, e.target.value)}
                />
              </div>
            )
          }) : null}
        </div>

        {schema && allowPasteSplit && !readOnly ? (
          <div className="bos-adr-paste">
            <Input
              aria-label={t('adr.pasteLabel')}
              placeholder={t('adr.pasteLabel')}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <Button size="sm" variant="outline" disabled={!paste.trim()} onClick={applyPaste}>
              {t('adr.pasteApply')}
            </Button>
          </div>
        ) : null}

        <p className="bos-adr-status" data-state={missing.length ? 'err' : 'ok'}>
          {missing.length
            ? t('adr.missing', { fields: missing.map((m) => fieldLabel(m)).join(', ') })
            : t('adr.complete')}
        </p>
      </div>
    )}</BosFrame>
  )
}
