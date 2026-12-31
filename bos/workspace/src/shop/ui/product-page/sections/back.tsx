// origin: siso build. What of a product is sold out: that the last ones are kept for other orders, and a place to leave a number or an address, so that
// somebody tells them once when it is back. It works without the script, and says the same whoever asks: who waits for what is nobody's to find out.
import { BellRing, Check, ChevronDown } from "lucide-react";
import { t } from "../../../lib/i18n.ts";
import { foreign, href } from "../../../lib/now.ts";
import type { BuyView } from "../product-data.ts";
import { ADD_CLASS } from "./buy.tsx";
const FIELD = "min-h-12 w-full min-w-0 rounded-control bg-well px-3.5 text-base";
export function Back({ view }: { view: BuyView }) {
  const { lang, product: p, missing: { all, open, asks, told } } = view, kept = all.filter((one) => one.kept), many = p.variants.length > 1;
  if (!all.length || (!asks && !kept.length)) return null;
  const note = kept.length ? <p className="m-0 text-sm text-mute">{many ? <span lang={foreign(lang)}>{kept.map((one) => one.label).join(", ")}: </span> : null}{t(lang, "keptNote")}</p> : null;
  if (!asks) return <div className="px-4 md:px-5" data-section="back">{note}</div>;
  if (told === "yes") return <p id="back" className="m-0 flex items-start gap-2.5 px-4 text-sm font-semibold md:px-5" role="status" data-section="back"><Check aria-hidden="true" className="size-5 flex-none text-brand" />{t(lang, "backDone")}</p>;
  return (
    <details id="back" className="group/back px-4 md:px-5" open={open || undefined} data-section="back">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <BellRing aria-hidden="true" className="size-5 flex-none text-brand" /><span className="flex-1">{t(lang, many && view.firstBuy ? "backSome" : "backTitle")}</span>
        <ChevronDown aria-hidden="true" className="size-5 flex-none text-mute transition-transform group-open/back:rotate-180" />
      </summary>
      <form className="grid gap-3 pt-2" action={href(lang, "back")} method="post">
        {note}
        {all.length > 1
          ? <label className="grid gap-1 text-sm font-semibold">{p.choice || t(lang, "chooseOption")}<select name="id" className={FIELD} lang={foreign(lang)}>{all.map((one) => <option key={one.id} value={one.id}>{one.label || p.name}</option>)}</select></label>
          : <input type="hidden" name="id" value={all[0]!.id} />}
        <label className="grid gap-1 text-sm font-semibold">{t(lang, "backReach")}
          <input name="reach" required maxLength={120} autoComplete="email" className={FIELD} aria-invalid={told === "reach" || undefined} aria-describedby={told === "reach" ? "back-wrong" : undefined} />
        </label>
        {told === "reach" && <p id="back-wrong" className="-mt-1 m-0 text-sm font-semibold text-sale" role="alert">{t(lang, "backWrong")}</p>}
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
        <label className="flex min-h-11 items-start gap-2.5 text-sm"><input type="checkbox" name="yes" value="1" required className="mt-0.5 size-5 flex-none accent-brand" /><span>{t(lang, "backYes", { shop: view.shell.name })}</span></label>
        <button type="submit" className={`${ADD_CLASS} px-3`}>{t(lang, "backSend")}</button>
      </form>
    </details>
  );
}
