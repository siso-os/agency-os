// origin: siso build. A made-up scooter rental shop by the sea.
import { KeyRound, Motorbike, ShieldCheck, Wallet, Wrench } from 'lucide-react'
import { SortList } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { Panel } from '../pages/bits.tsx'
import { flow, parts, person, rec } from './rows.ts'

export const rental: Shelved = {
  id: 'rental', name: 'Harbour Scooters', line: 'Scooter rental', look: 'clay', trade: 'rental', ground: 'harbour', lang: 'en', currency: 'GBP', zone: 'Europe/London', mark: <Motorbike style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Rental', many: 'Rentals', add: 'New rental', icon: <KeyRound /> }, buyer: { one: 'Customer', many: 'Customers' },
    stages: [{ id: 'asked', label: 'Asked for', share: 0 }, { id: 'booked', label: 'Booked', tone: 'info', share: .25 }, { id: 'out', label: 'Out now', tone: 'warn', limit: 5, share: .55 }, { id: 'back', label: 'Back, to check', share: .8 }, { id: 'closed', label: 'Closed', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('maya', 'Maya Osei', 'Owner', 'Front desk', 'designer', { about: 'Started with two scooters and a borrowed garage. Still knows every plate by heart.', skills: ['Bookings', 'Insurance', 'Suppliers'], place: 'The quay' }),
      person('tom', 'Tom Ito', 'Mechanic', 'Workshop', 'mechanic', { about: 'If it rattles, he has already heard it.', skills: ['Engines', 'Brakes', 'Electrics'], place: 'Workshop' }),
      person('lena', 'Lena Marsh', 'Handover', 'Front desk', 'driver', { skills: ['Handovers', 'Routes'], place: 'The quay' }),
      person('omar', 'Omar Reid', 'Handover', 'Front desk', 'warehouse lead', { skills: ['Deliveries', 'Photos'], place: 'On the road' }),
      person('ines', 'Ines Duarte', 'Books', 'Office', 'accountant', { skills: ['Deposits', 'Month end'], hours: [10, 16] }),
    ],
    recs: [
      rec('R-1041', 'Vespa 125, three days', 'Harbour Café', 'lena', 'out', 186, -2, { time: '18:00', paid: .5, tag: 'Business' }),
      rec('R-1046', 'Honda PCX, one week', 'Marcus Bell', 'omar', 'out', 329, 0, { time: '14:30', paid: 1 }),
      rec('R-1047', 'Two Vision 110s, weekend', 'Priya Nair', 'lena', 'booked', 148, 0, { time: '16:00', paid: .3 }),
      rec('R-1048', 'Four scooters, team day', 'Oakwood School', 'maya', 'booked', 612, 1, { time: '09:00', paid: .25, tag: 'Group' }),
      rec('R-1049', 'Vespa 125, one day', 'Lucia Marin', 'omar', 'asked', 62, 2),
      rec('R-1043', 'NMAX 155, five days', 'Sam Okafor', 'tom', 'back', 245, -1, { time: '11:00', paid: 1, tag: 'Scratch' }),
      rec('R-1050', 'Electric, two weeks', 'North Pier Hotel', 'maya', 'asked', 780, 3, { tag: 'Business' }),
      rec('R-1051', 'Vision 110, three days', 'Ada Lindqvist', 'lena', 'booked', 111, 3, { time: '10:30', paid: 1 }),
      rec('R-1038', 'Honda PCX, two days', 'Ben Carter', 'omar', 'closed', 94, -5, { paid: 1 }),
      rec('R-1036', 'Vespa 125, weekend', 'Iris Vale', 'lena', 'closed', 124, -7, { paid: 1 }),
      rec('R-1052', 'Two electrics, one day', 'Kite Club', 'tom', 'booked', 136, 5, { time: '08:30', paid: .5, tag: 'Group' }),
    ],
    figures: (desk) => [
      { id: 'out', label: 'Out now', value: `${desk.recs.filter((r) => r.stage === 'out').length + 5}`, icon: <Motorbike />, part: { have: 7, of: 14 }, note: 'of 14 scooters' },
      { id: 'ready', label: 'Ready to go', value: '5', icon: <KeyRound />, part: { have: 5, of: 14 }, note: 'of 14 scooters', tone: 'ok' },
      { id: 'held', label: 'Deposits held', value: desk.short(major(2_450)), icon: <ShieldCheck />, part: { have: 9, of: 11 }, note: 'on 9 of 11 rentals' },
      { id: 'owed', label: 'Still to pay', value: desk.short(major(1_214)), icon: <Wallet />, part: { have: 6, of: 11 }, note: 'on 6 rentals', tone: 'warn' },
    ],
    asks: [
      { id: 'a1', title: 'Give back a £150 deposit in full', kind: 'Refund', amount: major(150), by: 'lena', reason: 'The scratch on R-1043 was there before. The photos from Friday show it.', hoursAgo: 2 },
      { id: 'a2', title: 'Take 15% off for Oakwood School', kind: 'Discount', amount: major(92), by: 'omar', reason: 'Four scooters, and they book every term.', hoursAgo: 5 },
    ],
    agenda: [{ id: 'e1', start: '09:30', end: '10:00', title: 'Service: PCX 07', who: 'Tom', place: 'Workshop' }, { id: 'e2', start: '14:30', end: '15:00', title: 'Marcus Bell brings back R-1046', who: 'Omar', place: 'The quay' }, { id: 'e3', start: '16:00', end: '16:30', title: 'Hand over to Priya Nair', who: 'Lena', place: 'The quay' }],
    takings: { title: 'Takings each day', now: run(41, 14, major(180), major(620), major(9)), before: run(77, 14, major(150), major(520), major(4)) },
    split: { title: 'What people rent', parts: parts([['Vespa 125', 3120], ['Honda PCX', 2240], ['Vision 110', 1460], ['Electric', 1180], ['NMAX 155', 640]]) },
    money: flow('Harbour Scooters', [['Walk-ins', 3400], ['Online', 2900], ['Hotels', 1700], ['Groups', 640]], [['Wages', 2850], ['Fuel and parts', 1760], ['Rent', 1200], ['Insurance', 890], ['Left over', 1940]]),
    accounts: [{ id: 'bank', name: 'Business account', amount: major(18_420), note: 'Ends in 4821' }, { id: 'held', name: 'Deposits held', amount: major(2_450), note: 'Belongs to customers' }, { id: 'till', name: 'Till', amount: major(312), note: 'Counted at 18:00' }],
    goal: { title: 'December takings', need: major(11_000) },
    helper: {
      name: 'Rental helper', hello: 'What do you want to know, Maya?', asks: ['Who is late back?', 'Which scooters need a service?', 'What did hotels bring in?'],
      answer: 'One scooter is late: **R-1041**, a Vespa 125 out to Harbour Café. It was due two days ago at 18:00.\n\nThey have paid half. Two more days at the day rate would add £124. They were late once before, in August, and paid the same day you asked.',
      plan: { title: 'Getting tomorrow ready', steps: ['Read tomorrow’s four handovers', 'Check each scooter’s last service', 'Hold back PCX 07: brakes due', 'Move Oakwood School to PCX 11', 'Write the handover sheets'], at: 3 },
      act: { sentence: 'Send 3 customers a reminder that their scooter is due back tomorrow.', facts: { customers: 3 }, reaches: '3 customers by text', reversible: false, field: 'Reminder', before: 'Not sent', after: 'Tonight at 18:00' },
    },
    inbox: [
      { id: 'i1', subject: 'approval', title: 'Refund for Sam Okafor', summary: 'The scratch was there before. Can I give it all back?', from: { id: 'lena', name: 'Lena Marsh' }, refCode: 'R-1043', amount: major(150), tone: 'warn', unread: true, body: 'I checked the handover photos from Friday. The mark on the left side is already there.' },
      { id: 'i2', subject: 'question', title: 'Can we get two child helmets?', summary: 'Oakwood School is asking for tomorrow morning.', from: { id: 'omar', name: 'Omar Reid' }, refCode: 'R-1048', unread: true },
      { id: 'i3', subject: 'exception', title: 'R-1041 is two days late', summary: 'Harbour Café has not brought the Vespa back.', from: { id: 'bot', name: 'Rental helper', kind: 'agent' }, refCode: 'R-1041', tone: 'crit', unread: true },
      { id: 'i4', subject: 'update', title: 'PCX 07 is back on the road', summary: 'New front pads. Tested on the hill.', from: { id: 'tom', name: 'Tom Ito' } },
    ],
    own: (desk) => <Panel title="Service next"><SortList numbered onSort={() => desk.say('New order kept')} rows={[{ id: 's1', title: 'PCX 07', line: 'Brakes, 6,200 km', icon: <Wrench />, mark: { text: 'Overdue', tone: 'crit' } }, { id: 's2', title: 'Vespa 03', line: 'Scratch, left side', icon: <Wrench />, mark: { text: 'Today', tone: 'warn' } }, { id: 's3', title: 'NMAX 02', line: 'Oil, 3,000 km', icon: <Wrench />, mark: { text: 'Friday', tone: 'quiet' } }]} /></Panel>,
  }),
}
