// uihub: siso:kit-shell-side
// @siso-blocks/host/web/screen: the boot of a block's built screen (bin/screens.mjs builds one per block that has
// web/screen.tsx, into <block>/dist/, served by a host at /b/<id>). It reads what the host put in the page (ScreenHost,
// the JSON in <script id="block-host">; host/src/screen.ts writes it), draws the kit's side-nav frame with the host's
// places, and renders the block's screen inside it; a host that puts the page in its own kit shell (mountScreen's frame)
// gets the screen bare inside that shell. A host that serves the page unchanged with no places gets the screen with no
// frame and the block's own defaults. This browser entry never imports the Node/server contract (../src/index.ts).
import { StrictMode, useMemo, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Bot, ChartColumn, Circle, FileText, House, LayoutGrid, MessageSquare, Target, Users } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, makeT, useLocale, type Locale,
} from "@siso-blocks/ui";

/** One place in the host's nav: a block's page or a tool beside one. `icon` is one of SCREEN_ICONS' names. */
export type ScreenPlace = { id: string; name: string; href: string; icon?: string };

/** What a host tells a block's built screen (all optional; host/src/screen.ts has the same type for the server). */
export type ScreenHost = {
  /** The host's name, on the frame and in the title. */
  hostName?: string;
  /** The host's sign-in page; a screen sends a signed-out person there with ?next=<this page>. */
  signInPath?: string;
  /** The language the host asks for ("vi" or "en"). The host also writes it into <html lang>, so the kit starts in it. */
  lang?: Locale;
  /** The signed-in person, for the frame's foot. */
  user?: { name: string; role?: string } | null;
  /** The host's places, drawn as the frame's nav. None: no frame. */
  nav?: ScreenPlace[];
  /** The host's home page (default "/"). */
  home?: string;
};

/** A block's screen: its id (the route /b/<id>), its name in both languages and what to draw for a host. */
export type BlockScreen = {
  id: string;
  name: { vi: string; en: string };
  render(host: ScreenHostResolved): ReactNode;
};
export type ScreenHostResolved = Required<Pick<ScreenHost, "hostName" | "signInPath" | "home">> & ScreenHost;

const words = { vi: { home: "Trang chủ", places: "Các trang", menu: "Mở menu" }, en: { home: "Home", places: "Places", menu: "Open the menu" } } as const;
const SCREEN_WORDS = { vi: words.vi, en: words.en };

/** The icon names a host may give a place (lucide names); anything else is a plain dot. */
export const SCREEN_ICONS: Record<string, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  house: House, users: Users, target: Target, "chart-column": ChartColumn, "message-square": MessageSquare,
  "file-text": FileText, "layout-grid": LayoutGrid, bot: Bot,
};

/** The host's JSON from the page, checked field by field: a wrong field is dropped, never trusted. */
export function readScreenHost(text: string | null | undefined): ScreenHost {
  let raw: unknown = null;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max = 200) => (typeof v === "string" && v.trim() && v.length <= max ? v : undefined);
  const path = (v: unknown) => {
    const s = str(v, 2000);
    return s && /^(\/(?!\/)|https?:\/\/)/.test(s) ? s : undefined;
  };
  const out: ScreenHost = {};
  if (str(r.hostName)) out.hostName = str(r.hostName);
  if (path(r.signInPath)) out.signInPath = path(r.signInPath);
  if (path(r.home)) out.home = path(r.home);
  if (r.lang === "vi" || r.lang === "en") out.lang = r.lang;
  const u = r.user as Record<string, unknown> | null | undefined;
  if (u && typeof u === "object" && str(u.name)) out.user = { name: str(u.name)!, role: str(u.role) };
  if (Array.isArray(r.nav)) {
    out.nav = r.nav.flatMap((p) => {
      const x = p as Record<string, unknown>;
      return x && str(x.id, 64) && str(x.name) && path(x.href) ? [{ id: str(x.id, 64)!, name: str(x.name)!, href: path(x.href)!, icon: str(x.icon, 64) }] : [];
    }).slice(0, 40);
  }
  return out;
}

/** The host drew its own shell (the UI kit's .k-app) around the screen's root: the screen draws no frame of its own. */
export const inHostShell = (doc: Document) => doc.getElementById("root")?.closest(".k-app") != null;

const resolve = (h: ScreenHost): ScreenHostResolved => ({ ...h, hostName: h.hostName ?? "Agency OS", signInPath: h.signInPath ?? "/sign-in", home: h.home ?? "/" });

/** The kit's side-nav frame with the host's places; the block's screen fills the rest. */
export function ScreenFrame({ host, screen, children }: { host: ScreenHostResolved; screen: BlockScreen; children: ReactNode }) {
  const locale = useLocale();
  const t = useMemo(() => makeT(SCREEN_WORDS, locale), [locale]);
  const here = `/b/${screen.id}`;
  const nav = host.nav ?? [];
  const name = screen.name[locale];
  const row = (p: ScreenPlace, current: boolean) => {
    const Icon = SCREEN_ICONS[p.icon ?? ""] ?? Circle;
    return (
      <SidebarMenuItem key={p.id}>
        <SidebarMenuButton asChild isActive={current}>
          <a href={p.href} aria-current={current ? "page" : undefined}><Icon aria-hidden /><span>{p.name}</span></a>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <a href={host.home} className="flex h-10 items-center px-2 text-sm font-semibold text-sidebar-foreground">{host.hostName}</a>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t("places")}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {row({ id: "home", name: t("home"), href: host.home, icon: "house" }, false)}
                {nav.map((p) => row(p, p.href === here || p.id === screen.id))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        {host.user ? <SidebarFooter><p className="m-0 truncate px-2 text-xs text-muted-foreground">{host.user.name}</p></SidebarFooter> : null}
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          <SidebarTrigger className="max-md:size-11" aria-label={t("menu")} />
          <nav aria-label={host.hostName} className="flex min-w-0 items-center gap-1.5 text-sm">
            <a href={host.home} className="inline-flex min-h-6 min-w-6 items-center text-muted-foreground hover:text-foreground max-md:min-h-11 max-md:min-w-11">{host.hostName}</a>
            <span aria-hidden className="text-muted-foreground">/</span>
            <span aria-current="page" className="truncate font-medium">{name}</span>
          </nav>
        </header>
        <div className="min-h-0 min-w-0 flex-1">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/**
 * Start a block's screen: read the host's JSON, set the title and render: in the frame when the host gave places, and
 * bare when the host already put the page in its own kit shell (mountScreen's frame: the screen sits in its .k-app).
 */
export function bootScreen(screen: BlockScreen, doc: Document = document): void {
  const host = resolve(readScreenHost(doc.getElementById("block-host")?.textContent));
  const lang = host.lang ?? (doc.documentElement.lang?.toLowerCase().startsWith("en") ? "en" : "vi");
  doc.title = `${screen.name[lang]} · ${host.hostName}`;
  const el = doc.getElementById("root");
  if (!el) throw new Error("the screen's page has no #root");
  createRoot(el).render(
    <StrictMode>
      {host.nav?.length && !inHostShell(doc) ? <ScreenFrame host={host} screen={screen}>{screen.render(host)}</ScreenFrame> : screen.render(host)}
    </StrictMode>,
  );
}

/** A block's fetch to its own JSON routes (same origin, the host's session cookie), as one of four truthful states. */
export type ScreenResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "signedOut"; message: string }
  | { kind: "offline"; message: string }
  | { kind: "error"; status: number; message: string };

const CALL_WORDS = {
  vi: { offline: "Không kết nối được máy chủ.", signedOut: "Phiên đăng nhập đã hết. Đăng nhập lại." },
  en: { offline: "Could not reach the server.", signedOut: "Your session has ended. Sign in again." },
};

export async function screenCall<T>(path: string, init?: RequestInit, locale: Locale = "vi"): Promise<ScreenResult<T>> {
  const w = CALL_WORDS[locale];
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "include",
      ...init,
      headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers as Record<string, string> | undefined) },
    });
  } catch {
    return { kind: "offline", message: w.offline };
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch { /* not JSON */ }
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (res.ok) return { kind: "ok", data: body as T };
  if (res.status === 401) return { kind: "signedOut", message: w.signedOut };
  if ([502, 504].includes(res.status) || (res.status === 500 && !text.trim())) return { kind: "offline", message: w.offline };
  return { kind: "error", status: res.status, message: typeof detail === "string" ? detail : `${res.status} ${res.statusText}`.trim() };
}
