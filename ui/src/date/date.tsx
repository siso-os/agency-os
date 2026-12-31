// uihub: arc:date-range-picker (DateRangeField wraps ./arc/date-range-picker; DateField is ./date-box.tsx with a label and Date values)
// Dates the way his staff write them: dd/mm/yyyy, weeks from Monday, Vietnamese month names, and "today" is the day in
// the region's time zone (arc/lib/use-today.ts). Values are calendar days (local Date at midnight); send them to the API with
// toDateKey() from format.ts ("2026-11-07"), never toISOString() (that shifts the day west of UTC+7).
import { Field } from '../field/field.tsx'
import { toDateKey } from '../format/format.ts'
import { DateBox, type DateBoxProps } from './date-box.tsx'
import { DateRangePicker, type DateRange, type DateRangePickerProps, type DateRangePreset } from '../arc/date-range-picker/date-range-picker.tsx'
import { kitT, useKitT } from '../i18n/kit.ts'
import { getLocale, intlLocale } from '../i18n/i18n.ts'

export type { DateRange, DateRangePreset }

const DMY: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }

export interface DateFieldProps {
  label: string
  value?: Date
  onChange?: (date: Date | undefined) => void
  description?: string
  placeholder?: string
  minDate?: Date
  maxDate?: Date
  disabled?: boolean
  error?: string
  className?: string
  /** 'last' where the day has been (a receipt, a sale): a day with no year is read backwards. Left out: so when there is a last day. */
  lean?: DateBoxProps['lean']
}
const dayOf = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)))

/** One day with its label: an invoice date, a due date, a delivery date. Typed as it is said ("next friday", "15/2") or picked. */
export function DateField({ label, value, onChange, description, placeholder, minDate, maxDate, disabled, error, className, lean }: DateFieldProps) {
  return (
    <Field label={label} help={description} error={error} className={className}>
      {(part) => <DateBox {...part} value={value ? toDateKey(value) : ''} min={minDate && toDateKey(minDate)} max={maxDate && toDateKey(maxDate)} lean={lean ?? (maxDate ? 'last' : undefined)} placeholder={placeholder} disabled={disabled} onValueChange={(key) => onChange?.(key ? dayOf(key) : undefined)} />}
    </Field>
  )
}

const day = (base: Date, offset: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset)
const monthStart = (base: Date, offset = 0) => new Date(base.getFullYear(), base.getMonth() + offset, 1)
const monthEnd = (base: Date, offset = 0) => new Date(base.getFullYear(), base.getMonth() + offset + 1, 0)

/** The usual periods (periodRange: today, 7 days, 30 days, this month) plus the ones reports ask for. */
export const VN_RANGE_PRESETS: DateRangePreset[] = [
  { get label() { return kitT('date.today') }, range: (today) => ({ start: today, end: today }) },
  { get label() { return kitT('date.yesterday') }, range: (today) => ({ start: day(today, -1), end: day(today, -1) }) },
  { get label() { return kitT('date.last7') }, range: (today) => ({ start: day(today, -6), end: today }) },
  { get label() { return kitT('date.last30') }, range: (today) => ({ start: day(today, -29), end: today }) },
  { get label() { return kitT('date.thisMonth') }, range: (today) => ({ start: monthStart(today), end: today }) },
  { get label() { return kitT('date.lastMonth') }, range: (today) => ({ start: monthStart(today, -1), end: monthEnd(today, -1) }) },
  { get label() { return kitT('date.thisQuarter') }, range: (today) => ({ start: new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1), end: today }) },
  { get label() { return kitT('date.yearToDate') }, range: (today) => ({ start: new Date(today.getFullYear(), 0, 1), end: today }) },
]

export type DateRangeFieldProps = Omit<DateRangePickerProps, 'locale' | 'weekStartsOn' | 'format'>

/** A period: invoice lists, reports, the cash book (tu_ngay to den_ngay, both days included). */
export function DateRangeField({ presets = VN_RANGE_PRESETS, placeholder = kitT('date.rangePlaceholder'), label = kitT('date.rangeLabel'), ...props }: DateRangeFieldProps) {
  useKitT()
  return <DateRangePicker {...props} presets={presets} placeholder={placeholder} label={label} locale={intlLocale(getLocale())} weekStartsOn={1} format={DMY} />
}
