// origin: a partner's screen, taken over as code and set on the box. Two views of one place side by side, switched with no script.
import { cn } from "./cn.ts";
const TRACK = "m-0 inline-flex min-w-0 max-w-full overflow-x-auto rounded-full border-0 bg-well px-0.5 py-0 [scrollbar-width:none]";
const TAB = "group/tab relative inline-flex h-11 shrink-0 cursor-pointer select-none items-center px-0.5 text-sm leading-none text-mute no-underline hover:text-ink focus-visible:outline-none";
const THUMB = "inline-flex h-9 items-center whitespace-nowrap rounded-full px-3 transition-[transform,opacity] duration-150 ease-out group-active/tab:translate-y-px group-has-focus-visible/tab:outline-2 group-has-focus-visible/tab:outline-brand group-has-checked/tab:bg-card group-has-checked/tab:font-semibold group-has-checked/tab:text-ink group-has-checked/tab:shadow-card";
export function PairedTabs({ name, legend, items, lang, className }: { name: string; legend: string; items: { value: string; label: string; lang?: string | undefined }[]; lang?: string; className?: string }) {
  return (
    <fieldset className={cn(TRACK, className)}>
      <legend className="sr-only">{legend}</legend>
      {items.map((one, i) => (
        <label key={one.value} className={TAB} lang={one.lang ?? lang}>
          <input type="radio" name={name} value={one.value} defaultChecked={i === 0} className="sr-only" />
          <span className={THUMB}>{one.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
