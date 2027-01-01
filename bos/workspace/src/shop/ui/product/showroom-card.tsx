// origin: a partner's screen, taken over as code and set on the box.
import { t } from "../../lib/i18n.ts";
import type { AreaInfo, ShellData } from "../../lib/shell.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { dial } from "../shell/header-menus.tsx";
import { ShopFront } from "../home/visit.tsx";
const CHOSEN = [
  "[html:not([data-area])_&]:bg-card [html:not([data-area])_&]:shadow-card [html[data-area='0']_&]:bg-card [html[data-area='0']_&]:shadow-card",
  "[html[data-area='1']_&]:bg-card [html[data-area='1']_&]:shadow-card",
  "[html[data-area='2']_&]:bg-card [html[data-area='2']_&]:shadow-card",
];
const BTN = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control bg-tint px-3 text-sm font-semibold text-brand no-underline hover:bg-well";
export function ShowroomCard({ shell }: { shell: ShellData }) {
  const lang = shell.lang, areas = shell.areas.flatMap((a) => (a.place ? [{ ...a, place: a.place }] : [])), chat = shell.chats[0];
  if (!areas.length) return null;
  const many = areas.length > 1;
  const only = (a: AreaInfo) => (many ? a.key : undefined);
  return (
    <div className="grid gap-3 rounded-card bg-card p-4 shadow-card" data-section="showroom">
      <div className="flex flex-wrap items-center gap-3">
        <OwnIcon mark="store" className="size-12 flex-none" />
        <div className="grid min-w-0 flex-1">
          <span className="text-xs text-mute">{t(lang, "nearYou")}</span>
          {areas.map((a) => <span key={a.key} className="text-pretty font-semibold" data-area-only={only(a)}>{a.place.label}</span>)}
        </div>
        {many && (
          <fieldset className="m-0 flex flex-none rounded-full border-0 bg-tint p-0.5 max-[479px]:w-full max-[479px]:[&>label]:flex-1">
            <legend className="sr-only">{t(lang, "area")}</legend>
            {areas.map((a) => (
              <label key={a.key} className={`relative grid min-h-11 cursor-pointer place-items-center rounded-full px-3 text-xs font-semibold text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand ${CHOSEN[a.key] ?? ""}`}>
                <input type="radio" name="showroom-area" value={a.key} defaultChecked={a.key === shell.area} data-area-pick className="sr-only" />{a.name}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      {areas.map((a) => (
        <div key={a.key} className="grid gap-3" data-area-only={only(a)} data-showroom-area={a.key}>
          {a.place.pictures.length > 0 && <div className="overflow-hidden rounded-control"><ShopFront pictures={a.place.pictures} open={a.place.open} sizes="(min-width: 900px) 460px, 100vw" /></div>}
          <p className="m-0 text-pretty text-sm text-mute">{a.place.address}{!a.place.pictures.length && a.place.open && <><br />{a.place.open.said}</>}</p>
          <div className="flex flex-wrap gap-2 [&>a]:flex-1 [&>a]:whitespace-nowrap">
            <a className={BTN} href={a.place.map} rel="noopener"><OwnIcon mark="pin" bare className="size-5" />{t(lang, "directions")}</a>
            {a.phone && <a className={BTN} href={`tel:${dial(a.phone)}`} aria-label={`${t(lang, "callUs")} ${a.phone}`}><OwnIcon mark="phone" bare className="size-5" />{t(lang, "callUs")}</a>}
            {chat && <a className={BTN} href={chat.href} rel="noopener"><OwnIcon mark="chat" bare className="size-5" />{chat.name}</a>}
          </div>
        </div>
      ))}
    </div>
  );
}
