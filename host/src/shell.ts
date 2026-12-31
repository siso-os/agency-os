// One nav for every page of a host: the host's places (BlockHost.places) drawn as the UI kit's side-shell nav
// (packages/ui/kit/shells/side.html), the same rows in the same order on every page, the current one marked. A block
// that draws its own page in the kit's shell (people, atlas, spend) asks the host for its places and draws them with
// kitNav; a host that gives none keeps each block's own rows, as before. Pure: HTML strings, names escaped.

/** One place in a host's nav: a block's page or a tool beside one. `icon` names an icon in the kit's sprite. */
export type BlockPlace = { id: string; name: string; href: string; icon?: string };

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const icon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${esc(name)}"/></svg>`;

/** The places a host gives, checked: a wrong entry is dropped, never drawn. */
export function cleanPlaces(places: unknown): BlockPlace[] {
  if (!Array.isArray(places)) return [];
  return places.flatMap((p) => {
    const x = p as Record<string, unknown> | null;
    const ok = x && typeof x.id === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(x.id) && typeof x.name === "string" && x.name.trim()
      && typeof x.href === "string" && /^(\/(?!\/)|https?:\/\/)/.test(x.href);
    return ok ? [{ id: x.id as string, name: (x.name as string).trim(), href: x.href as string, icon: typeof x.icon === "string" ? x.icon : undefined }] : [];
  }).slice(0, 40);
}

export type KitNav = {
  /** The nav's label (the host's name). */
  label: string;
  /** The side nav's rows: Home, then every place, as <a class="k-nav-row">. */
  rows: string;
  /** The phone dock: Home and the first three places. */
  dock: string;
};

/**
 * The kit's side nav for a host's places. `current` is the id of the place this page belongs to ("home" for the host's
 * home). The markup is the box's own (the box's pages.mjs shell), so every page of a host carries one nav.
 */
export function kitNav(o: { hostName: string; home: string; places: BlockPlace[]; current: string }): KitNav {
  const cur = (id: string) => (o.current === id ? ' aria-current="page"' : "");
  const places = cleanPlaces(o.places);
  const row = (p: BlockPlace) => `<a class="k-nav-row" href="${esc(p.href)}"${cur(p.id)}>${icon(p.icon ?? "circle")}<span>${esc(p.name)}</span></a>`;
  const rows = [`<a class="k-nav-row" href="${esc(o.home)}"${cur("home")}>${icon("house")}<span>Home</span></a>`, ...places.map(row)].join("\n      ");
  const dock = [`<a href="${esc(o.home)}"${cur("home")}>${icon("house")}Home</a>`, ...places.slice(0, 3).map((p) => `<a href="${esc(p.href)}"${cur(p.id)}>${icon(p.icon ?? "circle")}${esc(p.name)}</a>`)].join("\n    ");
  return { label: esc(o.hostName), rows, dock };
}
