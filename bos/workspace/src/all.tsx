// origin: siso build. Every module of the workspace. A business's own stand in `own/<name>/block.tsx`, not here (own/block.ts), and are found there.
import { Building2, Layers, BadgeCheck, BookOpenText, Bot, Clapperboard, FileText, Flag, House, PackagePlus, Megaphone, MessageCircle, Newspaper, PhoneCall, Settings as Gear, ShoppingCart, Store, Sun, Table2, TrendingUp, UsersRound } from 'lucide-react'
import { late } from './base/late.ts'
import type { GatheredPageModule } from './base/gather.ts'
import type { Lang } from './base/kind.ts'
import { askIn, callsNow } from './asks-late.ts'
import { wearing } from './base/marked.tsx'
import type { Module } from './modules.tsx'
import * as GATHERED_PAGES from './pages.tsx'
import { among } from './own/block.ts'
import { ownBlocks } from './own/find.ts'
import { insideOf, isQuiet, unreadIn } from './talk/room-read.ts'


/** The words after a module that are its own tabs, and so no step in. */
const tabbed = (...tabs: string[]) => ([first, ...more]: string[]) => (!first || tabs.includes(first) ? 0 : 1 + more.length)

/** Every module in `kinds.ts` that declares a `page` must have its row in `pages.tsx`. */
type PageFactory = (lang: Lang, t: (en: string, vi: string) => string) => Module
const GATHERED_PAGE_MAP: Record<GatheredPageModule, PageFactory> = GATHERED_PAGES

/** The modules in the house's language. */
export const modulesFor = (lang: 'en' | 'vi'): Module[] => among(places(lang), ownBlocks(lang)).map(wearing)
const places = (lang: 'en' | 'vi'): Module[] => { const t = (en: string, viet: string) => (lang === 'vi' ? viet : en); return [
  { id: 'home', label: t('Home', 'Trang chủ'), icon: <House />, page: late(() => import('./home/home.tsx')), bleed: true, farTexts: true },
  { id: 'day', label: t('My day', 'Việc của tôi'), short: t('My day', 'Hôm nay'), icon: <Sun />, page: late(() => import('./mine/day.tsx')), bleed: true},
  { id: 'xin', mark: 'supply', label: t('Ask to sell', 'Xin bán'), icon: <PackagePlus />, page: late(() => import('./supply/bare-page.tsx')), deep: () => 0, bleed: true },
  { id: 'calls', label: t('Call today', 'Gọi hôm nay'), short: t('Calls', 'Gọi điện'), icon: <PhoneCall />, page: late(() => import('./calls/calls.tsx')), deep: () => 0, bleed: true, waits: callsNow },
  { id: 'shop', label: t('Shop', 'Cửa hàng web'), short: t('Shop', 'Cửa hàng'), icon: <ShoppingCart />, page: late(() => import('./shop-desk/desk.tsx'), 'large'), bleed: true, deep: ([at, ...more]) => (at === 'rooms' ? more.length : 0) },
  { id: 'tables', label: t('Tables', 'Bảng'), icon: <Table2 />, page: late(() => import('./tables/tables.tsx')), deep: ([id, at]) => (!id ? 0 : ['row', 'remind', 'count', 'order'].includes(at ?? '') ? 2 : 1), bleed: true, asks: askIn(lang, 'tables')},
  { id: 'talk', label: t('Chat', 'Trò chuyện'), icon: <MessageCircle />, page: late(() => import('./talk/talk.tsx')), whole: ([id]) => !!id && id !== 'later', bleed: true, waits: (box) => box.all('room').filter((one) => !isQuiet(one, box.me) && insideOf(box, one).includes(box.me)).reduce((n, one) => n + unreadIn(box, one), 0)},
  { id: 'paper', label: t('Morning paper', 'Báo sáng'), short: t('Paper', 'Báo'), icon: <Newspaper />, page: late(() => import('./paper/paper.tsx')), deep: () => 0, bleed: true, aside: true },
  { id: 'story', label: t('The day', 'Một ngày'), icon: <Clapperboard />, page: late(() => import('./story/story.tsx')), bleed: true },
  { id: 'agents', label: t('Agents', 'Trợ lý'), icon: <Bot />, page: late(() => import('./agents/agents.tsx')), bleed: true, asks: askIn(lang, 'agents')},
  { id: 'cash', label: t('Cash book', 'Sổ quỹ'), icon: <BookOpenText />, page: late(() => import('./cash/cash.tsx')), bleed: true, deep: (path) => Number(path.length > 1) },
  { id: 'yes', label: t('Approvals', 'Duyệt'), icon: <BadgeCheck />, page: late(() => import('./yes/yes.tsx')), deep: ([at]) => Number(!!at && at !== 'said' && at !== 'rules'), bleed: true, asks: askIn(lang, 'yes'), gathers: true },
  { id: 'adverts', label: t('Adverts', 'Quảng cáo'), icon: <TrendingUp />, page: late(() => import('./marketing/adverts/adverts.tsx')), bleed: true, deep: ([at]) => Number(at === 'at')},
  { id: 'words', label: t('Product words', 'Mô tả sản phẩm'), icon: <FileText />, page: late(() => import('./marketing/copy/page.tsx')), bleed: true, deep: ([, id]) => Number(!!id), asks: askIn(lang, 'words') },
  { id: 'posts', label: t('Posts', 'Đăng bài'), icon: <Megaphone />, page: late(() => import('./marketing/posts.tsx')), bleed: true, deep: ([at]) => Number(at === 'at' || at === 'new'), asks: askIn(lang, 'posts')},
  { id: 'people', label: t('People', 'Mọi người'), icon: <UsersRound />, page: late(() => import('./people/people.tsx')), deep: tabbed('chart', 'teams', 'logins'), bleed: true, asks: askIn(lang, 'people')},
  { id: 'company', label: t('Company', 'Công ty'), icon: <Building2 />, page: late(() => import('./departments/company.tsx')), bleed: true },
  { id: 'dept', label: t('Department', 'Phòng ban'), icon: <Layers />, aside: true, deep: () => 0, page: late(() => import('./departments/dept.tsx')), bleed: true },
  ...(Object.values(GATHERED_PAGE_MAP) as PageFactory[]).map((make) => make(lang, t)),
  { id: 'problems', label: t('Problems', 'Sự cố'), icon: <Flag />, aside: true, bleed: true, deep: () => 0, page: late(() => import('./snags/snags.tsx')), asks: askIn(lang, 'snags')},
  { id: 'begin', label: t('Start a business', 'Bắt đầu'), icon: <Store />, aside: true, bleed: true, page: late(() => import('./ready/ready.tsx')) },
  { id: 'print', label: t('Papers', 'Giấy tờ'), icon: <FileText />, aside: true, bleed: true, deep: () => 0, page: late(() => import('./print/print.tsx')) },
  { id: 'settings', label: t('Settings', 'Cài đặt'), icon: <Gear />, aside: true, bleed: true, page: late(() => import('./settings/page.tsx')), asks: askIn(lang, 'settings') },
] }
