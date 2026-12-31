// origin: siso build. A made-up plant nursery and flower shop.
import { Droplet, Leaf, ShoppingBag, Sprout, Wallet } from 'lucide-react'
import { GROUNDS, NewsCard } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { flow, parts, person, rec } from './rows.ts'

export const nursery: Shelved = {
  id: 'nursery', name: 'Fern & Field', line: 'Plants and flowers', look: 'moss', trade: 'nursery', ground: 'plant nursery', lang: 'en', currency: 'GBP', zone: 'Europe/London', mark: <Sprout style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Order', many: 'Orders', add: 'New order', icon: <ShoppingBag /> }, buyer: { one: 'Customer', many: 'Customers' },
    stages: [{ id: 'new', label: 'New', tone: 'info', share: 0 }, { id: 'making', label: 'Being made', tone: 'warn', limit: 4, share: .4 }, { id: 'ready', label: 'Ready', share: .75 }, { id: 'gone', label: 'Collected', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('willa', 'Willa Green', 'Owner', 'Shop', 'florist', { about: 'Grows most of what she sells. Talks to all of it.', skills: ['Weddings', 'Growing', 'Buying'], hours: [7, 17], place: 'Glasshouse' }),
      person('ned', 'Ned Fox', 'Grower', 'Glasshouse', 'driver', { skills: ['Seedlings', 'Ferns'], hours: [6, 14], place: 'Glasshouse' }),
      person('isla', 'Isla Byrne', 'Florist', 'Shop', 'nurse', { skills: ['Bouquets', 'Wreaths'], hours: [8, 17], place: 'Bench' }),
      person('raj', 'Raj Patel', 'Deliveries', 'Shop', 'warehouse lead', { hours: [8, 16] }),
    ],
    recs: [
      rec('O-871', 'Winter wedding, ten tables', 'Clara and Finn', 'willa', 'making', 1_840, 2, { paid: .5, tag: 'Wedding', picture: GROUNDS.find((g) => g.name === 'plant nursery')?.url }),
      rec('O-874', 'Six door wreaths', 'Hotel Aldine', 'isla', 'making', 270, 0, { time: '12:00', paid: 1, tag: 'Business' }),
      rec('O-875', 'Hand-tied, white', 'Moira Kent', 'isla', 'ready', 48, 0, { time: '15:00', paid: 1 }),
      rec('O-876', 'Two olive trees', 'Saltwater Kitchen', 'raj', 'ready', 320, 0, { time: '16:30', paid: .5 }),
      rec('O-877', 'Office plants, monthly', 'Studio Fern', 'ned', 'new', 145, 1, { tag: 'Monthly' }),
      rec('O-878', 'Sympathy, by ten', 'Private', 'isla', 'new', 75, 1, { time: '10:00', paid: 1 }),
      rec('O-870', 'Garden plan, spring', 'The Okafor garden', 'willa', 'new', 2_300, 4, { tag: 'Garden' }),
      rec('O-869', 'Fern wall, repair', 'North Pier Hotel', 'ned', 'making', 410, -1, { paid: .3 }),
      rec('O-862', 'Poinsettias, forty', 'Oakwood School', 'raj', 'gone', 360, -2, { paid: 1 }),
      rec('O-860', 'Bridal test', 'Clara and Finn', 'isla', 'gone', 65, -3, { paid: 1 }),
    ],
    figures: (desk) => [
      { id: 'today', label: 'Orders today', value: '14', icon: <ShoppingBag />, part: { have: 9, of: 14 }, note: '9 of 14 made' },
      { id: 'taken', label: 'Taken today', value: desk.short(major(1_128)), icon: <Wallet />, part: { have: 74, of: 100 }, note: '74% of a usual Wednesday' },
      { id: 'water', label: 'Beds to water', value: '3', icon: <Droplet />, part: { have: 9, of: 12 }, note: '9 of 12 done', tone: 'warn' },
      { id: 'stock', label: 'In flower', value: '61', icon: <Leaf />, part: { have: 61, of: 88 }, note: 'of 88 kinds', tone: 'ok' },
    ],
    asks: [{ id: 'a1', title: 'Buy 400 white ranunculus', kind: 'Order', amount: major(220), by: 'isla', reason: 'For Clara and Finn. The grower has them until noon.', hoursAgo: 1 }],
    agenda: [{ id: 'e1', start: '07:00', end: '07:45', title: 'Flower market', who: 'Willa' }, { id: 'e2', start: '12:00', end: '12:30', title: 'Wreaths to Hotel Aldine', who: 'Raj' }, { id: 'e3', start: '15:30', end: '16:30', title: 'Wedding table, first look', who: 'Isla', place: 'Bench' }],
    takings: { title: 'Takings each day', now: run(14, 14, major(520), major(1_900), major(22)), before: run(71, 14, major(480), major(1_500), major(8)) },
    split: { title: 'What we sell', parts: parts([['Bouquets', 9_800], ['House plants', 7_400], ['Weddings', 6_200], ['Wreaths', 3_900], ['Garden plans', 3_100]]) },
    money: flow('Fern & Field', [['Shop', 16_200], ['Weddings', 6_200], ['Online', 5_100], ['Offices', 2_900]], [['Flowers and plants', 9_300], ['Wages', 10_400], ['Glasshouse', 3_100], ['Rent', 2_200], ['Left over', 5_400]]),
    accounts: [{ id: 'bank', name: 'Business account', amount: major(27_640), note: 'Ends in 2264' }, { id: 'wed', name: 'Wedding deposits', amount: major(3_900), note: '6 weddings' }],
    goal: { title: 'December takings', need: major(32_000) },
    helper: {
      name: 'Shop helper', hello: 'What’s growing, Willa?', asks: ['What sells out before Friday?', 'What needs water?', 'Plan the wedding order'],
      answer: 'White roses and eucalyptus run out on **Thursday** if today is anything to go by.\n\nThe wedding on Friday needs both. I would put 60 roses and 12 bunches of eucalyptus aside this afternoon.',
      plan: { title: 'Winter wedding, ten tables', steps: ['Count stems for each table', 'Check what we grow ourselves', 'Price the rest with two growers', 'Lay out Thursday’s work'], at: 2 },
      act: { sentence: 'Put 60 white roses aside for Friday’s wedding.', facts: { roses: 60 }, reaches: 'The shop’s stock', reversible: true, field: 'White roses for sale', before: '84', after: '24' },
    },
    inbox: [
      { id: 'i1', subject: 'approval', title: '400 white ranunculus', summary: 'The grower has them until noon.', from: { id: 'isla', name: 'Isla Byrne' }, amount: major(220), tone: 'warn', unread: true, refCode: 'O-871' },
      { id: 'i2', subject: 'question', title: 'Could the arch be asymmetric?', summary: 'Clara sent three pictures she likes.', from: { id: 'clara', name: 'Clara' }, refCode: 'O-871', unread: true },
      { id: 'i3', subject: 'update', title: 'The ferns have taken', summary: 'New fronds on all but two.', from: { id: 'ned', name: 'Ned Fox' }, refCode: 'O-869' },
    ],
    own: (desk) => <NewsCard title="Hellebores are early this year" lead="Bed six opened ten days ahead. Enough for the front window by Saturday." picture={GROUNDS.find((g) => g.name === 'plant nursery')?.url} tag="From the glasshouse" minutes={2} by="Ned Fox" photo={desk.photo('ned')} date="Today" unread onOpen={() => desk.say('Hellebores are early this year')} />,
  }),
}
