// origin: siso build, out of three shops we built. A brand's own shop: one maker, few things, large pictures and a story. The sections and their order are data
// (`front.ts`), the colours are a look (`looks.ts`), the things are the rows that are sold (`good.ts`). It draws the same on a server and in a page.
import type { CSSProperties } from 'react'
import { drawn, linked, wayOf, type Section } from './front.ts'
import type { Good } from './good.ts'
import { dress, LOOKS } from './looks.ts'
import { Buy } from './parts/buy.tsx'
import { Bundle, Quiz } from './parts/deal.tsx'
import { Foot, Gate, Note, Top, Went } from './parts/frame.tsx'
import { Beside, Full, Night } from './parts/open.tsx'
import { Outfit } from './parts/outfit.tsx'
import { Range } from './parts/range.tsx'
import { Play, Rewards } from './parts/rewards.tsx'
import { Answers, Banner, Closer, Feature, Last, Letter, Numbers, Press, Proof, Questions, Rooms, Said, Steps, Story, Why } from './parts/tell.tsx'
import { onOf, ShopHere, type Shop } from './shop.ts'

function Draw({ of, good }: { of: Section; good?: Good | undefined }) {
  switch (of.kind) {
    case 'hero': { const way = wayOf(of); return way === 'full' ? <Full of={of} /> : way === 'night' ? <Night of={of} /> : <Beside of={of} /> }
    case 'answers': return <Answers of={of} />
    case 'range': return <Range of={of} />
    case 'rooms': return <Rooms of={of} />
    case 'feature': return <Feature of={of} />
    case 'why': return <Why of={of} />
    case 'steps': return <Steps of={of} />
    case 'proof': return <Proof of={of} />
    case 'numbers': return <Numbers of={of} />
    case 'closer': return <Closer of={of} />
    case 'story': return <Story of={good && !of.title && !of.say ? { ...of, title: good.line ?? '', say: good.words ?? '' } : of} facts={good?.facts ?? []} />
    case 'outfit': return <Outfit of={of} />
    case 'press': return <Press of={of} />
    case 'said': return <Said of={of} />
    case 'bundle': return <Bundle of={of} />
    case 'rewards': return <Rewards of={of} />
    case 'play': return <Play of={of} />
    case 'quiz': return <Quiz of={of} />
    case 'banner': return <Banner of={of} />
    case 'questions': return <Questions of={of} />
    case 'letter': return <Letter of={of} />
    case 'last': return <Last of={of} />
  }
}
/** The whole page: the front of the shop, or one thing of it. */
export function BrandShop({ shop, item }: { shop: Shop; item?: string }) {
  const front = linked(shop.front), on = onOf({ ...shop, front }, item), good = on.good(item), look = LOOKS[front.look] ?? LOOKS.loud, all = drawn(front, good ? 'item' : 'home', good?.id), over = !good && all[0]?.kind === 'hero' && wayOf(all[0]) === 'full' || (!!good && look.id === 'gallery')
  return <ShopHere value={on}><div className="br" data-look={look.id} data-mode={front.mode ?? look.mode} data-over={over || undefined} lang={shop.lang} style={dress(front.look, front.mode, front.accent) as CSSProperties}>
    <Top /><main id="br-main" tabIndex={-1}>{good ? <Buy key={good.id} of={good} way={look.id === 'gallery' ? 'room' : 'beside'} /> : null}{all.map((one) => <Draw key={one.id} of={one} good={good} />)}</main><Foot /><Went /><Note /><Gate /></div></ShopHere>
}
