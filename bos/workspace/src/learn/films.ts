// origin: siso build. The five short tutorial films from the docs-site video bundle, mapped by page id.
// Videos stay outside the platform repo and are served from `/help-video` on the client host.

export interface HelpFilm {
  id: string
  titleVi: string
  titleEn: string
  durationSec: number
  src: string
  poster: string
  vtt: string
  pages: readonly string[]
  /** Said by a film a demo was given; those of a client's own host are Vietnamese. */
  lang?: 'en' | 'vi'
}

/** A demo has no films of a client's host. Whoever opens one puts the films here that are made of that very company; a demo without any shows none. */
const shownFilms = (): readonly HelpFilm[] => { const all = (globalThis as { __HELP_FILMS__?: unknown }).__HELP_FILMS__; return Array.isArray(all) ? all as HelpFilm[] : [] }

const DEFAULT_BASE = '/help-video'

export function filmBase(): string {
  const custom = (globalThis as { __HELP_VIDEO_BASE__?: unknown }).__HELP_VIDEO_BASE__
  if (typeof custom === 'string' && custom.trim()) return custom.trim().replace(/\/+$/, '')
  return DEFAULT_BASE
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

const RAW_FILMS: readonly Omit<HelpFilm, 'src' | 'poster' | 'vtt'>[] = [
  {
    id: 'dang-nhap',
    titleVi: 'Đăng nhập và xem trang chủ',
    titleEn: 'Sign in and first look',
    durationSec: 51,
    pages: ['door', 'home', 'begin', 'settings', 'people'],
  },
  {
    id: 'ton-kho',
    titleVi: 'Xem tồn kho và nhập hàng',
    titleEn: 'Stock and restocking',
    durationSec: 55,
    pages: ['stock', 'goods', 'buying', 'supply'],
  },
  {
    id: 'ban-hang',
    titleVi: 'Bán hàng và hoá đơn',
    titleEn: 'Making a sale and invoices',
    durationSec: 46,
    pages: ['orders', 'till', 'customers', 'deliver'],
  },
  {
    id: 'duyet',
    titleVi: 'Duyệt yêu cầu',
    titleEn: 'Approvals',
    durationSec: 62,
    pages: ['yes', 'flow'],
  },
  {
    id: 'doanh-thu-cong-no',
    titleVi: 'Doanh thu và công nợ',
    titleEn: 'Money and debts',
    durationSec: 36,
    pages: ['money', 'debts', 'cash', 'bank', 'profit'],
  },
]

export function allFilms(base = filmBase()): HelpFilm[] {
  return RAW_FILMS.map((film) => ({
    ...film,
    src: `${base}/${film.id}.mp4`,
    poster: `${base}/${film.id}.jpg`,
    vtt: `${base}/${film.id}.vi.vtt`,
  }))
}

/** `base` is null in a demo: `shownFilms`, and only one in the language the page is read in. */
export function filmForPage(pageId: string, base: string | null = filmBase(), lang: 'en' | 'vi' = 'vi'): HelpFilm | undefined {
  const key = pageId.trim().toLowerCase()
  if (base === null) return shownFilms().find((film) => film.lang === lang && film.pages.includes(key))
  const found = RAW_FILMS.find((film) => film.pages.includes(key))
  if (!found) return undefined
  return {
    ...found,
    src: `${base}/${found.id}.mp4`,
    poster: `${base}/${found.id}.jpg`,
    vtt: `${base}/${found.id}.vi.vtt`,
  }
}
