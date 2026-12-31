// origin: siso build. A made-up employment law firm.
import { FileText, Gavel, Scale, Timer, Wallet } from 'lucide-react'
import { Countdown } from '@siso-blocks/bos'
import { major, momentAt, run, type Shelved } from '../business.ts'
import { Panel } from '../pages/bits.tsx'
import { flow, parts, person, rec } from './rows.ts'

export const law: Shelved = {
  id: 'law', name: 'Finch & Marlowe', line: 'Employment law', look: 'harbour', trade: 'law', ground: 'law library', lang: 'en', currency: 'USD', zone: 'America/New_York', mark: <Scale style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Matter', many: 'Matters', add: 'New matter', icon: <FileText /> }, buyer: { one: 'Client', many: 'Clients' },
    stages: [{ id: 'enquiry', label: 'Enquiry', share: 0 }, { id: 'checks', label: 'Conflict check', tone: 'info', share: .2 }, { id: 'active', label: 'Active', tone: 'warn', share: .5 }, { id: 'settle', label: 'Settling', share: .8 }, { id: 'closed', label: 'Closed', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('dana', 'Dana Marlowe', 'Partner', 'Partners', 'lawyer', { about: 'Twenty years of employment cases. Answers the phone herself.', skills: ['Severance', 'Mediation', 'Wage claims'], hours: [8, 18], place: 'Fifth floor' }),
      person('theo', 'Theo Finch', 'Partner', 'Partners', 'accountant', { skills: ['Trials', 'Appeals'], hours: [8, 19] }),
      person('priya', 'Priya Nair', 'Associate', 'Cases', 'nurse', { skills: ['Research', 'Drafting'], hours: [9, 18] }),
      person('jon', 'Jon Wells', 'Paralegal', 'Cases', 'sound engineer', { skills: ['Filing', 'Evidence'], hours: [9, 17] }),
      person('ada', 'Ada Brooks', 'Front desk', 'Office', 'florist', { hours: [8, 16] }),
    ],
    recs: [
      rec('M-0412', 'Unpaid overtime, 14 staff', 'Reyes and others', 'dana', 'active', 86_000, -1, { paid: .4, tag: 'Wage claim' }),
      rec('M-0418', 'Severance review', 'Ivan Petrov', 'priya', 'active', 6_400, 0, { time: '11:00', paid: .5, tag: 'Severance' }),
      rec('M-0421', 'Dismissal while on leave', 'Carol Whitman', 'dana', 'checks', 24_000, 1, { tag: 'Dismissal' }),
      rec('M-0422', 'Non-compete, tech role', 'Sanjay Rao', 'theo', 'enquiry', 9_500, 2, { time: '15:30' }),
      rec('M-0409', 'Pay equity complaint', 'Lin Zhao', 'theo', 'settle', 142_000, 3, { paid: .7, tag: 'Equity' }),
      rec('M-0415', 'Handbook rewrite', 'Quillmere Analytics', 'priya', 'active', 12_800, 4, { paid: 1, tag: 'Fixed fee' }),
      rec('M-0423', 'Harassment, two witnesses', 'Client under seal', 'dana', 'checks', 38_000, 5, { tag: 'Sealed' }),
      rec('M-0402', 'Wrongful termination', 'Owen Hale', 'jon', 'closed', 51_000, -9, { paid: 1 }),
      rec('M-0398', 'Contract for a new COO', 'Brightwell Health', 'priya', 'closed', 7_200, -12, { paid: 1 }),
      rec('M-0419', 'Mediation, sales team', 'Tamsin Cole', 'theo', 'settle', 64_000, 6, { time: '10:00', paid: .3 }),
    ],
    figures: (desk) => [
      { id: 'open', label: 'Open matters', value: desk.short(major(394_000)), icon: <Scale />, part: { have: 8, of: 10 }, note: '8 of 10 with a next step' },
      { id: 'hours', label: 'Hours this week', value: '71', icon: <Timer />, part: { have: 71, of: 110 }, note: 'of 110 planned' },
      { id: 'late', label: 'Deadlines missed', value: '1', icon: <Gavel />, part: { have: 1, of: 12 }, note: 'of 12 this month', tone: 'crit' },
      { id: 'owed', label: 'Billed, not paid', value: desk.short(major(58_300)), icon: <Wallet />, part: { have: 5, of: 9 }, note: '5 invoices', tone: 'warn' },
    ],
    asks: [
      { id: 'a1', title: 'File the position statement for M-0412', kind: 'Filing', by: 'priya', reason: 'Counted from the date on the notice. Please check my count before we rely on it.', hoursAgo: 3 },
      { id: 'a2', title: 'Take on Carol Whitman', kind: 'Conflict check', by: 'jon', reason: 'No match for her employer, its directors or the HR lead.', hoursAgo: 6 },
    ],
    agenda: [{ id: 'e1', start: '09:00', end: '09:30', title: 'Morning cases', who: 'Everyone' }, { id: 'e2', start: '11:00', end: '12:00', title: 'Ivan Petrov, severance', who: 'Priya', place: 'Room 2' }, { id: 'e3', start: '15:30', end: '16:00', title: 'Call: Sanjay Rao', who: 'Theo' }],
    takings: { title: 'Billed each day', now: run(31, 14, major(2_400), major(9_800), major(110)), before: run(12, 14, major(2_100), major(8_600), major(40)) },
    split: { title: 'Kinds of work', parts: parts([['Wage claims', 86_000], ['Equity', 142_000], ['Mediation', 64_000], ['Dismissal', 62_000], ['Fixed fee', 29_000]]) },
    money: flow('Finch & Marlowe', [['Hourly', 48_000], ['Success fees', 36_000], ['Fixed fee', 19_000]], [['Wages', 52_000], ['Experts and filing', 11_000], ['Office', 14_000], ['Left over', 26_000]]),
    accounts: [{ id: 'bank', name: 'Operating', amount: major(182_400), note: 'Ends in 3310' }, { id: 'trust', name: 'Client trust', amount: major(96_750), note: 'Belongs to clients' }, { id: 'tax', name: 'Set aside for tax', amount: major(41_200), note: 'Due 15 January' }],
    goal: { title: 'Billed this month', need: major(120_000) },
    helper: {
      name: 'Case helper', hello: 'Good to see you, Dana. What shall we look at?', asks: ['What is due this week?', 'Summarise M-0412', 'Which clients have we not called?'],
      answer: '**M-0412, Reyes and others.** Fourteen warehouse staff were not paid for time spent in security checks.\n\nThe employer’s reply is one day late. The strongest record is the badge log Jon filed on Monday: it shows an average of 17 minutes a shift.\n\nNext: the position statement, which waits for your yes.',
      plan: { title: 'Preparing the overtime claim', steps: ['Read 1,204 clock records', 'Match them to pay slips', 'Mark the 38 that disagree', 'Draft the damages table', 'Hand it to Priya to check'], at: 2 },
      act: { sentence: 'Move 1 deadline to Friday because the court is closed on the 25th.', facts: { deadline: 1, day: 25 }, reaches: 'Your team’s calendar', reversible: true, field: 'Reply due', before: 'Thursday 25 December', after: 'Friday 26 December' },
    },
    inbox: [
      { id: 'i1', subject: 'approval', title: 'Position statement, ready to file', summary: 'Eleven pages. The count is on page two.', from: { id: 'priya', name: 'Priya Nair' }, refCode: 'M-0412', tone: 'warn', unread: true, body: 'I counted the days from the date on the notice, not the day it arrived. Please check that before we file.' },
      { id: 'i2', subject: 'question', title: 'Can she sign from home?', summary: 'Carol Whitman cannot travel this week.', from: { id: 'ada', name: 'Ada Brooks' }, refCode: 'M-0421', unread: true },
      { id: 'i3', subject: 'exception', title: 'One reply is late', summary: 'The employer’s answer in M-0412 was due yesterday.', from: { id: 'bot', name: 'Case helper', kind: 'agent' }, refCode: 'M-0412', tone: 'crit', unread: true },
      { id: 'i4', subject: 'update', title: 'Hale is closed', summary: 'Paid in full. The file goes to storage on Friday.', from: { id: 'jon', name: 'Jon Wells' }, refCode: 'M-0402' },
    ],
    own: () => <Panel title="Until the hearing, Reyes"><Countdown to={momentAt(12, '09:30')} units={['days', 'hours', 'minutes']} look="tiles" size="sm" /></Panel>,
  }),
}
