// origin: a partner's screen, taken over as code and set on the box.
import { askHref, shop } from "../../../lib/now.ts";
import { t } from "../../../lib/i18n.ts";
import { OwnIcon } from "../../kit/own-icon.tsx";
import { chosenVariant, type BuyView } from "../product-data.ts";
function Arrives({ view }: { view: BuyView }) {
  const { arrives: a, lang } = view;
  if (!a) return null;
  return (
    <p className="-mt-2 m-0 flex items-center gap-2.5 px-4 text-sm leading-snug md:px-5" data-section="stock">
      <OwnIcon mark="truck" bare className="size-8 flex-none" />
      <span className="grid">
        <span className="font-semibold">{t(lang, "arrives", { days: a.days })}</span>
        <span className="text-xs text-mute">{t(lang, a.tomorrow ? "confirmedNext" : "confirmedToday")}</span>
      </span>
    </p>
  );
}
export function Stock({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const item = chosenVariant(view, chosen) ?? view.product.variants.find(one => one.id === view.firstBuy)
  if (item?.supply?.askDays !== undefined) {
    const days = item.supply.askDays, label = [item.label || item.code, t(view.lang, "checkAvailability"), days ? t(view.lang, "askDays", { n: days }) : ""].filter(Boolean).join(" · ")
    const to = shop().set.ask ? askHref(view.lang, view.product.id, t(view.lang, "checkAvailability") + " " + item.code) : view.shell.chats[0]?.href
    return <div data-part="stock" className="px-4 text-sm text-mute md:px-5"><p className="m-0">{to ? <a href={to} data-counter-open={shop().set.ask || undefined} className="font-semibold text-brand">{label}</a> : label}</p></div>
  }
  if (item?.state === "out") {
    return <div className="contents" data-part="stock"><p className="-mt-2 m-0 px-4 text-sm text-mute md:px-5" data-section="stock">{t(view.lang, "outNote")}</p></div>
  }
  const asks = view.product.variants.filter(one => one.supply?.askDays !== undefined)
  if (asks.length || item?.supply?.source === "supplier") return <div data-part="stock" className="px-4 text-sm text-mute md:px-5">
    {item?.supply?.source === "supplier" && t(view.lang, "supplierStock")}
    {asks.map(one => {
      const days = one.supply!.askDays!, label = [one.label || one.code, t(view.lang, "checkAvailability"), days ? t(view.lang, "askDays", { n: days }) : ""].filter(Boolean).join(" · ")
      const to = shop().set.ask ? askHref(view.lang, view.product.id, t(view.lang, "checkAvailability") + " " + one.code) : view.shell.chats[0]?.href
      return <p key={one.id}>{to ? <a href={to} data-counter-open={shop().set.ask || undefined} className="font-semibold text-brand">{label}</a> : label}</p>
    })}
  </div>
  const state = item?.state ?? view.product.state;
  const when = state === "order" ? <p className="-mt-2 m-0 px-4 text-sm text-mute md:px-5" data-section="stock">{t(view.lang, "toOrderNote")}</p> : view.firstBuy ? <Arrives view={view} /> : null;
  return <div className="contents" data-part="stock">{when}</div>;
}
