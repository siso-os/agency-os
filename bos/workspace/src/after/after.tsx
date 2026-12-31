// origin: siso build. What happens after the goods are gone: what came back broken, who goes to whom, and the care that is due. The address says
// where one is: after/claim/<claim>, after/new/<piece|order|who>/<id>, after/visits, after/visit/<visit>, after/go/<claim|order|care|who>/<id>, after/care, after/piece/<piece>, after/site.
import { useState } from 'react'
import { CalendarPlus, Camera, Plus, Settings2 } from 'lucide-react'
import { MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { CareList } from './care.tsx'
import { Claims } from './claims.tsx'
import { ClaimPage } from './claim.tsx'
import { NewClaim } from './new-claim.tsx'
import { NewVisit } from './new-visit.tsx'
import { PiecePage } from './piece.tsx'
import { ReturnsList } from './returns-list.tsx'
import { titleOfClaim, useT } from './say.ts'
import { Rules } from './rules.tsx'
import { SiteRules } from './site-rules.tsx'
import { useSiteT } from './site-say.ts'
import { useSites } from './site-use.ts'
import { VisitPage } from './visit.tsx'
import { Visits } from './visits.tsx'
import { useAfter, useUnsent } from './use.ts'
import '../base/frame.css'
import '../deliver/deliver.css'
import './after.css'

type Tab = 'claims' | 'visits' | 'care' | 'returns'
export default function AfterSale({ path: [at, of, id] }: { path: string[] }) { useUnsent(); return at === 'visit' && of ? <VisitPage key={of} id={of} /> : at === 'piece' && of ? <PiecePage key={of} id={of} /> : <Desk at={at} of={of} id={id} /> }
function Desk({ at, of, id }: { at?: string; of?: string; id?: string }) {
  const box = useBox(), t = useT(), site = useSiteT(), { looks } = useSites(), all = useAfter(), [from, setFrom] = useState<Tab>('claims'), tab: Tab = at === 'visits' || at === 'go' ? 'visits' : at === 'care' ? 'care' : at === 'returns' ? 'returns' : at === 'rules' || at === 'site' ? from : 'claims'
  if (tab !== from) setFrom(tab)
  const opens = (at === 'claim' && of) || at === 'new' || at === 'go' || at === 'rules' || at === 'site' ? { at, of, id } : undefined, [shown, setShown] = useState(opens), home = () => (tab === 'claims' ? go('after') : go('after', tab))
  if (opens && (opens.at !== shown?.at || opens.of !== shown?.of || opens.id !== shown?.id)) setShown(opens)
  const claim = shown?.at === 'claim' ? box.one('claim', shown.of) : undefined, title = claim?.requested ? `#${claim.number}` : claim ? titleOfClaim(claim) : shown?.at === 'go' ? t.newVisit : shown?.at === 'rules' ? t.shelf : shown?.at === 'site' ? site.title : t.newClaim
  return (
    <div className="ws-sheet ws-work ws-dlv">
      <Head title={t.title}>
        {tab === 'care' ? null : <Do icon={tab === 'visits' ? <CalendarPlus aria-hidden="true" /> : <Plus aria-hidden="true" />} label={tab === 'visits' ? t.newVisit : t.newClaim} onClick={() => go('after', tab === 'visits' ? 'go' : 'new')} />}
        <MoreMenu label={t.more} items={[tab !== 'visits' && { id: 'visit', label: t.newVisit, icon: <CalendarPlus aria-hidden="true" />, onSelect: () => go('after', 'go') }, tab !== 'claims' && { id: 'claim', label: t.newClaim, icon: <Plus aria-hidden="true" />, onSelect: () => go('after', 'new') }, { id: 'site', label: site.title, icon: <Camera aria-hidden="true" />, ...(looks ? { count: looks } : {}), onSelect: () => go('after', 'site') }, { id: 'rules', label: t.shelf, icon: <Settings2 aria-hidden="true" />, onSelect: () => go('after', 'rules') }]} />
      </Head>
      <Tabs label={t.title} value={tab} onValueChange={(to) => (to === 'claims' ? go('after') : go('after', to))} items={[{ value: 'claims', label: t.claims, count: all.waits.claims || undefined }, { value: 'returns', label: t.returnsTab, count: all.waits.returns || undefined }, { value: 'visits', label: t.visits, count: all.waits.visits || undefined }, { value: 'care', label: t.care, count: all.due.length || undefined }]}>
        <TabPanel value="claims"><Claims all={all} /></TabPanel>
        <TabPanel value="returns"><ReturnsList all={all} /></TabPanel>
        <TabPanel value="visits"><Visits all={all} /></TabPanel>
        <TabPanel value="care"><CareList all={all} /></TabPanel>
      </Tabs>
      <Opened open={!!opens} onClose={home} title={title}>
        {!shown ? null : shown.at === 'claim' && shown.of ? <ClaimPage key={shown.of} id={shown.of} onDone={home} /> : shown.at === 'go' ? <NewVisit key={`${shown.of} ${shown.id}`} from={{ ...(shown.of ? { of: shown.of } : {}), ...(shown.id ? { id: shown.id } : {}) }} onDone={(made) => go('after', 'visit', made)} /> : shown.at === 'rules' ? <Rules onDone={home} /> : shown.at === 'site' ? <SiteRules /> : <NewClaim key={`${shown.of} ${shown.id}`} from={{ ...(shown.of ? { of: shown.of } : {}), ...(shown.id ? { id: shown.id } : {}) }} onDone={(made) => go('after', 'claim', made)} />}
      </Opened>
    </div>
  )
}
