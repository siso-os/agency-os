// origin: a partner's screen, taken over as code and set on the box.
import { offOf } from "../../goods.ts";
import type { Lang } from "../../lib/now.ts";
import { money, t } from "../../lib/i18n.ts";
import { cn } from "../kit/cn.ts";
type Props = { lang: Lang; price: number | null; was: number | null; size?: "card" | "page"; stack?: boolean; className?: string };
export const PRICE = "whitespace-nowrap tabular-nums";
const BIG_PRICE = "tabular-nums [overflow-wrap:anywhere]";
export { offOf };
export function Price({ lang, price, was, size = "card", stack = false, className }: Props) {
  const page = size === "page";
  return (
    <p className={cn("m-0 flex", stack ? "flex-col items-end text-right" : "flex-wrap items-baseline gap-x-2 gap-y-0.5", className)} data-price>
      {price === null ? (
        <span className={cn("font-semibold", page ? "text-3xl leading-tight" : "text-base")}>{t(lang, "askPrice")}</span>
      ) : (
        <>
          <span className="sr-only">{t(lang, "now")}: </span>
          <span className={cn("price-now tabular-nums", page ? BIG_PRICE : PRICE, page ? "text-3xl font-semibold leading-tight" : "text-base font-semibold", page && was !== null && was > price && "text-sale")}>{money(lang, price)}</span>
          {was !== null && was > price && (
            <>
              <span className="sr-only">{t(lang, "was")}: </span>
              <s className={cn(PRICE, "text-sm text-mute")}>{money(lang, was)}</s>
            </>
          )}
        </>
      )}
    </p>
  );
}
