// origin: siso build. One piece, its whole life on one page: what it is, where it is now, how long its warranty still runs, and all that
// happened to it, the newest first.
import { ArrowLeft, Package } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Line, Lines } from '@siso-blocks/bos/desk'
import { monthsFor } from './sold.ts'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { hrefOf } from '../base/links.ts'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { useMoney } from '../deliver/use.ts'
import { usePictures } from '../orders/things.tsx'
import { Picture } from '../base/picture.tsx'
import { lifeOf } from './life.ts'
import { Shots } from '../base/shots.tsx'
import { atSays, ownSays, pastSays, useT } from './say.ts'

export function PiecePage({ id }: { id: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), money = useMoney(), pictures = usePictures(); useAll('piece'); useAll('trip'); useAll('order'); useAll('claim'); useAll('errand')
  const life = lifeOf(box, id); if (!life) return <NotHere title={t.gone} back={['after']} backLabel={t.title} />
  const { piece, row, at, left = 0 } = life, own = piece.own, months = own?.months ?? monthsFor(row), goods = to('goods', row.id)
  return (
    <div className="ws-sheet ws-work ws-dlv">
      <Head title={piece.code} line={<a href={goods}>{life.name}</a>}>{at === 'here' ? null : <Do icon={<Package aria-hidden="true" />} label={t.newClaim} onClick={() => go('after', 'new', 'piece', id)} />}</Head>
      <div className="ws-aft-life">
        <a className="ws-quiet" data-up="" href={to('after')}><ArrowLeft aria-hidden="true" />{t.title}</a>
        <header><Picture src={own?.photos?.[0] ?? pictures(row.id)} name={life.name} soon />
          <dl>
            <div><dt>{t.whereNow}</dt><dd><b>{atSays(lang, at)}</b>{life.who || life.place ? <span>{life.person ? <a href={to('customers', life.person)}>{life.who}</a> : life.who ?? life.place}</span> : null}{life.order ? <a href={to('orders', life.order)}>{fill(t.order, { n: box.one('order', life.order)?.number ?? '' })}</a> : null}</dd></div>
            <div><dt>{t.warranty.split(',')[0]}</dt><dd>{life.until ? <><b className={left < 0 ? 'text-muted-foreground' : 'text-ok'}>{left < 0 ? fill(t.warrantyOver, { d: day(life.until) }) : fill(left === 1 ? t.warrantyLeftOne : t.warrantyLeft, { n: left })}</b><span>{left < 0 ? '' : fill(t.covered, { d: day(life.until) })}</span></> : <span>{at === 'here' ? (months ? fill(t.warrantyFrom, { n: months }) : t.warrantyNone) : t.noCover}</span>}</dd></div>
            {own ? <div><dt>{ownSays(lang, own.is)}</dt><dd><b>{own.cents === undefined ? t.ownNoPrice : money(own.cents)}</b>{own.fault ? <span>{own.fault}</span> : null}</dd></div> : null}
            <div><dt>{t.genuineSticker}</dt><dd><b>{fill(t.stickerGen, { n: String(piece.genuine?.gen ?? 1) })}</b><span>{piece.genuine?.owner ? `${t.registeredOwner}: ${[piece.genuine.owner.name, piece.genuine.owner.phone].filter(Boolean).join(' · ')}` : t.noOwnerYet}</span></dd></div>
          </dl>
        </header>
        {piece.genuine?.pending?.some((req) => req.state === 'pending') ? (
          <section aria-label={t.pendingTransfers}>
            <h2 className="ws-dlv-h">{t.pendingTransfers}</h2>
            <Lines label={t.pendingTransfers}>
              {piece.genuine.pending.filter((req) => req.state === 'pending').map((req) => (
                <Line key={req.id} name={[req.name, req.phone].filter(Boolean).join(' · ')} value={
                  <span className="ws-dlv-two">
                    <Button size="sm" variant="outline" onClick={() => {
                      const nextPending = piece.genuine!.pending!.map((x) => x.id === req.id ? { ...x, state: 'approved' as const, by: box.me, doneAt: Date.now() } : x)
                      box.patch('piece', piece.id, { genuine: { ...piece.genuine!, owner: { phone: req.phone, ...(req.name ? { name: req.name } : {}), at: Date.now() }, pending: nextPending } })
                    }}>{t.approveTransfer}</Button>
                    <Button size="sm" variant="ghost" onClick={() => {
                      const nextPending = piece.genuine!.pending!.map((x) => x.id === req.id ? { ...x, state: 'rejected' as const, by: box.me, doneAt: Date.now() } : x)
                      box.patch('piece', piece.id, { genuine: { ...piece.genuine!, pending: nextPending } })
                    }}>{t.rejectTransfer}</Button>
                  </span>
                } />
              ))}
            </Lines>
          </section>
        ) : null}
        {own?.photos && own.photos.length > 1 ? <Shots shots={own.photos} label={t.photos} /> : null}
        {life.claim ? <a className="ws-aft-go" href={to('after', 'claim', life.claim)}><Package aria-hidden="true" />{box.one('claim', life.claim)?.words}</a> : null}
        <section aria-label={t.way}><h2 className="ws-dlv-h">{t.way}</h2><Lines label={t.way}>{life.past.map((one) => <Line key={one.id} name={one.on ? <a href={one.on.of === 'order' ? to('orders', one.on.id) : hrefOf(box, { of: one.on.of, id: one.on.id })}>{pastSays(lang, one)}{one.number ? ` · ${one.number}` : ''}</a> : pastSays(lang, one)} hint={[one.who, one.place, one.why, people.get(one.by ?? '')?.name].filter(Boolean).join(' · ') || undefined} value={<span className="text-muted-foreground">{day(one.day)}</span>} />)}</Lines></section>
      </div>
    </div>
  )
}
