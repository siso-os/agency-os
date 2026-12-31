// uihub: siso:dashboard-progress
// SISO wrote this on 2026-12-30 to replace a vendored table cell.
import { intlLocale } from '../../i18n/i18n.ts'
import { useKitT } from '../../i18n/kit.ts'

export function CompletionMark({ value, label, loading }: { value: number | null; label?: string; loading?: boolean }) {
  const t = useKitT()
  const name = label || t('progress.label')
  if (loading) return <span role="progressbar" aria-label={name} aria-valuetext={t('loading')}>{t('loading')}</span>
  if (value == null || !Number.isFinite(value)) {
    return <span role="img" aria-label={name + ': ' + t('empty.data')}>—</span>
  }

  const percent = Math.min(100, Math.max(0, value))
  // Avoid rounding a job that is still running up to 100%.
  const shown = percent === 100 ? 100 : Math.min(percent, 99.99)
  const text = shown.toLocaleString(intlLocale(t.locale), { maximumFractionDigits: 2 })
  const tone = percent === 100 ? 'ok' : percent < 50 ? 'warn' : 'active'
  return (
    <span className="kit-ring" data-tone={tone} role="progressbar" aria-label={name} aria-valuenow={percent}>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" strokeWidth="3" aria-hidden="true">
        <circle className="kit-ring-track" cx="10" cy="10" r="8" />
        <circle cx="10" cy="10" r="8" pathLength="100" stroke="currentColor"
          transform="rotate(-90 10 10)" strokeDasharray={percent + ' 100'} />
      </svg>
      {text}%
    </span>
  )
}
