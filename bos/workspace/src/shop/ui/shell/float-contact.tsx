// origin: a partner's screen, taken over as code and set on the box.
import { Home, LayoutGrid, ShoppingCart } from "lucide-react";
import type { ReactNode } from "react";
import { ASK } from "../../ask/words.ts";
import { t } from "../../lib/i18n.ts";
import { askHref, shop } from "../../lib/now.ts";
import type { ShellData } from "../../lib/shell.ts";
import { KeeperFace } from "../ask/counter.tsx";
import { cn } from "../kit/cn.ts";
import { OwnIcon, type OwnIconName } from "../kit/own-icon.tsx";
import { dial } from "./header-menus.tsx";
const SLOT = "max-[899px]:pointer-events-auto max-[899px]:flex max-[899px]:min-h-[52px] max-[899px]:min-w-0 max-[899px]:flex-1 max-[899px]:flex-col max-[899px]:items-center max-[899px]:justify-center max-[899px]:gap-[2px] max-[899px]:rounded-control max-[899px]:text-[length:var(--text-xs-px)] max-[899px]:font-semibold max-[899px]:leading-[16px] max-[899px]:no-underline";
const ROUND = "min-[900px]:block min-[900px]:size-[48px] min-[900px]:rounded-full min-[900px]:shadow-pop min-[900px]:transition-[transform] min-[900px]:hover:scale-105 " +
  "min-[900px]:max-[1359px]:translate-x-[32px] min-[900px]:max-[1359px]:hover:translate-x-0 min-[900px]:max-[1359px]:focus-visible:translate-x-0";
const LINE = "size-[22px] shrink-0";
function Slot({ href, word, icon, current = false, round = false, extra, menu = false, help = false, counter = false }:
  { counter?: boolean; href: string; word: string; icon: ReactNode; current?: boolean; round?: boolean; extra?: ReactNode; menu?: boolean; help?: boolean }) {
  return (
    <a href={href} aria-current={current ? "page" : undefined} data-menu-toggle={menu || undefined} data-help-toggle={help || undefined} data-counter-open={counter || undefined}
      className={cn(SLOT, current ? "max-[899px]:text-brand" : "max-[899px]:text-ink", round ? ROUND : "min-[900px]:hidden")}>
      {icon}
      <span className={cn("whitespace-nowrap", current ? "max-[899px]:text-brand" : "max-[899px]:text-ink", round && "min-[900px]:sr-only")}>{word}{extra}</span>
    </a>
  );
}
const Mark = ({ mark }: { mark: OwnIconName }) => <span aria-hidden="true" className="grid size-[24px] place-items-center rounded-full min-[900px]:size-[48px] min-[900px]:bg-card min-[900px]:shadow-pop"><OwnIcon mark={mark} bare className="size-[22px] min-[900px]:size-[32px]" /></span>;
/** The strip at the foot of a phone. On a page with its own buying bar that one stands there instead. */
export function FloatContact({ data, at, bar }: { data: ShellData; at: "home" | "menu" | null; bar: boolean }) {
  const lang = data.lang, area = data.areas.find((one) => one.key === data.area && one.phone) ?? data.areas.find((one) => one.phone), chat = data.chats[0], asks = !!shop().set.ask;
  return (
    <nav data-float aria-label={t(lang, "barLabel")} data-bar={bar || undefined}
      className={cn("fixed z-20 max-[899px]:inset-x-0 max-[899px]:bottom-0 max-[899px]:flex max-[899px]:gap-1 max-[899px]:isolate max-[899px]:pointer-events-none",
        "max-[899px]:before:absolute max-[899px]:before:inset-x-0 max-[899px]:before:bottom-0 max-[899px]:before:-z-10 max-[899px]:before:rounded-t-card max-[899px]:before:bg-card max-[899px]:before:shadow-bar max-[899px]:before:content-['']",
        "max-[899px]:before:top-0 max-[899px]:pt-1",
        "max-[899px]:px-2 max-[899px]:pb-[max(4px,env(safe-area-inset-bottom))]", !bar && "max-[899px]:hidden",
        "min-[900px]:bottom-[max(16px,env(safe-area-inset-bottom))] min-[900px]:right-0 min-[900px]:flex min-[900px]:flex-col min-[900px]:gap-3", !asks && "lg:hidden",
        "min-[900px]:[body:has([data-section=sticky-buy][data-shown])_&]:bottom-[calc(5.25rem+env(safe-area-inset-bottom)+12px)]")}>
      <Slot href={data.homeHref} word={t(lang, "home")} current={at === "home"} icon={<Home aria-hidden="true" className={LINE} strokeWidth={1.7} />} />
      <Slot href={data.allHref} word={t(lang, "menuShort")} current={at === "menu"} menu icon={<LayoutGrid aria-hidden="true" className={LINE} strokeWidth={1.7} />} />
      {data.deals ? <Slot href={`${data.allHref}?sale=1`} word={t(lang, "deals")} icon={<span aria-hidden="true" className="relative -mt-6 grid size-12 place-items-center rounded-full border-2 border-brand bg-card shadow-pop"><OwnIcon mark="gift" bare className="size-8" /></span>} />
        : <Slot href={data.cartHref} word={t(lang, "cart")} icon={<ShoppingCart aria-hidden="true" className={LINE} strokeWidth={1.7} />} />}
      {asks ? <Slot href={askHref(lang)} word={ASK[lang].go} round counter icon={<KeeperFace />} extra={<span className="sr-only">: {ASK[lang].link}</span>} /> : area && <Slot href={`tel:${dial(area.phone)}`} word={t(lang, "callUs")} round help icon={<Mark mark="phone" />} extra={<span className="sr-only"> {area.phone}</span>} />}
      {!asks && chat && <Slot href={chat.href} word={chat.name} round icon={<Mark mark="chat" />} />}
    </nav>
  );
}
