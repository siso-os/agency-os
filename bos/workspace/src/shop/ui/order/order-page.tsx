// origin: a partner's screen, taken over as code and set on the box. An order, for whoever has its address: the thank-you, what happens next,
// how to pay what is left, and all of it once more. It is read from the book each time, so it always says how things stand.
import { vietQrPayload, vnBankBin } from "@siso-blocks/bos";
import { MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { stripDiacritics } from "../../../base/fold.ts";
import { normalizeLocaleTag } from "../../../base/kind.ts";
import type { Order } from "../../../base/model.ts";
import type { Pot } from "../../../order-rules/pay.ts";
import { cardWords, type DueNow } from "../../../order-rules/api.ts";
import { sumOf } from "../../../order-rules/order.ts";
import { code, codePath } from "../../../doors/qr.ts";
import { money, t } from "../../lib/i18n.ts";
import { foreign, href, own, shop } from "../../lib/now.ts";
import type { ShellData } from "../../lib/shell.ts";
import type { Pay } from "../../settings.ts";
import { maySay } from "../../../outside/after.ts";
import { payWords } from "../../placing.ts";
import { srcOf, widthsOf } from "../../lib/images.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { Photo } from "../product/photo.tsx";
import { OrderPerks } from "../perks/perks.tsx";
import { sayPerk } from "../perks/words.ts";
import { dial } from "../shell/header-menus.tsx";

const BITS = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2 - Math.PI / 2, r = 110 + (i % 3) * 34; return { x: Math.round(Math.cos(a) * r * 1.3), y: Math.round(Math.sin(a) * r * 0.8 - 30), turn: (i * 67) % 360, at: 300 + (i % 4) * 70, gold: i % 3 === 0 }; });

export function OrderPage({ order, pot, card, shell }: { order: Order; pot: Pot; /** What a card is asked for now, and all there is to pay. */ card: DueNow; shell: ShellData }) {
  const lang = shell.lang, { set, goods, zone, house, cardOn } = shop(), placed = order.placed!, sum = sumOf(order), way = (set.ways ?? []).find((one) => one.id === placed.way), pickup = !!placed.pickup, said = foreign(lang), count = order.lines.reduce((n, one) => n + (one.stock ? one.count : 0), 0);
  const open = order.state !== "over" && order.state !== "cancelled", owes = order.state === "cancelled" ? 0 : pot.owes, waits = order.state === "draft", pays = open && !waits && placed.pay === "transfer" && owes > 0, paysCard = open && !waits && !placed.later && card.now > 0 && !!cardOn && !!order.web?.key, photos = order.lines.flatMap((one) => goods.of.get(one.stock ?? "")?.photos[0] ?? []).slice(0, 3), chat = shell.chats[0], phones = shell.areas.filter((one) => one.phone).slice(0, 2);
  const at = new Intl.DateTimeFormat(normalizeLocaleTag(lang), { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(order.at), wayWords = own(way?.name, lang) || t(lang, "wayTalk");
  const state = order.state === "cancelled" ? "onOff" : order.state === "over" ? "onOver" : pays && !placed.later ? "onPay" : order.state === "ready" ? (pickup ? "onFetch" : "onReady") : waits ? "onAsk" : "onWait";
  const row = (what: string, says: ReactNode, look = "") => <div className={look}><dt>{what}</dt><dd>{says}</dd></div>;
  // A deposit or one of the agreed parts is called so, and all of it can be paid at once.
  const byCard = card.is === "all" ? undefined : cardWords(card, (cents) => money(lang, cents, order.currency));
  /** The gifts drawn for this house, where it has them. */
  const gift = srcOf(set.art?.gift);
  const step = (mark: "bag" | "card" | "help" | "gift" | "truck" | "store", title: string, line: string) => <li><OwnIcon mark={mark} className="size-14" /><span><strong>{title}</strong><span>{line}</span></span></li>;
  return (
    <section id="new" className={`wrap od ${open ? "od-on" : ""}`} data-part="od" data-order>
      {open ? (
        <div className="od-moment">
          <div className="od-art" aria-hidden="true"><span className="od-glow" /><span className="od-cf">{BITS.map((one, i) => <i key={i} className={one.gold ? "od-gold" : undefined} style={{ "--x": `${one.x}px`, "--y": `${one.y}px`, "--turn": `${one.turn}deg`, "--at": `${one.at}ms` } as object} />)}</span>{gift ? <img src={gift} srcSet={widthsOf(gift)} sizes="(min-width: 1024px) 420px, 300px" alt="" decoding="async" className="od-gift od-own" style={{ aspectRatio: set.art?.giftShape ?? 1 }} /> : <OwnIcon mark="gift" bare size={184} className="od-gift" />}</div>
          <h1 className="od-title">{t(lang, "thanks")}</h1>
          <div className="od-receipt">
            {photos.length > 0 && <span className="od-photos">{photos.map((one, i) => <span key={i} className="od-photo"><Photo photo={one} alt="" sizes="56px" eager /></span>)}</span>}
            <p><span className="od-code">{t(lang, "orderCode")}: <strong>{order.number}</strong></span><span>{t(lang, "basketCount", { n: count })} · {money(lang, sum.all, order.currency)}</span>{placed.later && <span className="od-mode">{t(lang, "beforeFee")}</span>}</p>
          </div>
          <ol className="od-steps">
            {step("bag", t(lang, "got"), t(lang, "gotLine"))}
            {waits ? step("help", t(lang, "stepAsk"), t(lang, "stepAskLine")) : placed.later ? step("help", t(lang, "stepFee"), t(lang, "stepFeeLine")) : pays ? step("card", t(lang, "stepPay"), t(lang, "stepPayLine", { v: money(lang, owes, order.currency) })) : step("gift", t(lang, "stepPack"), t(lang, "stepPackLine"))}
            {pickup ? step("store", t(lang, "stepFetch"), [placed.to, placed.days && t(lang, "readyOn", { days: placed.days })].filter(Boolean).join(". ")) : step("truck", wayWords, placed.days ? t(lang, "arrives", { days: placed.days }) : t(lang, "tellFee"))}
          </ol>
        </div>
      ) : <h1>{t(lang, "orderTitle", { n: order.number })}</h1>}
      <div className="od-help">
        {phones.length > 0 && <p className="od-support"><span className="od-support-head">{t(lang, "needHelp")} {shell.hours}</span>{phones.map((one) => <a key={one.id} href={`tel:${dial(one.phone)}`}><span>{one.name}</span><strong>{one.phone}</strong></a>)}</p>}
        <div className="od-actions" data-co-bar>{chat && <a className="btn-line" href={chat.href} rel="noopener"><MessageCircle aria-hidden="true" size={20} strokeWidth={1.6} />{chat.name}</a>}{order.state === "over" && order.web && maySay(order) && <a className="btn-line" href={`/o/${order.web.key}/wrong`}>{t(lang, "somethingWrong")}</a>}<a className="btn" href={shell.allHref}>{t(lang, "keepShopping")}</a></div>
      </div>
      <div className="od-body">
        <p className={`od-state od-${order.state}`} role="status"><strong>{t(lang, state)}</strong>{waits && placed.holds && !placed.holds.ended && <> {t(lang, "onAskKept")}</>}{owes === 0 && order.state !== "cancelled" && <> <span className="text-ok">{t(lang, "paid")}.</span></>}</p>
        {paysCard && <div className="od-pay"><form method="post" action={href(lang, `orders/${order.web!.key}/pay`)}><button className="btn" type="submit">{byCard ? byCard.ask[lang === "vi" ? 1 : 0] : <>{t(lang, "payByCard")} · {money(lang, card.now, order.currency)}</>}</button>{byCard?.rest && <button className="btn-line" name="all" value="1" type="submit">{byCard.rest[lang === "vi" ? 1 : 0]}</button>}</form></div>}
        {pays && !placed.later && <Transfer order={order} owes={owes} shell={shell} />}
        <dl className="co-dl od-dl">
          {row(t(lang, "placedAt"), <time dateTime={new Date(order.at).toISOString()}>{at}</time>)}
          {row(t(lang, "delivery"), <>{wayWords}{placed.to && <><br />{placed.to}</>}</>)}
          {row(t(lang, "pay"), payWords(lang, placed.pay as Pay, pickup))}
          {row(t(lang, "yourOrder"), <ul className="co-lines">{order.lines.map((one) => <li key={one.id}><span className="co-l-name" lang={one.stock ? said : house.lang !== lang ? house.lang : undefined}>{one.stock ? one.words : `${t(lang, "delivery")}: ${wayWords}`}{one.stock && <span className="co-l-q"> × {one.count}</span>}</span><span className="co-price">{money(lang, one.price * one.count, order.currency)}</span></li>)}</ul>)}
          {sum.off > 0 && row(sayPerk(lang, "less"), <span className="co-price text-ok">−{money(lang, sum.off, order.currency)}</span>)}
          {!order.taxIn && sum.tax > 0 && row(t(lang, "tax"), <span className="co-price">{money(lang, sum.tax, order.currency)}</span>)}
          {row(t(lang, "total"), <strong className="co-price">{money(lang, sum.all, order.currency)}</strong>)}
          {pot.paid > 0 && owes > 0 && row(t(lang, "paidPart"), <span className="co-price">{money(lang, pot.paid, order.currency)}</span>)}
          {owes > 0 && row(t(lang, "stillToPay"), <strong className="co-price">{money(lang, owes, order.currency)}</strong>, "od-due")}
        </dl>
        <OrderPerks order={order} shell={shell} />
      </div>
    </section>
  );
}

/** What they need to pay it from their bank: a code for a phone where the bank reads one, and the same in words. */
function Transfer({ order, owes, shell }: { order: Order; owes: number; shell: ShellData }) {
  const lang = shell.lang, { set } = shop(), note = stripDiacritics(order.number).replace(/[^A-Za-z0-9 ]+/g, " ").trim(), bin = vnBankBin(set.scan?.bin), sent = set.scan && bin && order.currency === "VND" ? vietQrPayload({ bankBin: bin, account: set.scan.account, amount: owes, purpose: note }) : null, grid = sent ? code(sent) : null, wide = grid ? grid.length + 8 : 0, v = money(lang, owes, order.currency);
  return (
    <div className="od-pay">
      <h2 className="co-h m-0">{t(lang, "transferTitle")}</h2>
      {grid && <><svg className="od-qr" viewBox={`0 0 ${wide} ${wide}`} role="img" aria-label={t(lang, "codeAlt", { v })} shapeRendering="crispEdges"><rect width={wide} height={wide} fill="#fff" /><path d={codePath(grid)} fill="#000" /></svg><p className="fld-hint">{t(lang, "scanIt")}</p></>}
      <dl className="co-dl od-dl">
        <div><dt>{t(lang, "amount")}</dt><dd><strong className="co-price">{v}</strong></dd></div>
        <div><dt>{t(lang, "transferNote")}</dt><dd className="od-mono"><strong>{note}</strong></dd></div>
        {set.bank?.trim() && <div><dt>{t(lang, "payTo")}</dt><dd className="od-mono whitespace-pre-line">{set.bank.trim()}</dd></div>}
        {set.scan && !set.bank?.trim() && <div><dt>{t(lang, "payTo")}</dt><dd className="od-mono">{[set.scan.name, set.scan.account].filter(Boolean).join(", ")}</dd></div>}
      </dl>
    </div>
  );
}
