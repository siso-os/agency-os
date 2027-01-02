// origin: a partner's screen, taken over as code and set on the box.
// What is left: one card a product, read in a second while a customer waits. The name, the price and one word; what has to be asked about is the
// exception, so that is the word in another colour. One tap copies what to send.
import { useState } from 'react'
import { Copy, Images } from 'lucide-react'
import { Button, Drawer, SearchInput, StateNotice, formatNumber, useDrawerItem } from '@siso-blocks/bos/ui'
import { FilterMenu, PickOne } from '@siso-blocks/bos/desk'
import { useHouse } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { count, to } from '../base/words.ts'
import { fill } from '../store/words.ts'
import { minor } from '../money/sums.ts'
import { Bar } from '../base/page-bar.tsx'
import { canSell, heapsOf, says, type Thing } from './list.ts'
import { apart, cardsOf, colourPhotoOf, colourStates, familyColourSummary, type Card } from './left.ts'
import { useLeftT, type LeftSaid } from './left-words.ts'
import { Picture } from '../base/picture.tsx'
import { listFor, messageFor } from './say.ts'
import { Send } from './send.tsx'
import { plainCodeOf } from './table.tsx'
import { useThingT } from './thing-words.ts'
import { useMoment, useMore, useThings } from './use.ts'
import { useT } from './words.ts'
import './left.css'

const useSay = () => { const h = useThingT(); return { facts: h.factsAre, brand: h.brand, ask: h.askUs, left: h.left, none: h.none } }
export default function WhatIsLeft() {
  const t = useT(), l = useLeftT(), say = useSay(), all = useThings(), [words, setWords] = useState(''), [brand, setBrand] = useState(''), [group, setGroup] = useState(''), [only, setOnly] = useState(false), [openCard, setOpenCard] = useState<Card>(), [pickedId, setPickedId] = useState<string>(), [now, tell] = useMoment()
  const active = openCard ? openCard.all.find((each) => each.id === pickedId) ?? openCard.all.find((each) => each.pictures.length) ?? openCard.first : undefined
  const shown = useDrawerItem(active ?? null), shownCard = useDrawerItem(openCard ?? null)
  const some = all.filter((one) => says(one, words) && (!brand || one.brand === brand) && (!group || one.group === group) && (!only || canSell(one))), cards = cardsOf(some), { to: until, end } = useMore<HTMLLIElement>(cards.length, `${words} ${brand} ${group} ${only}`), house = useHouse(), clear = () => { setWords(''); setBrand(''); setGroup(''); setOnly(false) }
  const whole = async () => { try { await navigator.clipboard.writeText(listFor(some.filter(canSell), say, { own: some.every((one) => one.currency === house.currency) })); tell(l.copied) } catch { tell(t.notCopied) } }
  return (
    <div className="ws-sheet gd-page gl-page">
      <Bar title={l.title} say={t.more} back={{ at: ['goods'], label: t.title }}><Button variant="outline" disabled={!some.some(canSell)} onClick={() => void whole()}><Copy aria-hidden="true" />{now || l.list}</Button></Bar>
      <Now all={all} l={l} onGroup={setGroup} />
      <div className="dk-tools gl-tools">
        <SearchInput label={l.search} placeholder={l.search} value={words} onValueChange={setWords} />
        <FilterMenu label={t.filter} count={[brand, group].filter(Boolean).length} onClear={() => { setBrand(''); setGroup('') }}><div className="gl-menu"><div><span>{t.brand}</span><PickOne label={t.brand} value={brand} onChange={setBrand} empty={t.every} options={heapsOf(all, 'brand').map((one) => ({ value: one.name, label: one.name }))} /></div><div><span>{t.group}</span><PickOne label={t.group} value={group} onChange={setGroup} empty={t.every} options={heapsOf(all, 'group').map((one) => ({ value: one.name, label: one.name }))} /></div></div></FilterMenu>
        <Button variant="outline" className="gl-only" aria-pressed={only} onClick={() => setOnly(!only)}>{l.only}</Button>
        <span className="dk-tools-gap" />
        {some.length === all.length ? null : <p role="status">{count(some.length, t.products)}</p>}
      </div>
      {cards.length ? <ul className="gl-cards">{cards.slice(0, until).map((card, n) => <li key={card.id}><One card={card} l={l} soon={n < 9} onPictures={(chosen) => { setOpenCard(chosen); setPickedId((chosen.all.find((each) => each.pictures.length) ?? chosen.first).id) }} /></li>)}{until < cards.length ? <li ref={end} aria-hidden="true" /> : null}</ul>
        : <StateNotice kind={all.length ? 'no-results' : 'empty'} title={all.length ? l.none : l.noneYet} action={all.length ? <Button variant="outline" onClick={clear}>{l.clear}</Button> : undefined} />}
      <Drawer open={!!openCard} onClose={() => { setOpenCard(undefined); setPickedId(undefined) }} title={shown?.name ?? ''} description={shown ? <span translate="no" className="gd-mono notranslate">{plainCodeOf(shown)}</span> : undefined} closeLabel={t.close}>
        {shown ? (() => {
          const pic = shownCard ? colourPhotoOf(shown, shownCard.all) : colourPhotoOf(shown, [shown])
          return <div className="gd-one"><div className="gd-parts">{shownCard && shownCard.all.length > 1 ? <div className="gl-switch" role="group" aria-label={l.pickColour}>{shownCard.all.map((each) => <Button key={each.id} size="sm" variant={each.id === shown.id ? 'default' : 'outline'} aria-pressed={each.id === shown.id} onClick={() => setPickedId(each.id)}>{apart(each.name, shownCard.name)}</Button>)}</div> : null}<section className="gl-pictures" aria-label={l.pictures} data-fallback={pic.fallback || undefined}><h3>{l.pictures}</h3>{pic.fallback ? <p className="gl-fallback-note">{l.fallbackLead}</p> : null}<ul>{pic.gallery.map((src, n) => <li key={src}><Picture src={src} name={shown.name} className="gl-picture" /><a href={src} download={`${plainCodeOf(shown) || shown.name}-${n + 1}`}>{l.savePicture}</a></li>)}</ul></section><Send one={shown} /></div></div>
        })() : null}
      </Drawer>
    </div>
  )
}
function One({ card, l, soon, onPictures }: { card: Card; l: LeftSaid; soon: boolean; onPictures: (card: Card) => void }) {
  const house = useHouse(), t = useT(), say = useSay(), [now, tell] = useMoment(), one = card.first, own = one.currency === house.currency, many = card.all.length > 1, hasPic = card.all.some((each) => each.pictures.length), summary = many ? familyColourSummary(card.all) : null
  const copy = async () => { try { await navigator.clipboard.writeText(many ? `${card.name}\n${listFor(card.all, say, { own })}` : messageFor(one, say, { own })); tell(l.copied) } catch { tell(t.notCopied) } }
  return (
    <article className="gl-card">
      <a href={to('goods', one.id)} aria-label={card.name}><Picture src={one.pictures[0]} soon={soon} /></a>
      <h3 title={card.name}><a href={to('goods', one.id)}>{card.name}</a></h3>
      <p translate="no" className="gl-line notranslate">{[many ? count(card.all.length, l.kinds) : plainCodeOf(one), one.brand].filter(Boolean).join(' · ')}</p>
      <p className="gl-price">{card.cents === undefined ? <span>{l.noPrice}</span> : <b>{card.from ? `${l.from} ` : ''}{minor(card.cents, one.currency, own, true)}</b>}<span data-ask={!card.here || undefined}>{!card.here ? l.ask : many || one.level === undefined ? l.here : `${formatNumber(one.level)} ${t.left}`}</span></p>
      {many ? <><ul>{card.all.slice(0, KINDS).map((each) => {
        const pic = colourPhotoOf(each, card.all)
        return <li key={each.id} title={`${apart(each.name, card.name)}: ${canSell(each) ? l.here : l.ask}`} data-ask={!canSell(each) || undefined} data-fallback={pic.fallback || undefined}><a href={to('goods', each.id)} aria-label={apart(each.name, card.name)}><Picture src={pic.primary} /></a></li>
      })}{card.all.length > KINDS ? <li>+{card.all.length - KINDS}</li> : null}</ul><p className="gl-colours">{colourStates(card.all, { here: l.hereShort, out: l.outShort, ask: l.askShort }, 4)}</p>{summary ? <p className="gl-colours" data-family-summary>{`${fill(l.pictured, { p: formatNumber(summary.pictured), t: formatNumber(summary.total) })} · ${fill(l.inStockOf, { n: formatNumber(summary.inStock), t: formatNumber(summary.total) })}`}</p> : null}</> : null}
      <footer><Button variant="outline" size="sm" aria-label={`${l.copy}: ${card.name}`} onClick={() => void copy()}>{now ? null : <Copy aria-hidden="true" />}{now || l.copy}</Button>{hasPic ? <Button variant="ghost" size="icon-sm" aria-label={`${l.pictures}: ${card.name}`} title={l.pictures} onClick={() => onPictures(card)}><Images aria-hidden="true" /></Button> : null}</footer>
    </article>
  )
}
/** How many can be offered, and in which groups most of them are: a press keeps that group. */
const GROUPS = 2, KINDS = 6, TONES = ['action', 'info'] as const
function Now({ all, l, onGroup }: { all: Thing[]; l: LeftSaid; onGroup: (group: string) => void }) {
  const here = all.filter(canSell), groups = cardsOf(all), heaps = heapsOf(here, 'group'), top = heaps.slice(0, GROUPS), rest = here.length - top.reduce((n, one) => n + one.many, 0)
  const says = groups.length !== all.length ? fill(l.canOfferGroups, { n: formatNumber(all.length), g: formatNumber(groups.length) }) : fill(l.canOffer, { n: formatNumber(all.length) })
  return here.length ? <Top figure={formatNumber(here.length)} says={says} parts={heaps.length > 1 ? [...top.map((one, k) => ({ id: one.name, tone: TONES[k]!, sum: one.many, shown: formatNumber(one.many), says: one.name, go: () => onGroup(one.name) })), { id: 'rest', tone: 'neutral' as const, sum: rest, shown: formatNumber(rest), says: l.others }] : []} /> : null
}
