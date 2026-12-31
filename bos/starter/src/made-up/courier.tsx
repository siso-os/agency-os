// origin: siso build. A made-up city courier.
import { Navigation, Package, Phone, Timer, Truck, Wallet } from 'lucide-react'
import { Arrival } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { picture } from '../desk.tsx'
import { flow, parts, person, rec } from './rows.ts'

export const courier: Shelved = {
  id: 'courier', name: 'Swiftlane', line: 'City courier', look: 'sky', trade: 'logistics', ground: 'rainy city', lang: 'en', currency: 'USD', zone: 'America/Los_Angeles', mark: <Truck style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Delivery', many: 'Deliveries', add: 'New delivery', icon: <Package /> }, buyer: { one: 'Customer', many: 'Customers' },
    stages: [{ id: 'new', label: 'To collect', tone: 'info', share: .1 }, { id: 'van', label: 'In the van', share: .4 }, { id: 'road', label: 'On its way', tone: 'warn', limit: 4, share: .7 }, { id: 'there', label: 'Delivered', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('grace', 'Grace Lowe', 'Dispatch lead', 'Dispatch', 'warehouse lead', { about: 'Runs eleven vans from one screen and a radio.', skills: ['Routes', 'Contracts'], hours: [6, 15], place: 'Depot' }),
      person('andre', 'Andre Silva', 'Driver', 'Vans', 'driver', { skills: ['Downtown', 'Fragile'], hours: [7, 16], place: 'Van 4' }),
      person('bea', 'Bea Novak', 'Driver', 'Vans', 'mechanic', { skills: ['Refrigerated', 'Night runs'], hours: [12, 21], place: 'Van 9' }),
      person('cole', 'Cole Hayes', 'Driver', 'Vans', 'sound engineer', { hours: [7, 16], place: 'Van 2' }),
      person('yuki', 'Yuki Tan', 'Customer care', 'Dispatch', 'designer', { skills: ['Claims', 'Calls'], hours: [8, 17] }),
    ],
    recs: [
      rec('D-55210', 'Twelve boxes, fragile', 'Atlas Glassworks', 'andre', 'road', 184, 0, { time: '10:40', paid: 1, tag: 'Fragile' }),
      rec('D-55214', 'Cold, two crates', 'Pine Street Pharmacy', 'bea', 'road', 96, 0, { time: '11:15', paid: 1, tag: 'Under 8°C' }),
      rec('D-55216', 'Documents, sign for', 'Finch & Marlowe', 'cole', 'van', 28, 0, { time: '12:30' }),
      rec('D-55217', 'Sofa, two people', 'June Whitlock', 'andre', 'van', 140, 0, { time: '14:00', paid: 1 }),
      rec('D-55205', 'Pallet of tiles', 'Marble & Main', 'cole', 'road', 260, -1, { time: '09:00', tag: 'Late' }),
      rec('D-55220', 'Forty parcels, return', 'Loom & Thread', 'bea', 'new', 312, 1, { time: '08:00', tag: 'Weekly' }),
      rec('D-55221', 'Event signs', 'Harbor Arts Fair', 'andre', 'new', 88, 1, { time: '07:30' }),
      rec('D-55222', 'Cake, five tiers', 'Sugar Row', 'bea', 'new', 120, 2, { time: '13:00', tag: 'Fragile' }),
      rec('D-55198', 'Nine boxes', 'Page & Spine Books', 'cole', 'there', 72, -1, { paid: 1 }),
      rec('D-55196', 'Laptop, sign for', 'Quillmere Analytics', 'andre', 'there', 34, -1, { paid: 1 }),
    ],
    figures: (desk) => [
      { id: 'road', label: 'On the road', value: '9', icon: <Truck />, part: { have: 9, of: 11 }, note: 'of 11 vans' },
      { id: 'time', label: 'On time', value: '96%', icon: <Timer />, part: { have: 96, of: 100 }, note: '214 of 223 today', tone: 'ok' },
      { id: 'left', label: 'Still to deliver', value: '84', icon: <Package />, part: { have: 139, of: 223 }, note: '139 done' },
      { id: 'owed', label: 'To invoice', value: desk.short(major(7_940)), icon: <Wallet />, part: { have: 6, of: 14 }, note: '6 customers', tone: 'warn' },
    ],
    asks: [{ id: 'a1', title: 'Pay Marble & Main for one broken tile box', kind: 'Claim', amount: major(64), by: 'yuki', reason: 'The photo at the door shows the corner crushed. They sent the invoice.', hoursAgo: 1 }, { id: 'a2', title: 'Two hours of overtime for Bea', kind: 'Overtime', amount: major(58), by: 'bea', reason: 'The bridge was shut and the pharmacy could not wait.', hoursAgo: 14 }],
    agenda: [{ id: 'e1', start: '06:30', end: '07:00', title: 'Load the vans', who: 'Everyone', place: 'Depot' }, { id: 'e2', start: '11:15', end: '11:45', title: 'Pharmacy, sign and check cold', who: 'Bea', place: 'Pine Street' }, { id: 'e3', start: '15:00', end: '15:30', title: 'Tomorrow’s routes', who: 'Grace' }],
    takings: { title: 'Earned each day', now: run(63, 14, major(1_900), major(4_300), major(42)), before: run(28, 14, major(1_700), major(3_900), major(14)) },
    split: { title: 'Who sends most', parts: parts([['Shops', 21_000], ['Offices', 9_400], ['Pharmacies', 8_100], ['Homes', 6_300], ['Events', 2_900]]) },
    money: flow('Swiftlane', [['Contracts', 28_000], ['One-off', 12_400], ['Express', 7_300]], [['Drivers', 21_600], ['Fuel', 6_900], ['Vans', 5_200], ['Depot', 3_400], ['Left over', 10_600]]),
    accounts: [{ id: 'bank', name: 'Business account', amount: major(63_900), note: 'Ends in 1145' }, { id: 'fuel', name: 'Fuel cards', amount: major(2_180), note: '11 cards' }],
    goal: { title: 'Earned this month', need: major(62_000) },
    helper: {
      name: 'Route helper', hello: 'Where shall we send them, Grace?', asks: ['Which vans will be late?', 'Replan around the bridge', 'Who can take a sofa?'],
      answer: 'Van 9 will reach Pine Street at **11:32**, seventeen minutes late: the bridge is down to one lane.\n\nVan 4 is nine minutes away with room for two crates and a working fridge. Swapping them puts both stops back on time.',
      plan: { title: 'Planning tomorrow’s 212 stops', steps: ['Read every address', 'Put cold goods first', 'Split them over 11 vans', 'Try 40 orders of stops', 'Show you the best two'], at: 3 },
      act: { sentence: 'Swap 1 stop between van 9 and van 4 so both arrive on time.', facts: { stop: 1, vans: [9, 4] }, reaches: '2 drivers on their phones', reversible: true, field: 'D-55214', before: 'Van 9, 11:32', after: 'Van 4, 11:09' },
    },
    inbox: [
      { id: 'i1', subject: 'exception', title: 'Van 9 will be 17 minutes late', summary: 'The bridge is down to one lane.', from: { id: 'bot', name: 'Route helper', kind: 'agent' }, refCode: 'D-55214', tone: 'crit', unread: true },
      { id: 'i2', subject: 'approval', title: 'Claim from Marble & Main', summary: 'One box of tiles, crushed at the corner.', from: { id: 'yuki', name: 'Yuki Tan' }, amount: major(64), tone: 'warn', unread: true, refCode: 'D-55205' },
      { id: 'i3', subject: 'question', title: 'Can you come after six?', summary: 'June Whitlock works until half past five.', from: { id: 'june', name: 'June Whitlock' }, refCode: 'D-55217' },
    ],
    own: (desk) => <Arrival title="Cold crates, Pine Street" left={new Date(Date.now() - 22 * 60_000)} due={new Date(Date.now() + 11 * 60_000)} promised={new Date(Date.now() + 14 * 60_000)} timeZone={desk.b.zone} from="Depot" to="Pine Street Pharmacy" stops={[{ id: 's1', label: 'Depot', done: true }, { id: 's2', label: 'Atlas', done: true }, { id: 's3', label: 'Pharmacy' }]}
      who={{ name: 'Bea Novak', photo: picture('mechanic'), line: 'Van 9' }} icon={<Truck />} actions={[{ id: 'call', label: 'Call Bea', icon: <Phone />, onPick: () => desk.say('Calling Bea Novak') }, { id: 'map', label: 'Open the map', icon: <Navigation />, onPick: () => desk.say('Opening the map') }]} />,
  }),
}
