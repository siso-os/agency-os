// origin: a partner's screen, taken over as code and set on the box.
export function ToFree({ line = "", come = 0, hidden = false }: { line?: string; come?: number; hidden?: boolean }) {
  return (
    <span className="grid min-w-0 flex-1 gap-1.5" data-to-free hidden={hidden}>
      <span className="text-pretty text-sm font-semibold text-brand" data-to-free-line>{line}</span>
      <span className="block h-1.5 overflow-hidden rounded-full bg-card" aria-hidden="true">
        <span className="block size-full rounded-full bg-band transition-transform duration-[250ms] ease-out" style={{ transform: `translateX(${come - 100}%)` }} data-to-free-bar />
      </span>
    </span>
  );
}
