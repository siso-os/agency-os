// uihub: arc:toast-stack
// The queue of Arc's toast-stack (uiarc.dev, MIT) without its drawing, so an app shows its first page before it fetches what a toast needs
// to move: any screen puts a toast in, `toast-stack.tsx` draws them.
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { told } from "../../touch/index.ts";

export type ToastType = "success" | "info" | "warning" | "error" | "loading";

export interface ToastAction {
  label: string;
  /** Runs the action. The toast closes afterwards unless the handler updates it, so an Undo can morph the toast into its result. */
  onClick: (id: string) => void;
}

export interface ToastOptions {
  /** Reuse an id to update a toast in place instead of stacking a new one. */
  id?: string;
  type?: ToastType;
  title: string;
  description?: string;
  action?: ToastAction;
  /** Optional custom icon or small moment shown instead of the default type glyph. */
  icon?: ReactNode;
  /** Milliseconds before the toast closes itself. Defaults by type; loading toasts wait for an update. Pass Infinity to keep it until closed. */
  duration?: number;
}

export interface ToastStackApi {
  /** Shows a toast and returns its id. */
  toast: (options: ToastOptions) => string;
  /** Morphs a toast in place: icon, copy, and height animate to the new content and its timer restarts. Pass `action: undefined` to remove the action. */
  update: (id: string, patch: Partial<Omit<ToastOptions, "id">>) => void;
  /** Dismisses one toast, or every toast when called without an id. */
  dismiss: (id?: string) => void;
}

export interface ToastStackProviderProps {
  children: ReactNode;
  /** Base lifetime in milliseconds. Warnings and errors stay 1.6 times longer. */
  duration?: number;
  /** Oldest toasts beyond this count are dropped from the queue. */
  limit?: number;
  /** Binds an action when its toast is shown, so it still means that moment when it is pressed. What the bound action returns is shown in the toast's place. */
  bind?: BindAction;
}
export type ToastChange = Partial<Omit<ToastOptions, "id">>;
export type BindAction = (run: ToastAction["onClick"]) => (id: string) => ToastChange | void;

/**
 * The viewport for a toast stack. Render it once inside a `ToastStackProvider` and call `useToastStack()` anywhere below.
 * Use it for short, non-blocking results of what someone just did: new toasts rise from the bottom edge, older ones tuck behind,
 * and hovering or focusing the stack fans it out into a list. Toasts pause while the stack is open or the tab is hidden, and swipe right to dismiss.
 */

export type ToastRecord = { id: string; type: ToastType; title: string; description?: string; icon?: ReactNode; action?: ToastAction; run?: (id: string) => ToastChange | void; duration: number; seq: number; version: number };
export type ToastStore = ToastStackApi & { subscribe: (listener: () => void) => () => void; getSnapshot: () => ToastRecord[]; runAction: (id: string) => void };

/** What went wrong, and what can still be taken back, stays a little longer. */
const durationFor = (type: ToastType, base: number, pressed: boolean) => type === "loading" ? Infinity : pressed || type === "warning" || type === "error" ? base * 1.6 : base;

/** The button that asked for it shows it too: a tick for what went well, a shake for what did not. */
const tellButton = (type: ToastType | undefined) => { if (type === "success") told("done"); else if (type === "error") told("no"); };

function createToastStore(base: number, limit: number, bind?: BindAction): ToastStore {
  let toasts: ToastRecord[] = [];
  let seq = 0;
  const listeners = new Set<() => void>();
  const commit = (next: ToastRecord[]) => { toasts = next; listeners.forEach(listener => listener()); };
  const held = (action: ToastAction | undefined) => action && bind?.(action.onClick);
  const update: ToastStackApi["update"] = (id, patch) => {
    const found = toasts.find(item => item.id === id);
    if (!found) return;
    const type = patch.type ?? found.type;
    const action = "action" in patch ? patch.action : found.action, run = "action" in patch ? held(patch.action) : found.run;
    const record: ToastRecord = { ...found, ...patch, action, run, type, duration: patch.duration ?? durationFor(type, base, !!action), version: found.version + 1 };
    commit(toasts.map(item => item.id === id ? record : item)); tellButton(patch.type);
  };
  const toast: ToastStackApi["toast"] = ({ id, ...options }) => {
    if (id && toasts.some(item => item.id === id)) { update(id, options); return id; }
    const type = options.type ?? "info";
    seq += 1;
    const record: ToastRecord = { ...options, id: id ?? `toast-${seq}`, type, run: held(options.action), duration: options.duration ?? durationFor(type, base, !!options.action), seq, version: 0 };
    commit([record, ...toasts].slice(0, limit)); tellButton(type);
    return record.id;
  };
  const dismiss: ToastStackApi["dismiss"] = id => {
    if (id === undefined) { if (toasts.length) commit([]); return; }
    if (toasts.some(item => item.id === id)) commit(toasts.filter(item => item.id !== id));
  };
  const runAction = (id: string) => {
    const found = toasts.find(item => item.id === id);
    if (!found?.action) return;
    const says = found.run ? found.run(id) : void found.action.onClick(id);
    if (says) return update(id, { action: undefined, ...says });
    if (toasts.find(item => item.id === id)?.version === found.version) dismiss(id);
  };
  return {
    toast, update, dismiss, runAction,
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => toasts,
  };
}

const ToastStackContext = createContext<ToastStore | null>(null);

export function useStore() {
  const store = useContext(ToastStackContext);
  if (!store) throw new Error("Render toast stack consumers inside <ToastStackProvider>.");
  return store;
}

/** Scopes a toast queue to its subtree, so two stacks on one page never share toasts. */
export function ToastStackProvider({ children, duration = 5000, limit = 12, bind }: ToastStackProviderProps) {
  const [store] = useState(() => createToastStore(duration, limit, bind));
  return <ToastStackContext.Provider value={store}>{children}</ToastStackContext.Provider>;
}

/** Shows, updates, and dismisses toasts from anywhere inside the provider. `count` is how many toasts are queued. */
export function useToastStack(): ToastStackApi & { count: number } {
  const store = useStore();
  const count = useSyncExternalStore(store.subscribe, () => store.getSnapshot().length, () => 0);
  return { toast: store.toast, update: store.update, dismiss: store.dismiss, count };
}
