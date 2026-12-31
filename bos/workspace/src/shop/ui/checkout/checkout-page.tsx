// origin: a partner's screen, taken over as code and set on the box. The checkout: five cards to fill in, one look over all of it, and the
// order. The server draws each step, so it works without a script, and nothing they typed is lost on the way.
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, MessageCircle, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { sealOf, type Basket } from "../../lib/cart.ts";
import { costWords } from "../../lib/delivery.ts";
import { money, t, type WordKey } from "../../lib/i18n.ts";
import { foreign, own, shop, type Lang } from "../../lib/now.ts";
import type { ShellData } from "../../lib/shell.ts";
import { codeOf, daysOf, doors, dueBy, FIELDS, paysHere, payWords, toLine, wayName, wayOf, waysToGo, type Filled, type Wrong } from "../../placing.ts";
import type { Mark, Place, Way } from "../../settings.ts";
import type { PromoWhy } from "../../../goods-prices/promos.ts";
import { SOLID, TINT } from "../cart/look.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { Photo } from "../product/photo.tsx";
import { dial } from "../shell/header-menus.tsx";
import { PerkRows, PerkTerms } from "../perks/perks.tsx";
import { PROVINCES } from "./provinces.ts";

export interface CheckoutView { shell: ShellData; basket: Basket; filled: Filled; /** What is wrong, once they tried to go on. */ wrong?: Wrong[]; /** The look over all of it, before it is placed. */ review?: boolean; /** Something the shop has to say first. */ told?: string; /** The card they went back to. */ at?: string }
const FAULT: Record<Wrong, WordKey> = { name: "errName", phone: "errPhone", email: "errEmail", street: "errStreet", city: "errCity", pay: "errPay", firm: "errFirm", tax: "errTax", firmAt: "errFirmAt", promo: "errCode" };
const CARD_OF: Record<Wrong, string> = { name: "f-who", phone: "f-who", email: "f-who", street: "f-addr", city: "f-addr", pay: "f-pay", firm: "f-who", tax: "f-who", firmAt: "f-who", promo: "f-code" };
/** Why a code takes nothing off, in words for a customer. What a thing costs us is nobody's business but ours. */
const CODE_WHY: Record<PromoWhy, WordKey> = { unknown: "codeNone", off: "codeNone", early: "codeNone", who: "codeNone", expired: "codeOver", limitAll: "codeUsed", limitEach: "codeOnce", goods: "codeGoods", belowCost: "codeGoods", minSum: "codeMin" };
const Star = () => <span className="req" aria-hidden="true">*</span>;

function Card({ id, n, title, wrong, done, children }: { id: string; n: number; title: string; wrong?: boolean; done?: boolean; children: ReactNode }) {
  return (
    <fieldset id={id} className="co-card" data-state={wrong ? "error" : done ? "done" : undefined}>
      <legend className="co-step"><span className="co-num" aria-hidden="true"><span className="co-n">{n}</span><Check className="co-ok" size={16} strokeWidth={3} /><span className="co-bang">!</span></span>{title}</legend>
      {children}
    </fieldset>
  );
}
function Field({ lang, name, label, value, wrong, hint, must, list, ...rest }: { lang: Lang; name: keyof Filled; label: string; value: string; wrong?: boolean; hint?: string; must?: boolean; list?: string; type?: string; inputMode?: "tel" | "email"; autoComplete?: string; maxLength?: number; minLength?: number; pattern?: string; focus?: boolean }) {
  const { focus, ...more } = rest, about = [wrong && `err-${name}`, hint && `hint-${name}`].filter(Boolean).join(" ");
  return (
    <div className="fld"><label htmlFor={`co-${name}`}>{label}{must && <> <Star /></>}</label>
      <input id={`co-${name}`} name={name} defaultValue={value} required={must} aria-invalid={wrong || undefined} aria-describedby={about || undefined} list={list} data-focus={focus || undefined} type="text" {...more} />
      {wrong && <p className="fld-err" id={`err-${name}`}>{t(lang, FAULT[name as Wrong])}</p>}
      {hint && <p className="fld-hint" id={`hint-${name}`}>{hint}</p>}
    </div>
  );
}
function Tile({ name, value, on, mark, title, children, wrong, fetches }: { name: string; value: string; on: boolean; mark: Mark | "bag"; title: ReactNode; children?: ReactNode; wrong?: boolean; fetches?: boolean }) {
  return (
    <label className="tile"><input type="radio" name={name} value={value} defaultChecked={on} aria-invalid={wrong || undefined} data-fetch={fetches || undefined} /><OwnIcon mark={mark} bare className="tile-art" />
      <span className="tile-body"><strong>{title}</strong>{children}</span><span className="tile-tick" aria-hidden="true"><Check size={12} strokeWidth={3.5} /></span></label>
  );
}
const Kept = ({ filled, not = [] }: { filled: Filled; not?: string[] }) => <>{FIELDS.filter((name) => !not.includes(name)).map((name) => <input key={name} type="hidden" name={name} value={name === "way" && filled.place ? `${filled.way}:${filled.place}` : filled[name]} />)}</>;

export function CheckoutPage(view: CheckoutView) {
  const { shell, review } = view, lang = shell.lang, { set } = shop();
  if (set.rings) return <Rings {...view} />;
  return (
    <section className="wrap co" data-part="co" data-checkout>
      <div className="co-head">
        {review ? <form action={shell.checkoutHref} method="post" data-ask className="contents"><Kept filled={view.filled} /><button type="submit" name="do" value="edit" className="co-back"><ChevronLeft aria-hidden="true" size={20} /><span>{t(lang, "formTitle")}</span></button></form>
          : <a className="co-back" href={shell.cartHref}><ChevronLeft aria-hidden="true" size={20} /><span>{t(lang, "cart")}</span></a>}
        <h1>{t(lang, review ? "reviewTitle" : "formTitle")}</h1>
      </div>
      <div className="co-in">
        <div className="co-main">{review ? <Review {...view} /> : <Form {...view} />}</div>
        <Summary {...view} />
      </div>
    </section>
  );
}

function Form({ shell, basket, filled: f, wrong = [], told, at }: CheckoutView) {
  const lang = shell.lang, { set, house, regionalAddresses, firm, found } = shop(), letters = !!found?.news, ways = waysToGo(), way = wayOf(f), pays = paysHere(), places = doors(), bad = (one: Wrong) => wrong.includes(one), cardBad = (id: string) => wrong.some((one) => CARD_OF[one] === id), tiles = ways.flatMap((one): { way: Way; place?: Place }[] => (one.pickup && places.length ? places.map((place) => ({ way: one, place })) : [{ way: one }])), home = ways.some((one) => !one.pickup), vn = regionalAddresses && house.currency === "VND", said = foreign(lang);
  const fees = (one: typeof way) => (one.free !== undefined && basket.goods < one.free ? t(lang, "freeFrom", { v: money(lang, one.free) }) : "");
  return (
    <>
      {told && <p className="co-warn" role="status">{told}</p>}
      {wrong.length > 0 && (
        <div className="co-errors" data-errors tabIndex={-1} role="alert" data-focus>
          <h2>{t(lang, "errorsTitle")}</h2>
          <ul>{wrong.map((one) => <li key={one}><a href={`#co-${one}`}>{t(lang, FAULT[one])}</a></li>)}</ul>
        </div>
      )}
      <form className="co-form" id="co-form" action={shell.checkoutHref} method="post" data-ask data-keeps noValidate>
        <button type="submit" name="do" value="look" data-quiet hidden tabIndex={-1} aria-hidden="true" />
        <Kept filled={f} not={[...(firm ? ["firm", "tax", "firmAt"] : []), "name", "phone", "email", "way", "place", "street", "ward", "city", "post", "pay", "note", ...(shop().code ? ["promo"] : []), ...(letters ? ["letters"] : [])]} />
        <p className="co-legend-note">{t(lang, "requiredNote")}</p>
        <Card id="f-who" n={1} title={t(lang, "who")} wrong={cardBad("f-who")}>
          <div className="co-pair">
            <Field lang={lang} name="name" label={t(lang, "name")} value={f.name} wrong={bad("name")} must autoComplete="name" maxLength={80} minLength={2} focus={at === "f-who"} />
            <Field lang={lang} name="phone" label={t(lang, "phone")} value={f.phone} wrong={bad("phone")} must type="tel" inputMode="tel" autoComplete="tel" maxLength={24} pattern="[0-9\s\(\)+.\/\-]{7,}" hint={t(lang, "phoneHint")} />
          </div>
          <Field lang={lang} name="email" label={t(lang, "email")} value={f.email} wrong={bad("email")} type="email" inputMode="email" autoComplete="email" maxLength={120} />
          {letters ? <label className="flex min-h-11 items-center gap-2.5 text-sm"><input type="checkbox" name="letters" value="yes" defaultChecked={f.letters === "yes"} className="size-5 flex-none accent-brand" />{t(lang, "lettersToo")}</label> : null}
          {firm && <>
            <p className="fld-hint">{t(lang, "firmWhy")}</p>
            <div className="co-pair">
              <Field lang={lang} name="firm" label={t(lang, "firmName")} value={f.firm} wrong={bad("firm")} must autoComplete="organization" maxLength={160} />
              <Field lang={lang} name="tax" label={t(lang, "firmTax")} value={f.tax} wrong={bad("tax")} must autoComplete="off" maxLength={24} />
            </div>
            <Field lang={lang} name="firmAt" label={t(lang, "firmAt")} value={f.firmAt} wrong={bad("firmAt")} must autoComplete="off" maxLength={240} />
          </>}
        </Card>
        <Card id="f-how" n={2} title={t(lang, "delivery")} done={!!f.way}>
          <div className="co-tiles" data-soon role="radiogroup" aria-label={t(lang, "delivery")}>
            {tiles.map(({ way: one, place }) => { const cost = costWords(lang, one, basket.goods), days = daysOf(lang, one); return (
              <Tile key={`${one.id} ${place?.id ?? ""}`} name="way" value={place ? `${one.id}:${place.id}` : one.id} on={one.id === f.way && (place?.id ?? "") === f.place} mark={one.pickup ? "store" : "truck"} fetches={one.pickup} title={place && places.length > 1 ? `${wayName(lang, one)}: ${own(place.name, lang)}` : wayName(lang, one)}>
                {place && <small lang={said}>{place.address}</small>}
                {days && <small>{t(lang, one.pickup ? "readyOn" : "arrives", { days })}</small>}
                <small className={`tile-fee ${cost === t(lang, "free") ? "tile-free" : ""}`}>{cost}{fees(one) && <span className="font-normal text-mute"> · {fees(one)}</span>}</small>
              </Tile>
            ); })}
          </div>
          {way.pickup && set.hours && <p className="fld-hint">{t(lang, "openHours", { h: set.hours })}</p>}
        </Card>
        {home && <Card id="f-addr" n={3} title={t(lang, "addrTitle")} wrong={cardBad("f-addr")}>
          <Field lang={lang} name="street" label={t(lang, "street")} value={f.street} wrong={bad("street")} must autoComplete="address-line1" maxLength={200} minLength={3} hint={t(lang, "streetHint")} focus={at === "f-addr"} />
          <div className="co-pair">
            {vn ? <Field lang={lang} name="ward" label={t(lang, "ward")} value={f.ward} autoComplete="address-level2" maxLength={80} /> : <Field lang={lang} name="post" label={t(lang, "post")} value={f.post} autoComplete="postal-code" maxLength={16} />}
            <Field lang={lang} name="city" label={t(lang, vn ? "province" : "city")} value={f.city} wrong={bad("city")} must autoComplete={vn ? "address-level1" : "address-level2"} maxLength={80} minLength={2} list={vn ? "co-provinces" : undefined} />
          </div>
          {vn && <datalist id="co-provinces">{PROVINCES.map((one) => <option key={one} value={one} />)}</datalist>}
        </Card>}
        <Card id="f-pay" n={home ? 4 : 3} title={t(lang, "pay")} wrong={cardBad("f-pay")}>
          <div className="co-tiles" id="co-pay" role="radiogroup" aria-label={t(lang, "pay")} tabIndex={-1}>
            {pays.map((one) => (
              <Tile key={one} name="pay" value={one} on={f.pay === one} mark={one === "transfer" || one === "card" ? "card" : way.pickup ? "store" : "bag"} wrong={bad("pay")} title={payWords(lang, one, !!way.pickup)}><small>{t(lang, one === "card" ? "payCardHint" : one === "transfer" ? "payTransferHint" : way.pickup ? "payThereHint" : "payHomeHint")}</small></Tile>
            ))}
          </div>
          {bad("pay") && <p className="fld-err" id="err-pay">{t(lang, "errPay")}</p>}
        </Card>
        <Card id="f-note" n={home ? 5 : 4} title={t(lang, "noteTitle")} done={!!f.note}>
          <div className="fld"><label htmlFor="co-note">{t(lang, "note")}</label><textarea id="co-note" name="note" rows={2} maxLength={500} defaultValue={f.note} /></div>
        </Card>
        <div className="sr-only" aria-hidden="true"><label htmlFor="co-web">Website</label><input id="co-web" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      </form>
    </>
  );
}

function Review({ shell, basket, filled: f, told }: CheckoutView) {
  const lang = shell.lang, way = wayOf(f), due = dueBy(basket, f), { set } = shop(), place = doors().find((one) => one.id === f.place), days = daysOf(lang, way), policy = shell.policy, to = way.pickup ? [place && own(place.name, lang), place?.address].filter(Boolean).join(", ") : toLine(f);
  const row = (what: string, says: ReactNode, card: string) => <div><dt>{what}</dt><dd>{says}</dd><dd>{card === "cart" ? <a href={shell.cartHref}>{t(lang, "change")}<span className="sr-only"> {what}</span></a> : <button type="submit" name="do" value={`edit:${card}`}>{t(lang, "change")}<span className="sr-only"> {what}</span></button>}</dd></div>;
  return (
    <form className="co-review" action={shell.checkoutHref} method="post" data-ask>
      <h2 className="sr-only" data-focus={!told || undefined} tabIndex={-1}>{t(lang, "reviewTitle")}</h2>
      <Kept filled={f} not={["seen", "goods"]} /><input type="hidden" name="seen" value={due.all} /><input type="hidden" name="goods" value={sealOf()} />
      {told && <p className="co-warn" role="status" data-focus tabIndex={-1}>{told}</p>}
      <dl className="co-dl">
        {row(t(lang, "who"), <>{f.name}<br />{f.phone}{f.email && <><br />{f.email}</>}{f.firm && <><br />{f.firm}, {f.tax}<br />{f.firmAt}</>}</>, "f-who")}
        {row(t(lang, "delivery"), <>{wayName(lang, way)}{to && <><br />{to}</>}{days && <><br />{t(lang, way.pickup ? "readyOn" : "arrives", { days })}</>}</>, way.pickup ? "f-how" : "f-addr")}
        {row(t(lang, "pay"), payWords(lang, f.pay as "delivery", !!way.pickup), "f-pay")}
        {row(t(lang, "yourOrder"), <ul className="m-0 list-none p-0">{basket.lines.map((one) => <li key={one.id}>{one.qty} × <span lang={foreign(lang)}>{[one.product.name, one.variant.label].filter(Boolean).join(", ")}</span></li>)}</ul>, "cart")}
        {f.note && row(t(lang, "noteTitle"), f.note, "f-note")}
      </dl>
      <div className="co-terms">
        <p>{t(lang, "placeSays", { v: money(lang, due.all) })} {due.fee === undefined ? t(lang, "tellFee") : ""}</p>
        <PerkTerms lang={lang} basket={basket} />
        {(set.promises ?? []).filter((one) => one.mark === "back" && own(one.text, lang)).map((one) => <p key={one.id}><strong>{own(one.title, lang)}.</strong> {own(one.text, lang)}</p>)}
        {policy.length > 0 && <p>{policy.map((one, i) => <span key={one.href}>{i > 0 && " · "}<a href={one.href} hrefLang={one.hreflang}>{one.label}</a></span>)}</p>}
      </div>
      <button type="submit" name="do" value="place" className="btn co-place">{t(lang, "place")}</button>
    </form>
  );
}

function Summary({ shell, basket, filled, wrong = [], review }: CheckoutView) {
  const lang = shell.lang, way = wayOf(filled), code = codeOf(basket, filled, !review), due = dueBy(basket, filled, !review), taxed = due.taxIn ? 0 : due.sum.tax, saved = basket.saved + (code?.ok ? code.cents : 0), rings = !!shop().set.rings, said = foreign(lang);
  return (
    <aside className="co-sum" aria-labelledby="h-co-sum" data-summary>
      <details className="co-fold" open={(code && !code.ok) || undefined}>
        <summary className="co-fold-head">
          <h2 id="h-co-sum" className="co-h">{t(lang, "orderN", { n: basket.count })}<span className="co-fold-total"> · <span className="co-price">{money(lang, due.all)}</span></span></h2>
          <span className="co-thumbs" aria-hidden="true">{basket.lines.slice(0, 2).map((one) => <span key={one.id}><Photo photo={one.product.photos[Math.max(0, one.variant.photoAt)]} sizes="40px" alt="" /></span>)}{basket.lines.length > 2 && <span>+{basket.lines.length - 2}</span>}</span>
          <ChevronDown aria-hidden="true" size={20} className="co-chev" />
        </summary>
        <div className="co-fold-body">
          <ul className="co-items">
            {basket.lines.map((one) => (
              <li key={one.id}><span className="co-item-ph"><Photo photo={one.product.photos[Math.max(0, one.variant.photoAt)]} sizes="56px" alt="" /></span>
                <span className="co-item-name"><span lang={said}>{one.product.name}</span>{one.variant.label && <small lang={said}>{one.variant.label}</small>}</span><span className="co-price">{one.qty} × {money(lang, one.variant.price!)}</span></li>
            ))}
          </ul>
          <div className="co-rows">
            <p className="sum-row"><span>{t(lang, "subtotal")}</span><span className="co-price">{money(lang, basket.goods + basket.cut)}</span></p>
            <PerkRows lang={lang} basket={basket} />
            {code?.ok && <p className="sum-row"><span>{t(lang, "codeRow", { code: code.code })}</span><span className="co-price text-ok">−{money(lang, code.cents)}</span></p>}
            <p className="sum-row"><span>{t(lang, "delivery")}</span><span className="co-fee">{costWords(lang, way, basket.goods)}</span></p>
            {taxed > 0 && <p className="sum-row"><span>{t(lang, "tax")}</span><span className="co-price">{money(lang, taxed)}</span></p>}
            <p className="sum-row sum-total"><span>{t(lang, "total")}</span><strong data-total>{money(lang, due.all)}</strong></p>
            {(saved > 0 || due.fee === undefined) && <p className="sum-under">{due.fee === undefined && <span>{t(lang, "beforeFee")}</span>}{saved > 0 && <span className="co-saved">{t(lang, "savedShort", { v: money(lang, saved) })}</span>}</p>}
          </div>
          {!review && shop().code && <div className="co-code" id="f-code">
            <label htmlFor="co-promo">{t(lang, "codeName")}</label>
            <div><input id="co-promo" name="promo" form="co-form" defaultValue={filled.promo} maxLength={32} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={(code && !code.ok) || undefined} aria-describedby={code && !code.ok ? "err-promo" : undefined} /><button type="submit" form="co-form" name="do" value="look">{t(lang, "codeUse")}</button></div>
            {code && !code.ok && <p className="fld-err" id="err-promo" role="alert">{t(lang, CODE_WHY[code.why], { v: money(lang, code.need ?? 0) })}</p>}
          </div>}
          <a className="sum-link" href={shell.cartHref}>{t(lang, "editCart")}</a>
        </div>
      </details>
      {!review && !rings && <div className="co-act" data-co-bar>
        <p className="co-act-sum"><small>{t(lang, "totalN", { n: basket.count })}</small><strong className="co-price">{money(lang, due.all)}</strong></p>
        {wrong.length > 0 && <p className="co-left">{t(lang, "errorsLeft", { n: wrong.length })}</p>}
        <button type="submit" form="co-form" name="do" value="review" className="btn co-go">{t(lang, "toReview")}<ArrowRight aria-hidden="true" size={20} /></button>
      </div>}
    </aside>
  );
}

/** A shop that takes orders by phone: what to say, whom to ring, and what lies in the basket beside it. */
function Rings(view: CheckoutView) {
  const { shell } = view, lang = shell.lang, phones = shell.areas.filter((one) => one.phone).slice(0, 2), chat = shell.chats[0], tone = (n: number) => (phones.length < 2 || n === (phones.some((one) => one.key === shell.area) ? shell.area : phones[0]?.key) ? SOLID : TINT);
  return (
    <section className="wrap co co-closed" data-part="co" data-checkout>
      <div className="co-head"><h1>{t(lang, "checkoutTitle")}</h1></div>
      <div className="co-in co-shut">
        <div className="co-main"><div className="co-shut-act">
          <div className="grid gap-1"><h2 className="m-0 font-display text-xl">{t(lang, "ringsTitle")}</h2><p className="m-0 text-pretty text-sm text-mute">{t(lang, "ringsText")}</p></div>
          {phones.length > 0 && <div className="co-calls">{phones.map((one) => <a key={one.id} className={`co-call ${tone(one.key)}`} href={`tel:${dial(one.phone)}`}><Phone aria-hidden="true" strokeWidth={1.6} /><span><strong>{t(lang, "callOrder")}</strong> <span>{one.name} <span className="whitespace-nowrap">{one.phone}</span></span></span></a>)}</div>}
          {chat && <a className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-tint px-4 text-base font-semibold text-brand no-underline hover:bg-well" href={chat.href} rel="noopener"><MessageCircle aria-hidden="true" className="size-5" />{chat.name}</a>}
          {shell.hours && <p className="m-0 text-pretty text-sm text-mute">{t(lang, "askHours", { h: shell.hours })}</p>}
          <a className="inline-flex min-h-11 items-center gap-1 justify-self-start text-sm font-semibold text-brand no-underline hover:underline" href={shell.cartHref}>{t(lang, "cart")}<ChevronRight aria-hidden="true" className="size-4" /></a>
        </div></div>
        <Summary {...view} />
      </div>
    </section>
  );
}
