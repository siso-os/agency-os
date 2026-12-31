// origin: siso build. A made-up dental practice. Its patients are initials: a health record never shows a whole name in a demo.
import { CalendarCheck, HeartPulse, Smile, Stethoscope, Wallet } from 'lucide-react'
import { TargetProgress } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { Panel } from '../pages/bits.tsx'
import { flow, parts, person, rec } from './rows.ts'

export const clinic: Shelved = {
  id: 'clinic', name: 'Brightside Dental', line: 'Dental practice', look: 'lagoon', trade: 'clinic', ground: 'terrazzo and brass', lang: 'en', currency: 'USD', zone: 'America/Chicago', mark: <Smile style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Visit', many: 'Visits', add: 'Book a visit', icon: <CalendarCheck /> }, buyer: { one: 'Patient', many: 'Patients' },
    stages: [{ id: 'booked', label: 'Booked', tone: 'info', share: .1 }, { id: 'arrived', label: 'Arrived', share: .35 }, { id: 'chair', label: 'In the chair', tone: 'warn', limit: 3, share: .6 }, { id: 'checkout', label: 'Paying', share: .85 }, { id: 'done', label: 'Done', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('rosa', 'Dr Rosa Lin', 'Dentist and owner', 'Clinical', 'nurse', { about: 'Explains every step before she does it. Nervous patients ask for her.', skills: ['Implants', 'Children', 'Root canals'], hours: [8, 17], place: 'Room 1' }),
      person('sam', 'Dr Sam Abara', 'Dentist', 'Clinical', 'accountant', { skills: ['Braces', 'Whitening'], hours: [9, 18], place: 'Room 2' }),
      person('june', 'June Park', 'Hygienist', 'Clinical', 'florist', { skills: ['Cleaning', 'Gum care'], hours: [8, 16], place: 'Room 3' }),
      person('leo', 'Leo Grant', 'Front desk', 'Office', 'designer', { skills: ['Insurance', 'Calls'], hours: [8, 17] }),
    ],
    recs: [
      rec('V-7710', 'Check-up and clean', 'M. K.', 'june', 'chair', 140, 0, { time: '09:00', ends: '09:45', tag: 'Room 3' }),
      rec('V-7711', 'Crown, second visit', 'T. A.', 'rosa', 'chair', 890, 0, { time: '09:30', ends: '10:45', paid: .5, tag: 'Room 1' }),
      rec('V-7712', 'Braces, monthly', 'J. W.', 'sam', 'arrived', 210, 0, { time: '10:00', ends: '10:30', paid: 1 }),
      rec('V-7713', 'First visit, age six', 'L. O.', 'rosa', 'booked', 95, 0, { time: '11:00', ends: '11:45', tag: 'Nervous' }),
      rec('V-7714', 'Root canal', 'D. S.', 'rosa', 'booked', 1_120, 0, { time: '14:00', ends: '15:30', tag: 'Allergy' }),
      rec('V-7709', 'Filling', 'P. R.', 'sam', 'checkout', 240, 0, { time: '08:30', ends: '09:15' }),
      rec('V-7715', 'Whitening', 'E. F.', 'sam', 'booked', 380, 1, { time: '13:00', ends: '14:00' }),
      rec('V-7716', 'Implant, planning', 'H. N.', 'rosa', 'booked', 2_600, 2, { time: '10:00', ends: '11:00', paid: .2 }),
      rec('V-7702', 'Check-up', 'B. C.', 'june', 'done', 95, -1, { paid: 1 }),
      rec('V-7703', 'Night guard', 'A. V.', 'sam', 'done', 320, -1, { paid: .5 }),
      rec('V-7698', 'Emergency, chipped', 'G. M.', 'rosa', 'done', 260, -2, { paid: 1 }),
    ],
    figures: (desk) => [
      { id: 'today', label: 'Visits today', value: '18', icon: <CalendarCheck />, part: { have: 6, of: 18 }, note: '6 of 18 done' },
      { id: 'wait', label: 'Minutes waiting', value: '7', icon: <HeartPulse />, part: { have: 7, of: 15 }, note: 'under 15 is good', tone: 'ok' },
      { id: 'chairs', label: 'Chairs full', value: '86%', icon: <Stethoscope />, part: { have: 86, of: 100 }, note: 'two gaps on Friday' },
      { id: 'claims', label: 'Claims out', value: desk.short(major(14_250)), icon: <Wallet />, part: { have: 11, of: 16 }, note: '11 with insurers', tone: 'warn' },
    ],
    asks: [
      { id: 'a1', title: 'Pay in six parts for V-7716', kind: 'Payment plan', amount: major(2_600), by: 'leo', reason: 'H. N. has always paid on the day. Six months, no charge.', hoursAgo: 1 },
      { id: 'a2', title: 'Give June Friday off', kind: 'Leave', by: 'june', reason: 'Four cleans to move. Two patients already said Thursday works.', hoursAgo: 22 },
    ],
    agenda: [{ id: 'e1', start: '08:00', end: '08:15', title: 'Morning huddle', who: 'Everyone' }, { id: 'e2', start: '09:30', end: '10:45', title: 'Crown, T. A.', who: 'Dr Lin', place: 'Room 1' }, { id: 'e3', start: '14:00', end: '15:30', title: 'Root canal, D. S.', who: 'Dr Lin', place: 'Room 1' }],
    takings: { title: 'Produced each day', now: run(19, 14, major(2_800), major(7_400), major(60)), before: run(90, 14, major(2_500), major(6_900), major(20)) },
    split: { title: 'What we do most', parts: parts([['Crowns', 21_400], ['Braces', 18_900], ['Cleaning', 12_600], ['Implants', 15_800], ['Fillings', 9_300]]) },
    money: flow('Brightside Dental', [['Insurers', 46_000], ['Patients', 24_000], ['Plans', 8_000]], [['Wages', 38_000], ['Lab', 9_500], ['Supplies', 6_200], ['Rent', 7_800], ['Left over', 16_500]]),
    accounts: [{ id: 'bank', name: 'Practice account', amount: major(94_120), note: 'Ends in 5580' }, { id: 'claims', name: 'With insurers', amount: major(14_250), note: '11 claims' }],
    goal: { title: 'Produced this month', need: major(96_000) },
    helper: {
      name: 'Desk helper', hello: 'Good morning, Dr Lin. What do you need?', asks: ['Who is likely to miss a visit?', 'Fill Friday’s gaps', 'Which claims are stuck?'],
      answer: 'Two visits on Friday are likely to be missed. Both have skipped before and neither has answered the reminder.\n\nI can offer their times to **four people on the short-notice list**. Three of them asked for a Friday.',
      plan: { title: 'Chasing eleven claims', steps: ['Read each insurer’s reply', 'Sort by what is missing', 'Attach the X-rays for four', 'Write two letters for you to sign'], at: 2 },
      act: { sentence: 'Offer Friday’s 2 empty times to 4 patients who asked for short notice.', facts: { times: 2, patients: 4 }, reaches: '4 patients by text', reversible: true, field: 'Friday', before: '2 gaps', after: 'Offered until 17:00 today' },
    },
    inbox: [
      { id: 'i1', subject: 'approval', title: 'Payment plan for an implant', summary: 'Six parts, no charge. Paid on the day every time so far.', from: { id: 'leo', name: 'Leo Grant' }, refCode: 'V-7716', amount: major(2_600), tone: 'warn', unread: true },
      { id: 'i2', subject: 'exception', title: 'Allergy noted for 14:00', summary: 'D. S. reacts to latex. Room 1 has been set up without it.', from: { id: 'bot', name: 'Desk helper', kind: 'agent' }, refCode: 'V-7714', tone: 'crit', unread: true },
      { id: 'i3', subject: 'update', title: 'New X-ray sensor is in', summary: 'Room 2. Half the dose of the old one.', from: { id: 'sam', name: 'Dr Sam Abara' } },
    ],
    own: () => <Panel title="Back within six months"><TargetProgress label="Patients seen again" actual={412} target={520} elapsed={.72} /></Panel>,
  }),
}
