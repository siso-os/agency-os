// origin: siso build. A made-up recording studio.
import { Headphones, Mic, Music, Radio, Wallet } from 'lucide-react'
import { GROUNDS, Stories } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { picture } from '../desk.tsx'
import { Panel } from '../pages/bits.tsx'
import { flow, parts, person, rec } from './rows.ts'

const ground = (name: string) => GROUNDS.find((one) => one.name === name)?.url
export const studio: Shelved = {
  id: 'studio', name: 'Northlight Sound', line: 'Recording studio', look: 'plum', trade: 'studio', ground: 'sound studio', lang: 'en', currency: 'EUR', zone: 'Europe/Berlin', mark: <Headphones style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Session', many: 'Sessions', add: 'Book a session', icon: <Mic /> }, buyer: { one: 'Artist', many: 'Artists' },
    stages: [{ id: 'asked', label: 'Asked for', share: 0 }, { id: 'booked', label: 'Booked', tone: 'info', share: .25 }, { id: 'recording', label: 'Recording', tone: 'warn', limit: 3, share: .5 }, { id: 'mixing', label: 'Mixing', share: .75 }, { id: 'delivered', label: 'Delivered', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('kai', 'Kai Brandt', 'Studio lead', 'Studio', 'sound engineer', { about: 'Built the live room from an old cinema. Records everything twice.', skills: ['Drums', 'Tape', 'Mixing'], hours: [11, 22], place: 'Room A' }),
      person('noor', 'Noor Haddad', 'Engineer', 'Studio', 'designer', { skills: ['Voice', 'Editing'], hours: [10, 19], place: 'Room B' }),
      person('felix', 'Felix Aho', 'Engineer', 'Studio', 'driver', { skills: ['Live sound', 'Repairs'], hours: [12, 22] }),
      person('mina', 'Mina Sol', 'Bookings', 'Office', 'florist', { skills: ['Artists', 'Contracts'], hours: [9, 17] }),
    ],
    recs: [
      rec('S-318', 'Album, day four of six', 'The Low Tide', 'kai', 'recording', 5_400, 0, { time: '12:00', ends: '20:00', paid: .5, tag: 'Room A', picture: ground('sound studio') }),
      rec('S-321', 'Single, voice and strings', 'Aya Moreau', 'noor', 'recording', 1_250, 0, { time: '14:00', ends: '18:00', paid: 1, tag: 'Room B' }),
      rec('S-316', 'Mix, five songs', 'Paper Harbour', 'kai', 'mixing', 2_100, -1, { paid: .5, tag: 'Room A' }),
      rec('S-322', 'Podcast, eight episodes', 'Field Notes', 'noor', 'booked', 1_920, 1, { time: '10:00', ends: '13:00', paid: .25, picture: ground('fields and river') }),
      rec('S-323', 'Demo day', 'Sorrel', 'felix', 'booked', 640, 2, { time: '11:00', ends: '17:00' }),
      rec('S-324', 'Film score, twelve players', 'Halden Pictures', 'kai', 'asked', 9_800, 9, { tag: 'Big one', picture: ground('mountain road') }),
      rec('S-325', 'Voice over, two languages', 'Museum of Tides', 'noor', 'asked', 720, 4),
      rec('S-311', 'Live session, filmed', 'Juno Park', 'felix', 'delivered', 1_480, -6, { paid: 1 }),
      rec('S-309', 'Mastering, EP', 'Glass Animals Club', 'kai', 'delivered', 560, -9, { paid: 1 }),
    ],
    figures: (desk) => [
      { id: 'rooms', label: 'Rooms in use', value: '2', icon: <Radio />, part: { have: 2, of: 3 }, note: 'of 3 rooms' },
      { id: 'hours', label: 'Hours booked', value: '61', icon: <Mic />, part: { have: 61, of: 84 }, note: 'of 84 this week' },
      { id: 'mixes', label: 'Mixes to send', value: '3', icon: <Music />, part: { have: 3, of: 5 }, note: '2 already heard', tone: 'warn' },
      { id: 'owed', label: 'Still to come', value: desk.short(major(6_190)), icon: <Wallet />, part: { have: 5, of: 9 }, note: 'on 5 sessions' },
    ],
    asks: [{ id: 'a1', title: 'Hold Room A for five days in January', kind: 'Hold', amount: major(9_800), by: 'mina', reason: 'Halden Pictures want twelve players at once. It blocks two smaller bookings.', hoursAgo: 2 }],
    agenda: [{ id: 'e1', start: '11:00', end: '12:00', title: 'Tune the piano', place: 'Room A' }, { id: 'e2', start: '12:00', end: '20:00', title: 'The Low Tide, day four', who: 'Kai', place: 'Room A' }, { id: 'e3', start: '14:00', end: '18:00', title: 'Aya Moreau', who: 'Noor', place: 'Room B' }],
    takings: { title: 'Earned each day', now: run(8, 14, major(420), major(1_900), major(18)), before: run(52, 14, major(380), major(1_600), major(6)) },
    split: { title: 'Where the hours go', parts: parts([['Albums', 12_400], ['Mixing', 6_800], ['Podcasts', 4_200], ['Film', 3_900], ['Demos', 1_700]]) },
    money: flow('Northlight Sound', [['Recording', 14_800], ['Mixing', 6_800], ['Podcasts', 4_200], ['Hire', 1_600]], [['Wages', 11_900], ['Rent', 4_200], ['Gear', 3_100], ['Players', 2_400], ['Left over', 5_800]]),
    accounts: [{ id: 'bank', name: 'Business account', amount: major(31_860), note: 'Ends in 7702' }, { id: 'gear', name: 'Saving for a desk', amount: major(12_400), note: 'Goal: 20,000' }],
    goal: { title: 'December earnings', need: major(24_000) },
    helper: {
      name: 'Studio helper', hello: 'Which session shall we talk about?', asks: ['When is Room A free?', 'What have we not sent yet?', 'Write to The Low Tide'],
      answer: 'Room A is free on **Sunday** and again from the 2nd.\n\nIf Halden Pictures takes it from the 5th, Paper Harbour’s last mix day needs to move to Room B. The desk there has the same recall sheet, so nothing would sound different.',
      plan: { title: 'Sending three mixes', steps: ['Print Paper Harbour, five songs', 'Check loudness against the brief', 'Write the notes for each song', 'Upload to their private page'], at: 1 },
      act: { sentence: 'Send 5 songs to Paper Harbour for a last listen.', facts: { songs: 5 }, reaches: '4 people by email', reversible: true, field: 'S-316', before: 'Only you can hear them', after: 'Open to the band for 14 days' },
    },
    inbox: [
      { id: 'i1', subject: 'question', title: 'Can we bring a harp?', summary: 'It needs forty minutes to settle after the van.', from: { id: 'aya', name: 'Aya Moreau' }, refCode: 'S-321', unread: true },
      { id: 'i2', subject: 'approval', title: 'Hold Room A for five days', summary: 'Halden Pictures needs an answer by Friday.', from: { id: 'mina', name: 'Mina Sol' }, refCode: 'S-324', amount: major(9_800), tone: 'warn', unread: true },
      { id: 'i3', subject: 'update', title: 'Tape machine is fixed', summary: 'New belt. Speed is true again.', from: { id: 'felix', name: 'Felix Aho' } },
    ],
    own: () => <Panel title="From the rooms"><Stories stories={[
      { id: 'low', name: 'The Low Tide', photo: picture('driver'), when: 'Day four', pages: [{ id: 'l1', picture: ground('sound studio'), title: 'Strings today', text: 'Eleven takes, and the ninth one is it.' }, { id: 'l2', picture: ground('rainy city'), title: 'Late one', text: 'They stayed until two.' }] },
      { id: 'aya', name: 'Aya Moreau', photo: picture('nurse'), when: 'Room B', pages: [{ id: 'a1', picture: ground('folded cloth'), title: 'First voice', text: 'One microphone, no headphones.' }] },
      { id: 'halden', name: 'Halden', photo: picture('lawyer'), when: 'January', seen: true, pages: [{ id: 'h1', picture: ground('mountain road'), title: 'Twelve players', text: 'The score needs the big room.' }] },
    ]} /></Panel>,
  }),
}
