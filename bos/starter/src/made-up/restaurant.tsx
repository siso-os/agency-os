// origin: siso build. A made-up neighbourhood restaurant.
import { CalendarDays, ChefHat, Leaf, Utensils, Users, Wallet } from 'lucide-react'
import { ListCard } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { flow, parts, person, rec } from './rows.ts'

export const restaurant: Shelved = {
  id: 'restaurant', name: 'Saltwater Kitchen', line: 'Restaurant', look: 'claret', trade: 'restaurant', ground: 'kitchen pass', lang: 'en', currency: 'GBP', zone: 'Europe/London', mark: <ChefHat style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Booking', many: 'Bookings', add: 'New booking', icon: <Utensils /> }, buyer: { one: 'Guest', many: 'Guests' },
    stages: [{ id: 'asked', label: 'Asked', share: 0 }, { id: 'confirmed', label: 'Confirmed', tone: 'info', share: .3 }, { id: 'seated', label: 'Seated', tone: 'warn', limit: 4, share: .65 }, { id: 'paid', label: 'Paid', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('elio', 'Elio Conti', 'Chef and owner', 'Kitchen', 'chef', { about: 'Cooks what the boats bring in. Changes the menu every Thursday.', skills: ['Menus', 'Suppliers', 'Pastry'], hours: [11, 23], place: 'Kitchen' }),
      person('nadia', 'Nadia Rahman', 'Front of house', 'Dining room', 'florist', { about: 'Remembers where you sat last time.', skills: ['Bookings', 'Wine', 'Events'], hours: [15, 23] }),
      person('jude', 'Jude Harper', 'Sous chef', 'Kitchen', 'warehouse lead', { skills: ['Fish', 'Sauces'], hours: [11, 22] }),
      person('wren', 'Wren Adler', 'Waiter', 'Dining room', 'designer', { skills: ['Allergies', 'Cocktails'], hours: [16, 23] }),
      person('paul', 'Paul Mbeki', 'Books', 'Office', 'accountant', { hours: [9, 14] }),
    ],
    recs: [
      rec('B-2208', 'Table for two, window', 'Hana Suzuki', 'nadia', 'confirmed', 96, 0, { time: '18:30', tag: 'Birthday' }),
      rec('B-2209', 'Table for six', 'The Marlow family', 'nadia', 'confirmed', 284, 0, { time: '19:00', tag: 'Nut allergy' }),
      rec('B-2210', 'Chef’s counter, four', 'Grant and friends', 'elio', 'confirmed', 340, 0, { time: '20:00', paid: .5 }),
      rec('B-2205', 'Lunch for three', 'Studio Fern', 'wren', 'seated', 118, 0, { time: '13:00' }),
      rec('B-2206', 'Table for two', 'Ola Berg', 'wren', 'seated', 74, 0, { time: '13:30' }),
      rec('B-2212', 'Private room, twenty', 'Kestrel Partners', 'nadia', 'asked', 1_450, 6, { time: '19:00', tag: 'Set menu' }),
      rec('B-2213', 'Table for four', 'Amir Haddad', 'nadia', 'asked', 160, 2, { time: '20:30' }),
      rec('B-2214', 'New Year’s Eve, eight', 'Rosa Klein', 'elio', 'confirmed', 720, 8, { time: '21:00', paid: 1 }),
      rec('B-2199', 'Table for five', 'Joan Pike', 'wren', 'paid', 212, -1, { paid: 1 }),
      rec('B-2198', 'Tasting menu, two', 'Leo Ferrand', 'elio', 'paid', 190, -1, { paid: 1 }),
      rec('B-2201', 'Lunch for four', 'Bright & Co', 'wren', 'paid', 148, -2, { paid: 1 }),
    ],
    figures: (desk) => [
      { id: 'tonight', label: 'Covers tonight', value: '42', icon: <Users />, part: { have: 42, of: 56 }, note: 'of 56 seats' },
      { id: 'taken', label: 'Taken today', value: desk.short(major(1_860)), icon: <Wallet />, part: { have: 62, of: 100 }, note: '62% of a usual Wednesday' },
      { id: 'food', label: 'Food cost', value: '28%', icon: <Leaf />, part: { have: 28, of: 32 }, note: 'keep under 32%', tone: 'ok' },
      { id: 'week', label: 'Booked this week', value: '186', icon: <CalendarDays />, part: { have: 186, of: 260 }, note: 'of 260 seats' },
    ],
    asks: [
      { id: 'a1', title: 'Order 12 kg of turbot for New Year’s Eve', kind: 'Order', amount: major(408), by: 'jude', reason: 'The boat needs an answer by five. We sold out last year.', hoursAgo: 1 },
      { id: 'a2', title: 'Private room at £1,450 for twenty', kind: 'Quote', amount: major(1_450), by: 'nadia', reason: 'Kestrel Partners want the set menu and a corkage waiver.', hoursAgo: 4 },
    ],
    agenda: [{ id: 'e1', start: '10:00', end: '10:30', title: 'Fish delivery', who: 'Jude', place: 'Back door' }, { id: 'e2', start: '16:30', end: '17:00', title: 'Tasting: new menu', who: 'Everyone', place: 'Kitchen' }, { id: 'e3', start: '18:30', end: '22:30', title: 'Dinner service', who: '42 covers' }],
    takings: { title: 'Takings each day', now: run(23, 14, major(980), major(3_400), major(24)), before: run(65, 14, major(900), major(3_000), major(12)) },
    split: { title: 'What people order', parts: parts([['Mains', 14_200], ['Wine', 8_900], ['Starters', 6_100], ['Puddings', 3_400], ['Drinks', 2_700]]) },
    money: flow('Saltwater Kitchen', [['Dinner', 19_800], ['Lunch', 8_200], ['Events', 4_600], ['Gift cards', 1_100]], [['Food and drink', 9_700], ['Wages', 12_900], ['Rent', 3_600], ['Bills', 1_900], ['Left over', 5_600]]),
    accounts: [{ id: 'bank', name: 'Business account', amount: major(42_310), note: 'Ends in 0917' }, { id: 'cards', name: 'Card takings', amount: major(3_208), note: 'Arrive tomorrow' }, { id: 'till', name: 'Till', amount: major(486), note: 'Counted at 16:00' }],
    goal: { title: 'December takings', need: major(58_000) },
    helper: {
      name: 'Kitchen helper', hello: 'What’s on your mind, chef?', asks: ['What will run out tonight?', 'Who has an allergy?', 'How was last Wednesday?'],
      answer: 'At tonight’s 42 covers the **monkfish** runs out around 20:15: nine portions left, and it sells one every eleven minutes on a Wednesday.\n\nThe Marlow table at 19:00 has a **nut allergy**. Two of tonight’s specials have hazelnut.',
      plan: { title: 'Planning New Year’s Eve', steps: ['Read last year’s orders', 'Count tonight’s stock', 'Write the shopping list', 'Ask three suppliers for a price', 'Bring you the best one'], at: 3 },
      act: { sentence: 'Move 2 bookings by 15 minutes so the pass never has more than 5 tables at once.', facts: { bookings: 2, minutes: 15, tables: 5 }, reaches: '2 guests by text', reversible: true, field: 'B-2210', before: '20:00', after: '20:15' },
    },
    inbox: [
      { id: 'i1', subject: 'order', title: 'Turbot for New Year’s Eve', summary: '12 kg, landed that morning. They need a yes by five.', from: { id: 'jude', name: 'Jude Harper' }, amount: major(408), tone: 'warn', unread: true },
      { id: 'i2', subject: 'question', title: 'Can we do a vegan set menu?', summary: 'Three of Kestrel’s twenty are vegan.', from: { id: 'nadia', name: 'Nadia Rahman' }, refCode: 'B-2212', unread: true },
      { id: 'i3', subject: 'exception', title: 'Walk-in fridge is at 7°C', summary: 'It has been warming for forty minutes.', from: { id: 'bot', name: 'Kitchen helper', kind: 'agent' }, tone: 'crit', unread: true },
      { id: 'i4', subject: 'update', title: 'Five stars from Joan Pike', summary: '“The best evening we have had all year.”', from: { id: 'wren', name: 'Wren Adler' } },
    ],
    own: () => <ListCard title="Running low" show={4} rows={[{ id: 'l1', title: 'Monkfish', line: '9 portions', icon: <Leaf />, mark: { text: 'Out by 20:15', tone: 'crit' } }, { id: 'l2', title: 'Samphire', line: '400 g', icon: <Leaf />, mark: { text: 'Order today', tone: 'warn' } }, { id: 'l3', title: 'Muscadet', line: '5 bottles', icon: <Leaf />, mark: { text: 'Friday', tone: 'quiet' } }]} />,
  }),
}
