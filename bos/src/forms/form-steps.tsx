// uihub: siso:bos-form-steps
// Multi-step form that saves as it goes, says so honestly, never discards typed answers on save errors, and reserves
// fixed space for validation slots so controls never jump while typing. Composes Steps from ../parts/steps.tsx.
import { useState } from 'react'
import { Button, Input, Textarea } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { Steps, type StepItem } from '../parts/steps.tsx'
import './forms.css'

export interface FormStepField {
  key: string
  label: string
  kind?: 'text' | 'textarea' | 'email' | 'number'
  required?: boolean
  placeholder?: string
}

export interface FormStepDef {
  id: string
  label: string
  fields: readonly FormStepField[]
}

export type DraftSaveState = 'idle' | 'saving' | 'saved' | 'error'

export interface FormStepsProps extends BosCommon {
  steps: readonly FormStepDef[]
  values: Readonly<Record<string, string>>
  onChange: (key: string, value: string) => void
  onSaveDraft?: (values: Record<string, string>, stepId: string) => void | Promise<void>
  onSubmit?: (values: Record<string, string>) => void | Promise<void>
  saveState?: DraftSaveState
  savedAt?: string
  initialStep?: number
}

export function FormSteps({
  steps,
  values,
  onChange,
  onSaveDraft,
  onSubmit,
  saveState: externalState,
  savedAt: externalSavedAt,
  initialStep = 0,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: FormStepsProps) {
  const t = useBosT()
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialStep), Math.max(0, steps.length - 1)))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [innerState, setInnerState] = useState<DraftSaveState>('idle')
  const [innerSavedAt, setInnerSavedAt] = useState<string>('')

  const saveState = externalState ?? innerState
  const savedAt = externalSavedAt ?? innerSavedAt
  const current = steps[index]

  const validateCurrent = (): boolean => {
    if (!current) return true
    const next: Record<string, string> = {}
    for (const f of current.fields) {
      if (f.required && !(values[f.key] ?? '').trim()) next[f.key] = t('fst.required')
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const persist = async (stepId: string) => {
    if (!onSaveDraft || readOnly) return
    setInnerState('saving')
    try {
      await onSaveDraft({ ...values }, stepId)
      const now = new Date()
      setInnerSavedAt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`)
      setInnerState('saved')
    } catch {
      setInnerState('error')
    }
  }

  const go = async (target: number) => {
    if (target > index && !validateCurrent()) return
    if (current) await persist(current.id)
    setErrors({})
    setIndex(Math.min(Math.max(0, target), steps.length - 1))
  }

  const finish = async () => {
    if (!validateCurrent() || readOnly) return
    if (current) await persist(current.id)
    await onSubmit?.({ ...values })
  }

  const stepItems: StepItem[] = steps.map((s, i) => ({
    id: s.id,
    label: s.label,
    state: i < index ? 'done' : i === index ? 'now' : 'next',
    onClick: () => void go(i),
  }))

  const saveText =
    saveState === 'saving'
      ? t('fst.saving')
      : saveState === 'saved'
        ? t('fst.saved', { time: savedAt || '—' })
        : saveState === 'error'
          ? t('fst.saveError')
          : t('fst.idle')

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('fst.label')} height={260}>{() => (
      <div className={['bos bos-fst', className].filter(Boolean).join(' ')}>
        <div className="bos-fst-top">
          <Steps items={stepItems} label={t('fst.label')} />
          <span className="bos-fst-save" data-state={saveState} role="status" aria-live="polite">
            {saveText}
          </span>
        </div>

        {current ? (
          <div className="bos-fst-body">
            {current.fields.map((f) => {
              const id = `bos-fst-${current.id}-${f.key}`
              const err = errors[f.key] ?? ''
              const val = values[f.key] ?? ''
              return (
                <div key={f.key} className="bos-fst-field">
                  <label htmlFor={id}>{f.label}{f.required ? ' *' : ''}</label>
                  {f.kind === 'textarea' ? (
                    <Textarea
                      id={id}
                      rows={3}
                      value={val}
                      readOnly={readOnly}
                      placeholder={f.placeholder}
                      aria-invalid={!!err || undefined}
                      onChange={(e) => {
                        onChange(f.key, e.target.value)
                        if (err) setErrors((prev) => { const n = { ...prev }; delete n[f.key]; return n })
                      }}
                    />
                  ) : (
                    <Input
                      id={id}
                      type={f.kind ?? 'text'}
                      value={val}
                      readOnly={readOnly}
                      placeholder={f.placeholder}
                      aria-invalid={!!err || undefined}
                      onChange={(e) => {
                        onChange(f.key, e.target.value)
                        if (err) setErrors((prev) => { const n = { ...prev }; delete n[f.key]; return n })
                      }}
                    />
                  )}
                  <span className="bos-fst-slot" role={err ? 'alert' : undefined}>{err}</span>
                </div>
              )
            })}
          </div>
        ) : null}

        <div className="bos-fst-foot">
          <Button variant="outline" size="sm" disabled={index === 0} onClick={() => void go(index - 1)}>
            {t('fst.back')}
          </Button>
          <span style={{ fontSize: 12, color: 'var(--sys-ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {t('fst.stepOf', { n: String(index + 1), total: String(Math.max(1, steps.length)) })}
          </span>
          {index < steps.length - 1 ? (
            <Button size="sm" onClick={() => void go(index + 1)}>{t('fst.next')}</Button>
          ) : (
            <Button size="sm" disabled={readOnly} onClick={() => void finish()}>{t('fst.finish')}</Button>
          )}
        </div>
      </div>
    )}</BosFrame>
  )
}
