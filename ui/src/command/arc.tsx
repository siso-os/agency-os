// uihub: arc:command-palette
// Arc command palette (uiarc.dev, MIT), copied 7 Oct 2026 from https://uiarc.dev/r/command-palette.json for the
// Operator's quick jump (UI-HUB swap list); moved from apps/board/src/kit/arc/command-palette in unit K4. Its look, its
// props and its keys stand. Written anew for a search that opens on the person's own work:
// - The best row is lit from the start and at once, so Enter is never a guess, and the lit row moves with the key and not after it.
// - Rows can carry a line, a time and their own answers (Yes and No). An answered row folds away and the next one moves up.
// - A group can stand as faces beside each other, or as drawn pictures.
// - The edge is lit in the look's own colour: once round as it opens, a lift with each letter, round again while something is asked for.
// - The frame follows the height of the list in plain CSS. No row fades in on a letter.
import { useId, useMemo, useRef, useState } from "react";
import { kitT, useKitT } from '../i18n/kit.ts'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { Command as CommandIcon, Search, X } from "lucide-react";
import { matches } from "../format/format.ts";
import "../../css/arc.css";
import styles from "./command.module.css";
import { byFinger, usePhoneWidth } from '../pick/phone.ts'
import { marked } from "./marks.ts";
import { useAfter, useField, useInSight, useKept, useLift, usePlaced, useTop } from "./use-palette.ts";

/** An answer that is given on the row itself. `yes` is also ⌘↵ (Ctrl ↵). */
export interface CommandAction { id: string; label: string; /** What it is called on a phone, where the label has no room. */ short?: string; menu?: boolean; disabled?: boolean; icon?: ReactNode; yes?: boolean; /** It only opens the row, as ↵ does: for a row that has to be read first. */ opens?: boolean; run: () => void }
export interface CommandItem { id: string; label: string; description?: string; group?: string; keywords?: string[]; icon?: ReactNode; shortcut?: string; /** An amount. It stands whole before the line, however little room there is: the name gives way to it. */ sum?: string; /** At the end of the row, quiet: how long it waits, how many. */ note?: string; /** The note says something is late. */ late?: boolean; /** Its name holds the words themselves, so none of them is marked. */ plain?: boolean; /** The words stand in its line and not in its name: they are marked there, so it is seen why it was found. */ inLine?: boolean; /** Answers for this row: they show while it is lit. */ actions?: CommandAction[]; }
/** How a group stands: rows, rows with the line under the name, faces beside each other, or drawn pictures beside each other. */
export type CommandGroupLook = 'rows' | 'tall' | 'faces' | 'pictures'
export interface CommandGroup { look?: CommandGroupLook; /** How many there are in all, beside the heading. */ count?: number; /** What its name is where it stands alone: found alone, a row carries the name of its group at its end, and there is no heading. Under another group's heading it would seem to belong there, so from the first heading on each has its own. Empty: it says nothing. */ alone?: string }
export interface CommandPaletteProps { items: CommandItem[]; placeholder?: string; onSelect?: (item: CommandItem) => void; onClose?: () => void; label?: string; /** Focus the search field on mount, for a palette that opens on demand. */ autoFocus?: boolean; /** The words in the field, where the caller keeps them (somebody speaks them). */ query?: string; /** The words to mark in what was found, where that is not every word in the field. */ marks?: string; /** Every change to the search text. */ onQueryChange?: (query: string) => void; /** The empty state: what it says and what to try. */ emptyTitle?: string; emptyHint?: string; /** Optional drawing or icon shown above the empty state title. */ emptyIcon?: ReactNode; /** One line under the results (a server search in flight, a count). */ footer?: ReactNode; /** The group of an item without one. */ defaultGroup?: string;
  /** Actions that keep the result in place. Touch screens also expose menus on the other rows. */
  actionsFor?: (item: CommandItem) => CommandAction[]
  /** Keep the query, scroll and selection underneath an action picker. */
  panel?: ReactNode
  /** The items are what was found, in their order: nothing is left out or moved here. */ given?: boolean;
  /** How each group stands, by its name. */ groups?: Readonly<Record<string, CommandGroup>>;
  /** Always under what was found, whatever is typed: the way on when nothing fits. ⇧↵ takes it from anywhere. */ last?: CommandItem;
  /** In the field, at its end: a microphone. */ tools?: ReactNode; /** Under the field, over the results: a question of the tools. */ notice?: ReactNode;
  /** Something is asked for: the light goes round the edge until it is here. */ busy?: boolean;
  /** At the foot: what can be started, beside the keys. */ starts?: CommandItem[]; /** What was just done, with the way back: it takes the place of the keys. */ said?: ReactNode;
  /** On a phone it fills the sheet it stands in: the field at the thumb, over the keyboard, and what is found above it. */ sheet?: boolean;
  /** The keys in words, at the foot. Left out: no keys there. */ keys?: { move: string; open: string; yes?: string } }

/** After an answer the next row stands where the finger is: for so long it cannot be answered. */
const REST_MS = 420
const FOLD_MS = 200
const apple = () => typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.platform)

function Marked({ text, asked }: { text: string; asked: string }) {
  const pieces = useMemo(() => (asked.trim() ? marked(text, asked) : null), [text, asked])
  return pieces ? <>{pieces.map((one, n) => (one.hit ? <mark key={n}>{one.text}</mark> : one.text))}</> : <>{text}</>
}

export function CommandPalette({ items, placeholder = kitT('palette.search'), onSelect, onClose, label = kitT('palette.label'), autoFocus = false, query: held, marks, onQueryChange, emptyTitle = kitT('palette.empty'), emptyHint = kitT('palette.hint'), emptyIcon, footer, defaultGroup = kitT('palette.group'), given, groups, last, tools, notice, busy, starts, said, keys, sheet, actionsFor, panel }: CommandPaletteProps) {
  const t = useKitT()
  const inputId = useId();
  const [own, setOwn] = useState("");
  const query = held ?? own;
  const [lit, setLit] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<{ item: CommandItem; group: string; at: number } | null>(null);
  const [resting, setResting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const answersRef = useRef<HTMLDivElement>(null);
  const edgeRef = useRef<HTMLSpanElement>(null);
  const lastPointer = useRef({ x: -1, y: -1 });
  const lastAt = useRef(0);

  const setQuery = (next: string) => { setOwn(next); setLit(null); onQueryChange?.(next); };
  useLift(edgeRef, query);

  const filtered = useMemo(() => (given || !query.trim() ? items : items.filter(item => matches(query, item.label, item.description, item.group, ...(item.keywords ?? [])))), [items, query, given]);
  const grouped = useMemo(() => {
    const all = new Map<string, CommandItem[]>();
    for (const item of filtered) { const group = item.group ?? defaultGroup, had = all.get(group); if (had) had.push(item); else all.set(group, [item]); }
    let headed = false;
    return [...all].map(([name, rows]) => {
      const look = groups?.[name]?.look ?? 'rows' as CommandGroupLook, alone = !headed && given && query.trim() && rows.length === 1 && look === 'rows' ? groups?.[name]?.alone ?? name : undefined;
      if (alone === undefined) headed = true;
      return { name, rows, look, count: groups?.[name]?.count, alone };
    });
  }, [filtered, defaultGroup, groups, given, query]);
  /** In the order they are drawn: that is the order the keys go. */
  const flat = useMemo(() => [...grouped.flatMap(({ rows, look }) => rows.map((item) => ({ item, look }))), ...(last ? [{ item: last, look: 'rows' as CommandGroupLook }] : [])], [grouped, last]);
  // The lit row stays lit while others come and go round it. When it is gone, the one that took its place is.
  const chosen = useRef<{ query: string; id?: string }>({ query: '' })
  const pinned = lit ?? (actionsFor && chosen.current.query === query ? chosen.current.id : undefined)
  const found = pinned == null ? 0 : flat.findIndex(({ item }) => item.id === pinned);
  const at = found >= 0 ? found : actionsFor ? -1 : Math.min(lastAt.current, flat.length - 1);
  const active = flat[at]?.item, activeId = active?.id;
  // A vanished match leaves no target for Enter until an arrow, a pointer or new words choose one.
  useKept(chosen, { query, id: pinned ?? (active === last ? undefined : activeId) })
  useKept(lastAt, Math.max(at, 0));
  const domId = (id: string) => `${inputId}-${encodeURIComponent(id)}`;

  // A finger can't hover a result. Give each other match its menu without nesting controls inside options.
  const phone = usePhoneWidth()
  const more = new Map<string, CommandAction>()
  if (actionsFor && (phone || byFinger())) {
    for (const { item } of flat) if (item !== active) {
      const menu = actionsFor(item).find(one => one.menu)
      if (menu) more.set(item.id, menu)
    }
  }
  const extra = active && actionsFor?.(active)
  const actions = extra?.length ? extra : active?.actions
  const menu = actions?.find(one => one.menu)
  useField(inputRef, autoFocus && !panel);
  const place = usePlaced({ list: listRef, frame: frameRef, scroller: scrollRef, answers: answersRef });
  useInSight(scrollRef, activeId && domId(activeId), `.${styles.last}`);
  useTop(scrollRef, query);
  useAfter(leaving, FOLD_MS, () => setLeaving(null));
  useAfter(resting, REST_MS, () => setResting(false));

  function choose(item: CommandItem) {
    // The second press of a yes would open the row that has just moved up.
    if (resting && !query) return;
    onSelect?.(item);
    if (held === undefined) setQuery("");
    setLit(null);
    inputRef.current?.focus();
  }
  function answer(item: CommandItem, action: CommandAction) {
    if (resting || action.disabled) return;
    if (extra?.length) {
      setLit(item.id)
      action.run()
      inputRef.current?.focus({ preventScroll: true })
      return
    }
    const group = item.group ?? defaultGroup;
    setLeaving({ item, group, at: grouped.find((one) => one.name === group)?.rows.indexOf(item) ?? 0 });
    setResting(true);
    action.run();
    inputRef.current?.focus({ preventScroll: true });
  }
  /** Beside each other stands one step up or down; within them left and right go. */
  function step(by: 1 | -1, within?: boolean) {
    const end = flat.length - 1;
    if (end < 0) return;
    const here = flat[at], flatLook = (n: number) => flat[n]?.look === 'faces' || flat[n]?.look === 'pictures';
    let next = at < 0 ? (by > 0 ? 0 : end) : at + by;
    if (within) { if (!here || !flatLook(next) || flat[next]!.item.group !== here.item.group) return; }
    else {
      if (here && flatLook(at)) while (flat[next] && flat[next]!.item.group === here.item.group) next += by;
      if (next > end) next = 0; else if (next < 0) next = end;
      // Into such a row from below: at its first, as from above.
      if (by < 0 && flatLook(next)) while (next > 0 && flat[next - 1]!.item.group === flat[next]!.item.group) next--;
    }
    setLit(flat[next]!.item.id);
  }
  const stop = (event: ReactKeyboardEvent) => { event.preventDefault(); };
  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    // A Vietnamese word that is still being put together keeps its keys.
    if (event.nativeEvent.isComposing || event.key === 'Process') { event.stopPropagation(); return }
    const look = flat[at]?.look, side = look === 'faces' || look === 'pictures';
    if (event.key === "ArrowDown") { stop(event); step(1); }
    if (event.key === "ArrowUp") { stop(event); step(-1); }
    if (!query && side && (event.key === "ArrowRight" || event.key === "ArrowLeft")) { stop(event); step(event.key === "ArrowRight" ? 1 : -1, true); }
    // Into the row's own answers, one key further on purpose: no key that somebody types with ever says no.
    else if (!query && event.key === "ArrowRight" && active?.actions?.length && !resting) { stop(event); answersRef.current?.querySelector('button')?.focus(); }
    if (!query && event.key === "Home") { stop(event); setLit(flat[0]?.item.id ?? null); }
    if (!query && event.key === "End") { stop(event); setLit(flat.at(-1)?.item.id ?? null); }
    if (event.key === "Enter") {
      stop(event);
      if (event.repeat) return;
      const yes = actions?.find((one) => one.yes);
      if (event.shiftKey && last) choose(last);
      else if (event.metaKey || event.ctrlKey) { if (active && yes) answer(active, yes); }
      else if (active) choose(active);
    }
    if (event.key === "Escape") { stop(event); event.stopPropagation(); if (onClose) onClose(); else if (query) setQuery(""); }
  }
  function handleAnswerKeys(event: ReactKeyboardEvent<HTMLDivElement>) {
    const all = [...event.currentTarget.querySelectorAll('button')], n = all.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowRight") { stop(event); all[Math.min(n + 1, all.length - 1)]?.focus(); }
    if (event.key === "ArrowLeft") { stop(event); if (n <= 0) inputRef.current?.focus(); else all[n - 1]!.focus(); }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { stop(event); inputRef.current?.focus(); step(event.key === "ArrowDown" ? 1 : -1); }
    if (event.key === "Escape") { stop(event); event.stopPropagation(); inputRef.current?.focus(); }
  }
  const row = (item: CommandItem, look: CommandGroupLook, gone?: boolean, of?: string) => {
    const on = !gone && item.id === activeId, asked = item.plain ? '' : marks ?? query
    return <div key={gone ? `gone ${item.id}` : item.id} role="presentation" className={styles.slot} data-gone={gone || undefined}>
      <button id={gone ? undefined : domId(item.id)} className={styles.result} data-look={look} data-lit={on || undefined} data-answers={(on ? actions : item.actions)?.length || undefined} data-commands={on && !!extra?.length || undefined} data-more-button={more.has(item.id) || undefined} type="button" role="option" tabIndex={-1} disabled={gone} aria-selected={on} aria-hidden={gone || undefined} onClick={() => choose(item)} onPointerMove={event => {
        // Ignore the moves browsers make up while the list scrolls under a still pointer, and a finger that scrolls it.
        if (event.pointerType === 'touch' || (event.clientX === lastPointer.current.x && event.clientY === lastPointer.current.y)) return;
        lastPointer.current = { x: event.clientX, y: event.clientY };
        if (!on) setLit(item.id);
      }}><span className={styles.itemIcon} aria-hidden="true">{item.icon ?? <CommandIcon width={16} height={16}/>}</span><span className={styles.resultCopy}><strong><Marked text={item.label} asked={asked} /></strong>{item.sum || item.description ? <small>{item.sum ? <b>{item.sum}</b> : null}{item.sum && item.description ? ' · ' : null}{item.description && item.inLine ? <Marked text={item.description} asked={asked} /> : item.description}</small> : null}</span>{item.note && <span className={styles.note} data-late={item.late || undefined}>{item.note}</span>}{of && !more.has(item.id) && !(on && extra?.length) ? <span className={styles.of} aria-hidden="true">{of}</span> : null}{item.shortcut && <kbd className={styles.shortcut}>{item.shortcut}</kbd>}</button>
    </div>
  };
  const answers = !leaving && !resting ? actions : undefined, command = apple() ? '⌘' : 'Ctrl';

  return <>{panel}<div hidden={!!panel} onKeyDown={event => {
    if (menu && active && !event.altKey && !event.shiftKey && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat && !event.nativeEvent.isComposing) answer(active, menu)
    } else if (event.key === 'Escape' && onClose && !event.defaultPrevented && !event.nativeEvent.isComposing) {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }} className={styles.palette} data-asked={query.trim() ? '' : undefined} data-busy={busy || undefined} data-sheet={sheet || undefined}>
    <span className={styles.edge} aria-hidden="true"><i /></span>
    <span ref={edgeRef} className={styles.lift} aria-hidden="true" />
    <div className={styles.searchRow}>
      <span className={styles.searchIcon}><Search width={18} height={18} strokeWidth={1.75} aria-hidden="true"/></span>
      <label className={styles.visuallyHidden} htmlFor={inputId}>{label}</label>
      <input ref={inputRef} id={inputId} role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls={`${inputId}-results`} aria-describedby={extra?.length ? `${inputId}-actions` : undefined} aria-activedescendant={activeId ? domId(activeId) : undefined} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={handleKeyDown} placeholder={placeholder} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go"/>
      {query ? <button className={styles.clearButton} type="button" aria-label={t('search.clear')} onClick={() => { setQuery(""); inputRef.current?.focus(); }}><X width={15} height={15} aria-hidden="true"/></button> : null}
      {tools ? <span className={styles.tools}>{tools}</span> : null}
      {onClose ? <button className={styles.closeButton} type="button" aria-label={t('palette.close')} onClick={onClose}><span>Esc</span><X width={18} height={18} strokeWidth={1.75} aria-hidden="true" /></button> : null}
    </div>
    {extra?.length ? <span className={styles.visuallyHidden} id={`${inputId}-actions`} role="status">{active?.label} · {extra.map(one => one.label + ' ' + command + (one.menu ? ' K' : ' Enter')).join(', ')}</span> : null}
    {notice ? <div className={styles.notice}>{notice}</div> : null}
    <div ref={frameRef} className={styles.resultsFrame}>
      <div ref={scrollRef} className={styles.results} onScroll={place}>
        <div ref={listRef} className={styles.list}>
          <div id={`${inputId}-results`} role="listbox" aria-label={t('common.results')}>
            {grouped.map(({ name, rows, look, count, alone }) => <div className={styles.group} data-look={look} data-alone={alone === undefined ? undefined : ''} role="group" aria-label={name} key={name}>
              {alone === undefined ? <span className={styles.groupHeading} aria-hidden="true">{name}{count !== undefined && count > rows.length ? <em>{count}</em> : null}</span> : null}
              <div className={styles.cells} role="presentation" data-look={look}>{rows.flatMap((item, n) => [...(leaving?.group === name && leaving.at === n && leaving.item.id !== item.id ? [row(leaving.item, look, true)] : []), row(item, look, false, alone)])}{leaving?.group === name && leaving.at >= rows.length ? row(leaving.item, look, true) : null}</div>
            </div>)}
            {!filtered.length && emptyTitle ? <div key="empty" className={styles.empty} role="presentation"><span data-custom={emptyIcon ? "" : undefined}>{emptyIcon ?? <Search width={20} height={20} aria-hidden="true"/>}</span><strong>{emptyTitle}</strong><small>{emptyHint}</small></div> : null}
            {last ? <div className={styles.last} role="presentation">{row(last, 'rows')}</div> : null}
          </div>
          {flat.map(({ item }) => {
            const one = more.get(item.id)
            return one && <div key={item.id} className={styles.answers} data-for-option={domId(item.id)}>
              <button type="button" className={styles.answer} data-menu="" aria-label={`${one.label}: ${item.label}`} disabled={one.disabled} onClick={() => { setLit(item.id); one.run() }}>{one.icon}</button>
            </div>
          })}
          {/* The answers of the lit row lie over its end. They stand outside the list, which holds nothing but what can be opened. */}
          {answers?.length ? <div key={activeId} ref={answersRef} className={styles.answers} role="group" aria-label={active!.label} onKeyDown={handleAnswerKeys}>{answers.map((one) => <button key={one.id} type="button" disabled={one.disabled} data-menu={one.menu || undefined} aria-keyshortcuts={one.menu ? 'Meta+K Control+K' : one.yes ? 'Meta+Enter Control+Enter' : undefined} onMouseDown={event => event.preventDefault()} className={styles.answer} data-yes={one.yes || undefined} aria-label={`${one.label}: ${[active!.label, active!.sum, active!.description].filter(Boolean).join(', ')}`} onClick={() => (one.opens ? choose(active!) : answer(active!, one))}>{one.icon}{one.menu ? <kbd>{command} K</kbd> : <span data-short={one.short}>{one.label}</span>}</button>)}</div> : null}
        </div>
      </div>
    </div>
    {footer ? <div className={styles.footer}>{footer}</div> : null}
    {keys || starts?.length || said ? <div className={styles.foot}>
      {/* What is pressed here goes away with it, so the field has the keys back first. */}
      <div className={styles.said} role="status" onClickCapture={() => inputRef.current?.focus({ preventScroll: true })}>{said}</div>
      {!said && keys ? <span className={styles.keys} aria-hidden="true"><span><kbd>↑↓</kbd>{keys.move}</span><span><kbd>↵</kbd>{keys.open}</span>{actions?.some((one) => one.yes) && (extra?.length || keys.yes) ? <span><kbd>{command} ↵</kbd>{extra?.find(one => one.yes)?.label ?? keys.yes}</span> : null}</span> : null}
      {starts?.length ? <span className={styles.starts}>{starts.map((one) => <button key={one.id} type="button" className={styles.start} onClick={() => choose(one)}>{one.icon}<span>{one.label}</span></button>)}</span> : null}
    </div> : null}
  </div></>;
}
