// origin: a partner's screen, taken over as code and set on the box.
import { canBuy, type Variant } from "../../goods.ts";
import { foreign, type Lang } from "../../lib/now.ts";
import { money, t } from "../../lib/i18n.ts";
import { Check } from "lucide-react";
import { cn } from "../kit/cn.ts";
import { Photo } from "./photo.tsx";
import { PRICE } from "./price.tsx";
type Props = {
  lang: Lang; option: Variant; photos: string[];
  priced: boolean;
  choose: { form: string; checked: boolean } | null;
};
function Name({ label }: { label: string }) {
  const words = label.trim().split(/\s+/);
  if (words.length < 3) return <>{label}</>;
  return <>{words.slice(0, -2).join(" ")} <span className="inline-block max-w-full">{words.slice(-2).join(" ")}</span></>;
}
const TILE ="relative flex min-h-15 items-center gap-2.5 rounded-control bg-well py-2 pl-2 pr-3 text-left";
const OFF = "bg-[repeating-linear-gradient(135deg,var(--color-well)_0_6px,var(--color-card)_6px_12px)] text-mute";
export function OptionTile({ lang, option: v, photos, priced, choose }: Props) {
  const vi = foreign(lang);
  const photo = v.photoAt >= 0 ? photos[v.photoAt] : undefined;
  const off = !canBuy(v);
  const note = v.supply?.askDays !== undefined ? t(lang, "checkAvailability") : v.state === "out" ? t(lang, "stateOut") : v.state === "order" ? t(lang, "stateOrder") : !priced && v.price === null ? t(lang, "askPrice") : null;
  const body = (
    <>
      {choose && (
        <input type="radio" name="add" value={v.id} form={choose.form} defaultChecked={choose.checked} disabled={off}
          data-option-pick className="peer sr-only" />
      )}
      {choose && (
        <span aria-hidden="true" className="absolute right-1 top-1 hidden size-4 place-items-center rounded-full bg-brand text-on-brand peer-checked:grid peer-focus:[animation:mo-tick_150ms_var(--ease-out)]" data-tick>
          <Check className="size-2.5" strokeWidth={3.5} />
        </span>
      )}
      {photo && (
        <span className={cn("size-11 flex-none overflow-hidden rounded-tag bg-card", off && "opacity-50 grayscale")}>
          <Photo photo={photo} sizes="64px" alt="" className="p-0.5" />
        </span>
      )}
      <span className={cn("grid min-w-0 flex-1 gap-0.5 leading-snug", priced && "grid-rows-[1fr_auto] self-stretch")}>
        <span className="grid content-end gap-0.5">
          <span className="text-balance text-sm font-semibold [overflow-wrap:anywhere]" lang={vi}><Name label={v.label} /></span>
          {note && <span className="text-xs" data-option-note>{note}</span>}
        </span>
        {priced && <span className={cn(PRICE, "text-xs font-medium text-mute")} data-option-price>{v.price !== null ? money(lang, v.price) : t(lang, "askPrice")}</span>}
      </span>
    </>
  );
  if (!choose) return <li className={cn(TILE, off && OFF)} data-option={v.id} data-state={v.state}>{body}</li>;
  return (
    <label className={cn(TILE, off ? cn("cursor-default", OFF)
      : "cursor-pointer transition-colors hover:bg-tint has-checked:bg-tint has-checked:shadow-[inset_0_0_0_1.5px_var(--color-brand)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand")}
      data-option={v.id} data-state={v.state}>
      {body}
    </label>
  );
}
