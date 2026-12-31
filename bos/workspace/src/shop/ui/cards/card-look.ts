// origin: a partner's screen, taken over as code and set on the box.
export const GRID_GAP = "gap-(--grid-gap) lg:gap-(--grid-gap-lg)";
export const RAIL_SNAP = "snap-x snap-mandatory [&>*]:snap-start";
export const CARD = "group/card relative flex h-full flex-col overflow-hidden rounded-card bg-card shadow-(--card-edge) no-underline hover:shadow-pop";
const TAG_BASE = "inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-tag text-xs leading-none";
export const KIT_TAGS = {
  sale: `${TAG_BASE} bg-sale px-2 font-semibold text-on-brand`,
  save: `${TAG_BASE} bg-tint px-2 text-brand-deep`,
  stock: `${TAG_BASE} text-ok before:block before:size-1.5 before:shrink-0 before:rounded-full before:bg-ok before:content-['']`,
};
export const TAG = `absolute left-2 top-2 z-[1] ${TAG_BASE.replace("text-xs", "text-[length:var(--text-deal)]")} bg-(--deal-bg) px-2 font-semibold text-(color:--deal-fg)`;
export const PHOTO = "relative block aspect-square overflow-hidden bg-card";
export const BODY = "flex flex-1 flex-col px-(--card-pad) pb-3";
export const BRAND = "block min-h-4 truncate text-xs font-semibold leading-4 text-mute";
export const NAME = "mt-1 line-clamp-2 h-[2.75em] text-balance text-sm font-semibold leading-snug text-ink [@media(hover:hover)]:group-hover/card:text-brand";
export const PRICE = "m-0 mt-2 flex min-h-10 flex-col";
export const NOW = "price-now whitespace-nowrap text-[length:var(--text-price)] font-bold leading-6 tabular-nums";
export const WAS = "block whitespace-nowrap text-xs leading-4 tabular-nums text-mute";
export const SLOT = "mt-1.5 flex h-6 min-w-0 items-center";
export const STOCK_OK = KIT_TAGS.stock;
export const STOCK = "inline-flex items-center gap-1.5 whitespace-nowrap text-xs";
export const STOCK_TEXT: Record<string, string> = { in: "text-ok", order: "text-wait", out: "text-mute" };
export const DOT: Record<string, string> = { in: "bg-ok", order: "bg-wait", out: "ring-1 ring-mute" };
