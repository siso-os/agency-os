// origin: a partner's screen, taken over as code and set on the box.
import { Check, LayoutGrid } from "lucide-react";
import { t } from "../../lib/i18n.ts";
import { foreign, type Lang } from "../../lib/now.ts";
import { cn } from "../kit/cn.ts";
import { Photo } from "../product/photo.tsx";
import type { ChooseBy } from "./list-data.ts";
const TILE = "group/tile relative flex min-h-11 min-w-0 flex-col items-center gap-0.5 overflow-hidden rounded-control bg-well px-1 pb-1.5 pt-1.5 text-center md:gap-1 md:rounded-card md:py-2 leading-tight text-ink no-underline hover:brightness-95 xl:flex-row xl:gap-2.5 xl:px-2.5 xl:py-2 xl:text-left aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-brand aria-[current=page]:shadow-[inset_0_0_0_1.5px_var(--color-brand)]";
const WELL = "grid size-11 shrink-0 place-items-center md:size-14 xl:size-12";
const MD_COLS: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5", 6: "md:grid-cols-6" };
function keepLast(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length < 3 || [...words.at(-1)!].length > 6) return name;
  let k = words.length - 1, tail = words[k]!;
  while ([...tail].length <= 6 && k > 1) tail = `${words[--k]} ${tail}`;
  return `${words.slice(0, k).join(" ")} ${tail}`;
}
function Tick() {
  return (
    <span aria-hidden="true" className="absolute right-0 top-0 hidden size-5 place-items-center rounded-bl-control bg-brand text-on-brand group-aria-[current=page]/tile:grid">
      <Check className="size-3" strokeWidth={3} />
    </span>
  );
}
export function ChooseByPanel({ lang, choose }: { lang: Lang; choose: ChooseBy }) {
  const groups = !choose.all;
  const tile = cn(TILE, groups ? "text-sm" : "text-xs lg:text-sm");
  // On a phone four lie side by side. Where the fifth would be left alone under them, the way to all of them is a row of its own instead.
  const n = choose.tiles.length + (choose.all ? 1 : 0), rows = Math.ceil(n / 6), alone = !!choose.all && n % 4 === 1;
  return (
    <section aria-labelledby="choose-by" className="mt-3 rounded-card bg-card p-3 shadow-card lg:p-4" data-choose>
      <h2 id="choose-by" className="m-0 text-base font-semibold text-ink lg:text-xl">{choose.title}</h2>
      <div className={cn("mt-2 grid gap-2 lg:gap-3", groups ? "grid-cols-3" : "grid-cols-4 max-[359px]:grid-cols-2", MD_COLS[Math.ceil(n / rows)])}>
        {choose.all && (
          <a href={choose.all.href} aria-current={choose.all.current ? "page" : undefined} className={cn(tile, alone && "max-md:col-span-full max-md:flex-row max-md:justify-center max-md:gap-2 max-md:py-0")}>
            <span className={cn(WELL, "text-brand", alone && "max-md:size-6")}><LayoutGrid aria-hidden="true" className={cn("size-8 xl:size-7", alone && "max-md:size-5")} strokeWidth={1.75} /></span>
            <span className="min-w-0 text-pretty">{choose.all.label}</span>
            <Tick />
          </a>
        )}
        <ul className="contents" aria-label={choose.title} data-subs>
          {choose.tiles.map((one) => (
            <li key={one.href} className="contents">
              <a href={one.href} aria-current={one.current ? "page" : undefined} className={tile}>
                <span className={WELL}>{one.photo && <Photo photo={one.photo} sizes="120px" alt="" />}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-pretty" lang={foreign(lang)}>{keepLast(one.label)}</span>
                  <span className="hidden text-xs font-normal text-mute lg:block">{t(lang, "items", { n: one.n })}</span>
                </span>
                <Tick />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
