// origin: a partner's screen, taken over as code and drawn in our own hand.
// One product beside the stock list: its picture, how many are left and where, and under it its life, as on its own page.
import { ExternalLink, Printer } from 'lucide-react'
import { Button, useDrawerItem } from '@siso-blocks/bos/ui'
import { Make } from '../base/make.tsx'
import { go } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { Picture } from '../base/picture.tsx'
import { plainCodeOf } from '../goods/table.tsx'
import { Life, Where } from './life.tsx'
import { Receipts } from '../stock/correct.tsx'
import type { Stock } from './use.ts'
import { useT } from './words.ts'

export function StockCard({ id, stock }: { id?: string; stock: Stock }) {
  const t = useT(), shown = useDrawerItem(id && stock.byId.has(id) ? id : null), one = shown ? stock.byId.get(shown) : undefined
  return (
    <Opened open={!!id && stock.byId.has(id)} onClose={() => go('stock')} title={one?.name ?? ''} description={one ? <Make name={one.brand} after={plainCodeOf(one)} /> : undefined}>
      {one ? <div key={one.id} className="so-card">
        <div className="so-card-top"><Picture src={one.thing.pictures[0]} soon /><div><Where one={one} stock={stock} /><p><Button variant="outline" size="sm" onClick={() => go('goods', one.id)}><ExternalLink aria-hidden="true" />{t.openThing}</Button><Button variant="ghost" size="sm" onClick={() => go('print', 'labels', one.thing.table.id, one.id)}><Printer aria-hidden="true" />{t.label}</Button></p></div></div>
        {stock.owner && <Receipts row={one.id} />}
        <Life one={one} stock={stock} />
      </div> : null}
    </Opened>
  )
}
