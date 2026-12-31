// origin: siso build. The page parts' entries in the bank's catalogue.
import type { BankEntry } from '../core/entry.ts'

const made = (id: string) => ({
  origin: 'siso build',
  files: [`bos/src/pages/${id}.tsx`, 'bos/src/pages/pages.css'],
})
export const PAGES_ENTRIES: BankEntry[] = [
  { id: 'day-hero', name: 'DayHero', job: 'pages', summary: 'The top of a home page: a greeting, the day as a few counts that open what they count, and a drawing that says busy or clear.', use_when: ['The first thing on Today, or on any page a person starts their day from.'], avoid_when: ['A list or a record page; use the kit\'s PageHead there.'], ...made('day-hero') },
  { id: 'figure-row', name: 'FigureRow', job: 'pages', summary: 'Two to five numbers in one band, each over the bar it is a part of, each opening the list it counts.', use_when: ['The few numbers that decide the day.'], avoid_when: ['A number with a trend and a comparison; use KpiSpark.'], ...made('figure-row') },
  { id: 'work-queue', name: 'WorkQueue', job: 'pages', summary: 'Everything with a date that needs a person: late first, then today, then ahead, with a tear-off day on each row and tabs that count each bucket.', use_when: ['Due and overdue records of any kind on one list.'], avoid_when: ['Appointments by the hour; use DayAgenda.'], ...made('work-queue') },
  { id: 'work-list', name: 'WorkList', job: 'pages', summary: 'A list page: search, filters as chips, saved views, a column picker, ticks with a bar for work on many at once, and a CSV of what is chosen.', use_when: ['The list of any kind of record.'], avoid_when: ['Under ten rows inside a card; use DataTable by itself.'], ...made('work-list') },
]
