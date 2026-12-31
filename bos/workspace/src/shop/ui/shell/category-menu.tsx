// origin: a partner's screen, taken over as code and set on the box.
import { ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import { money, t } from "../../lib/i18n.ts";
import { srcOf } from "../../lib/images.ts";
import { foreign } from "../../lib/now.ts";
import type { MenuItem, ShellData } from "../../lib/shell.ts";
import { Photo } from "../product/photo.tsx";
import { SeeAll } from "../kit/see-all.tsx";
import { cn } from "../kit/cn.ts";
import { BrandTile } from "./brand-tile.tsx";
function Icon({ item, className }: { item: MenuItem; className?: string }) {
  if (!srcOf(item.icon)) {
    return (
      <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-control bg-tint font-display text-sm font-semibold leading-none text-brand", className)}>
        {item.label.trim().slice(0, 1)}
      </span>
    );
  }
  return <span aria-hidden="true" className={cn("size-12 shrink-0 overflow-hidden rounded-sm", className)}><Photo photo={item.icon} sizes="64px" alt="" /></span>;
}
export function CategoryList({ data, className, rows = "min-h-11", most }: { data: ShellData; className?: string; rows?: string; most?: number }) {
  return (
    <ul className={cn("m-0 flex list-none flex-col p-0 py-1", className)}>
      {data.menu.slice(0, most).map((g) => (
        <li key={g.id} className="group/item flex flex-1 flex-col">
          <a href={g.href} aria-current={g.id === data.current ? "page" : undefined}
            className={cn("flex flex-1 items-center gap-3 px-4 text-sm leading-snug text-ink no-underline hover:bg-well hover:text-brand group-focus-within/item:bg-well aria-[current=page]:font-semibold aria-[current=page]:text-brand", rows)}>
            <Icon item={g} />
            <span className="flex-1 py-1.5">{g.label}</span>
            {g.subs.length > 0 && <ChevronRight aria-hidden="true" className="size-4 text-mute" />}
          </a>
          {g.subs.length > 0 && (
            <div className="invisible absolute left-full top-0 z-40 min-h-full w-[300px] border border-line bg-paper p-5 opacity-0 shadow-lift transition-opacity duration-150 group-hover/item:visible group-hover/item:opacity-100 group-focus-within/item:visible group-focus-within/item:opacity-100">
              <p className="m-0 mb-2 font-semibold text-ink">{g.label}</p>
              <ul className="m-0 list-none p-0" aria-label={t(data.lang, "subsOf", { name: g.label })}>
                {g.subs.map((s) => (
                  <li key={s.href}><a href={s.href} className="flex min-h-9 items-center text-sm text-ink no-underline hover:text-brand hover:underline">{s.label}</a></li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
      <li className="flex flex-1 flex-col">
        <a href={data.allHref} className={cn("flex flex-1 items-center gap-3 px-4 text-sm font-semibold text-brand no-underline hover:bg-well", rows)}>
          <span aria-hidden="true" className="size-6" />{t(data.lang, "allProducts")}<ChevronRight aria-hidden="true" className="ml-auto size-4" />
        </a>
      </li>
    </ul>
  );
}
export function HomeMenu({ data, most }: { data: ShellData; most?: number }) {
  return (
    <nav aria-label={t(data.lang, "menuTitle")} className="relative hidden rounded-card border border-line bg-card lg:flex lg:flex-col" data-home-menu>
      <CategoryList data={data} rows="min-h-[56px]" className="flex-1" most={most} />
    </nav>
  );
}
export function MegaMenu({ data }: { data: ShellData }) {
  return (
    <details className="group/menu" data-menu data-menu-desk data-close-outside>
      <summary data-menu-open aria-label={t(data.lang, "menuOpen")}
        className="hidden h-[52px] shrink-0 cursor-pointer list-none items-center gap-2 rounded-control bg-paper/15 pl-2 pr-3 text-[length:var(--text-sm-px)] font-semibold text-cream hover:bg-paper/25 lg:inline-flex [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-control bg-card"><LayoutGrid className="size-5 text-brand" strokeWidth={1.8} /></span>{t(data.lang, "menuShort")}
        <ChevronDown aria-hidden="true" className="size-4 transition-[transform] group-open/menu:rotate-180" />
      </summary>
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] top-[var(--hd-h)] z-40 flex bg-card text-ink lg:bottom-auto lg:left-1/2 lg:right-auto lg:max-h-[calc(100dvh-var(--hd-h)-24px)] lg:w-[min(1232px,calc(100vw-2*var(--pad)))] lg:-translate-x-1/2 lg:overflow-hidden lg:rounded-b-block lg:shadow-pop">
        <nav aria-label={t(data.lang, "menuTitle")} className="flex min-h-0 w-full" data-mega>
          {data.menu.slice(0, 16).map((g, i) => <input key={g.id} type="radio" name="mega" id={`mega-${i}`} defaultChecked={i === 0} className="sr-only" />)}
          <ul className="m-0 w-[96px] shrink-0 list-none overflow-y-auto overscroll-contain bg-well p-0 lg:w-[240px] lg:p-2" data-mega-rail>
            {data.menu.slice(0, 16).map((g, i) => (
              <li key={g.id}>
                <label htmlFor={`mega-${i}`} className="flex cursor-pointer flex-col items-center gap-1 px-1 py-3 text-center text-[length:var(--text-xs-px)] font-semibold leading-tight lg:flex-row lg:gap-3 lg:rounded-control lg:px-3 lg:py-2 lg:text-left lg:text-[length:var(--text-sm-px)]">
                  <Icon item={g} className="size-[44px] lg:size-[40px]" />{g.label}
                </label>
              </li>
            ))}
          </ul>
          <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain" data-mega-panes>
            {data.menu.slice(0, 16).map((g) => (
              <section key={g.id} aria-label={g.label} className="hidden p-4 lg:p-6">
                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="m-0 text-[length:var(--text-base-px)] font-semibold">{g.label}</h3>
                      <SeeAll href={g.href}>{t(data.lang, "viewAll")}</SeeAll>
                    </div>
                    <ul className="m-0 grid list-none grid-cols-3 gap-x-2 gap-y-4 p-0 lg:grid-cols-4">
                      {g.subs.map((s) => (
                        <li key={s.href}>
                          <a href={s.href} className="flex flex-col items-center gap-1.5 text-center text-[length:var(--text-xs-px)] leading-tight text-ink no-underline hover:text-brand">
                            <span className="grid size-[64px] place-items-center overflow-hidden rounded-card bg-well p-1.5">
                              <Photo photo={s.photo} sizes="64px" alt="" />
                            </span>
                            {s.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="max-lg:mt-6">
                    {g.brands.length > 0 && (
                      <>
                        <h3 className="m-0 mb-3 text-[length:var(--text-base-px)] font-semibold">{t(data.lang, "menuBrands")}</h3>
                        <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
                          {g.brands.map((b) => (
                            <li key={b.name}><BrandTile name={b.name} href={b.href} className="h-[48px]" /></li>
                          ))}
                        </ul>
                      </>
                    )}
                    {g.deals.length > 0 && (
                      <>
                        <h3 className="m-0 mb-1 mt-6 text-[length:var(--text-base-px)] font-semibold">{t(data.lang, "menuDeals")}</h3>
                        <ul className="m-0 list-none p-0">
                          {g.deals.map((d) => (
                            <li key={d.href}><a href={d.href} className="flex items-center gap-3 border-b border-line py-2 text-ink no-underline hover:text-brand">
                              <span className="grid size-[56px] shrink-0 place-items-center overflow-hidden rounded-control bg-well">
                                <Photo photo={d.photo} sizes="64px" alt="" />
                              </span>
                              <span className="min-w-0">
                                <span className="line-clamp-2 text-[length:var(--text-sm-px)] font-semibold">{d.name}</span>
                                <span className="text-[length:var(--text-sm-px)] font-bold tabular-nums text-sale">{money(data.lang, d.price)}</span>{" "}
                                <s className="text-[length:var(--text-xs-px)] tabular-nums text-mute">{money(data.lang, d.was)}</s>
                              </span>
                            </a></li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>
        </nav>
      </div>
    </details>
  );
}
