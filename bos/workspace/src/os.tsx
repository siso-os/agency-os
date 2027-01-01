// origin: siso build. The whole workspace: a sheet in a dark frame. The top edge is the same on every page: the places, and at its end
// who is here, the search, the news and you. What only one page has stands on that page.
import { AskSign } from '@siso-blocks/bos/ui'
import { useReply } from './ask/sign.ts'
import { useHoldSpace } from './ask/use-hold-space.ts'
import { PlacesBar } from './own/places-bar.tsx'
import { ContactMarks } from './base/bust.tsx'
import { PagePicture, useFamily } from './base/art.tsx'
import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Bell, CircleHelp, CloudOff, Eye, Flag, History, KeyRound, LifeBuoy, LogOut, MessagesSquare, RotateCcw, Search, Settings, SlidersHorizontal, Smartphone, UserRound, UsersRound } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle, SkeletonText, Tips, ToastProvider, useToast } from '@siso-blocks/bos/ui'
import { ClockContext, DaySky, Face, LogoMark, NotchFrame, groundOf, movePlace, placeIcon, isWord, squareOf, useAfter, useListen, type AccountMenuProps, type Availability, onFrame } from '@siso-blocks/bos'
import type { SceneryName } from '@siso-blocks/bos/scenery'
import { Who } from './agents/face.tsx'
import { TurnIcon } from './base/art.tsx'
import { NotHere } from './base/nothing.tsx'
import { useHeld, useSought, useTold } from './base/held.ts'
import { Box, BoxContext, useAll, useBox, useHouse, useKept, useMe, usePeople, useSaving } from './base/box.ts'
import { ownUndo, undoSays } from './base/own-undo.ts'
import { Catch } from './base/catch.tsx'
import { keepIcon, useApp, useDevice } from './base/app.ts'
import { late, useAhead, useWarm } from './base/late.ts'
import { PageOutline } from './base/page-outline.tsx'
import { dailyFor } from './shell/job-menu.ts'
import { sideOrder, thumbTop, topRows } from './shell/rows.ts'
import { yourMenu } from './shell/index.ts'
import { useDeptLens } from './shell/use-dept-lens.ts'
import { sellsHere, useToday } from './today/is.ts'
import { Pen } from './docs/capture-button.tsx'
import { News } from './bell/bell.tsx'
import { waitFor } from './base/far.ts'
import { PAGED, type Start, type House, type Person, type Source } from './base/model.ts'
import { GLYPHS, Glyph, readGlyph } from './base/glyph.tsx'
import { hrefOf, rowName } from './base/href.ts'
import { noteBeen } from './find-been.ts'
import { pageName } from './base/title.ts'
import { askWhat, useAskWhat } from './snags/open.ts'
import { useShown } from './ways/pointed.ts'
import { isOwner } from './base/line.ts'
import { useRound } from './every-page/ask.ts'
import { useHow } from './every-page/how.ts'
import { HowTo, LearnDrawer, LearnHostContext, openLearn, recordLearnAct, recordLearnVisit, trainingFolded, useLearnNotesHost, useTrainingRedirect } from './learn/door.tsx'
import type { Asks } from './proof/again.tsx'
import type { Waits } from './sync/kept.ts'
import { tellOf, useFaults } from './snags/use-faults.ts'
import { Arrives, goBack as stepBack, stepNow, useBefore, usePhone, useStands, useTurns } from './base/turn.ts'
import { useCovered } from './base/use-opened.ts'
import { go, keyed, PageAt, partsOf, resolveRouteAlias, to, when, words } from './base/words.ts'
import { EveryModule, ModulesContext, useCalled, useHas, useWaits, type Module } from './modules.tsx'
import { modulesFor } from './all.tsx'
import { isOn, present, standing, taking, turned, type Block } from './own/block.ts'
import { OWN } from './own/find.ts'
import type { Beside } from './find.tsx'
import type { Doorman } from './door.tsx'
import { TeaButton, TeaRoom } from './live/round.tsx'
import { Here, Walk, With } from './live/here.tsx'
import { usePlace, useOut } from './live/live.ts'
import { useAs, type As } from './roles/as.ts'
import { closedTo, openTo, pagesOf } from './roles/pages.ts'
import { atTop } from './screens/who.ts'
import { canGoBack, goBack, useThen } from './then/now.ts'
import { useRing, useVoice } from './voice/now.ts'
import { appearance, usePersonal } from './yours/use-personal.ts'
import { wear } from './wear.ts'
import { dress as dressFromStyle } from './settings/style.ts'
import { ownStyleOverride } from './own/look.ts'
import { ChevronLeft } from '@siso-blocks/bos/icons'
import { PageBarProvider } from '@siso-blocks/bos/desk'
import { BarContext, isBase } from './base/bar.ts'
import { usePhoneSheets } from './shell/use-phone-sheets.ts'
import { HouseFirst } from './departments/house-name.tsx'
import './workspace.css'
import './shell/horizon.css'

// Whoever is signed in never sees the door, so it is not fetched ahead.
const Door = late(() => import('./door.tsx').then((all) => ({ default: all.Door })), 'large'), LetIn = late(() => import('./apps/ask.tsx'), 'large'), Own = late(() => import('./talent/space.tsx'), 'large'), Jot = late(() => import('./mine/jot.tsx').then((all) => ({ default: all.Jot }))), Say = late(() => import('./snags/say.tsx').then((all) => ({ default: all.Say })))
// The other frame. A house that wears it has it before the first draw (openWorkspace).
const HeldFrame = late(() => import('./shell/held.tsx'), 'large'), SideFrame = late(() => import('./shell/side.tsx'), 'large'), Me = late(() => import('./shell/me.tsx')), DeptSwitch = late(() => import('./departments/switch.tsx'))
const Stay = late(() => import('./own/stay.tsx'), 'large'), WayOut = late(() => import('./own/way-out.tsx'), 'large'), Sky = late(() => import('./shell/sky.tsx').then((all) => ({ default: all.Sky })))
const Dress = late(() => import('./dress/host.tsx')), RoundBar = late(() => import('./every-page/bar.tsx'), 'large'), HowHere = late(() => import('./every-page/how-here.tsx'))
const FaceCards = late(() => import('./people/card.tsx')), WinNews = late(() => import('./wins/news.tsx')), Night = late(() => import('./inbox/night.tsx')), Twice = late(() => import('./proof/again.tsx')), Call = late(() => import('./voice/foot.tsx')), Point = late(() => import('./ways/point.tsx')), Again = late(() => import('./live/again.tsx')), LeftBehind = late(() => import('./sync/left.tsx')), Leaving = late(() => import('./sync/leaving.tsx').then((all) => ({ default: all.Leaving }))), Past = late(() => import('./then/bar.tsx')), AsBar = late(() => import('./roles/bar.tsx')), ViewAsPicker = late(() => import('./roles/picker.tsx').then((all) => ({ default: all.ViewAsPicker }))), Palette = late(() => import('./find.tsx')), BesideTalk = late(() => import('./talk/beside.tsx').then((all) => ({ default: all.Beside }))), Helper = late(() => import('./home/helper.tsx').then((all) => ({ default: all.Helper })))

const useT = words(
  { search: 'Search', today: 'Today', news: 'News', noNews: 'Nothing new. You are up to date.', see: 'See it', read: 'Mark all read', talk: 'Talk beside the page', helper: 'Ask', answered: 'Your answer is ready', you: 'Your page', settings: 'Settings', phone: 'On your phone', tellPhone: 'Get these on your phone', night: 'Dark screen', look: 'Look and ground', viewAs: 'View as…', out: 'Sign out', wrong: 'Something is not right', help: 'Get help', howTo: 'How to do this', signin: 'Password & sign-in', seat: 'Take another seat', undo: 'Undo', back: 'Back', then: 'Go back in time', waiting: 'No connection. Your changes are kept and will be sent.', loose: 'No connection. This device has not kept your changes: leave the page open until they are sent.', refused: 'That was not saved', counts: 'This counts in {it}, and you count in {ours}', countsLine: 'The same number would be worth something else, so it stays shut.', asRole: 'This page knows you as yourself', asRoleLine: 'To see what somebody else has here, look as that person and not as a role.', isOut: '{it} is switched off', isOutLine: 'Switch it on to use it. If it was on before, everything in it is still there.', isOutAsk: 'An owner can switch it on.', putBack: 'Switch it on', gone: 'Nothing lives at this address', home: 'Go home', anything: 'Find anything', broke: 'This page broke', findBroke: 'The search broke.', brokeLine: 'It is written down for the owners. Everything else still works.', tell: 'Say what you did', goneLine: 'It was moved or thrown away, or the address has a slip in it.', again: 'Try again', task: 'New task' },
  { search: 'Tìm', today: 'Hôm nay', news: 'Tin mới', noNews: 'Không có gì mới.', see: 'Xem', read: 'Đánh dấu đã đọc', talk: 'Trò chuyện bên cạnh trang', helper: 'Hỏi', answered: 'Đã có câu trả lời', you: 'Trang của bạn', settings: 'Cài đặt', phone: 'Trên điện thoại', tellPhone: 'Nhận tin này trên điện thoại', night: 'Màn hình tối', look: 'Màu và nền', viewAs: 'Xem như…', out: 'Đăng xuất', wrong: 'Có chỗ chưa đúng', help: 'Gọi người giúp', howTo: 'Cách làm việc này', signin: 'Mật khẩu & đăng nhập', seat: 'Đổi người', undo: 'Hoàn tác', back: 'Quay lại', then: 'Xem dữ liệu ngày trước', waiting: 'Mất kết nối. Thay đổi được giữ lại và sẽ gửi sau.', loose: 'Mất kết nối. Máy này chưa giữ được thay đổi của bạn: hãy để trang mở đến khi gửi xong.', refused: 'Chưa lưu được', counts: 'Mục này tính bằng {it}, còn bạn tính bằng {ours}', countsLine: 'Cùng một con số sẽ có giá trị khác, nên mục này chưa mở.', asRole: 'Trang này nhận ra bạn là chính bạn', asRoleLine: 'Muốn biết người khác thấy gì ở đây, hãy xem như người đó, không phải như một vai trò.', isOut: '{it} đang tắt', isOutLine: 'Bật lên để dùng. Nếu trước đây đã bật, mọi thứ bên trong vẫn còn nguyên.', isOutAsk: 'Chủ có thể bật mục này.', putBack: 'Bật lên', gone: 'Không có gì ở địa chỉ này', home: 'Về trang chủ', anything: 'Tìm bất cứ thứ gì', broke: 'Trang này bị lỗi', findBroke: 'Phần tìm kiếm bị lỗi.', brokeLine: 'Lỗi đã được ghi lại cho chủ. Các trang khác vẫn dùng được.', tell: 'Kể bạn vừa làm gì', goneLine: 'Trang đã được chuyển đi, đã bị xoá, hoặc địa chỉ viết sai.', again: 'Thử lại', task: 'Việc mới' },
)

export async function openWorkspace(source: Source, first: () => Start | Promise<Start>, options?: { demo?: boolean }): Promise<Box> {
  const box = await Box.open(source, first)
  if (options?.demo) box.demo = true
  const clientStyle = ownStyleOverride()
  if (clientStyle !== undefined) box.quietly(() => { dressFromStyle(box, clientStyle) })
  source.follow?.((changes) => box.hear(changes), (held, posted) => box.again(held, posted))
  // What a page of theirs that is gone had not sent is laid over this and sent, and what is changed from now on is kept on this device until it has gone.
  if (source.rules && source.installationId && typeof indexedDB !== 'undefined') void Promise.all([import('./sync/kept.ts'), import('./sync/left.tsx')]).then(async ([{ keepUnsent }, { setUnsent }]) => setUnsent(box, await keepUnsent(box))).catch((error) => console.warn('Nothing is kept on this device', error))
  // On a server the server runs them, and this page never loads them. In a demo nothing writes in the background on open.
  if (!source.rules && !options?.demo) { (await import('./rules/watch.ts')).watchRules(box); (await import('./wires/pretend.ts')).carryMail(box); (await import('./talk/pretend.ts')).readTalks(box) }
  // On a server, one more minute at it is said once a minute, for the person themselves (`days/`).
  if (source.days) void import('./days/beat.ts').then(({ keepBeat }) => keepBeat(source.days!), () => undefined)
  // Dressed again whenever the house changes: here, in another window, or by somebody else.
  let worn: House | undefined, last: ReturnType<typeof appearance> | undefined
  const dress = () => { const house = box.one('house', 'house')!, look = appearance(box); if (house === worn && look.mode === last?.mode && look.spacing === last.spacing) return; last = look; worn = house; wear({ ...house, ...look }, !!box.source.icon, (name) => box.all('person').some((one) => one.name === name)); void keepIcon(box); if (house.logo?.rough && box.one('person', box.me)?.access === 'owner') void import('./settings/finish-logo.ts').then((all) => all.finishLogo(box), () => undefined) }
  dress(); box.subscribe(dress)
  if (box.one('house', 'house')!.frame === 'side') await SideFrame.ready().catch(() => undefined)
  return box
}
export interface WorkspaceProps { box: Box; /** The modules, in the language given. Left out: all of them (all.tsx). */ modules?: (lang: House['lang']) => Module[]; /** Ids of client-owned blocks in `own/` (defaults to discovered `OWN`). */ own?: ReadonlySet<string>; doorman?: Doorman }
export function Workspace({ box, modules = modulesFor, own = OWN, doorman }: WorkspaceProps) { const bind = useMemo(() => ownUndo(box), [box]); return <ToastProvider bind={bind}><Tips /><Seen box={box} modules={modules} own={own} doorman={doorman} /></ToastProvider> }
/** An owner may look through somebody else's eyes: then all of the page is drawn from what they have. */
function Seen({ box, ...rest }: { box: Box } & Parameters<typeof Inside>[0]) { const as = useAs(); return <BoxContext value={as?.box ?? box}><Inside key={as ? `${as.role ?? as.person ?? ''}:${as.name}` : 'self'} {...rest} as={as} /></BoxContext> }
export function OpeningFrame({ box, modules = modulesFor, own = OWN, children }: WorkspaceProps & { children: ReactNode }) {
  return <BoxContext value={box}><Inside modules={modules} own={own} opening={children} /></BoxContext>
}
function Inside({ modules, own = OWN, doorman, as, opening }: { opening?: ReactNode; own?: ReadonlySet<string> } & Required<Pick<WorkspaceProps, 'modules'>> & { doorman?: Doorman; as?: As | null }) {
  const turns = useStands(), alias = resolveRouteAlias(turns.stands), stands = alias ?? turns.stands, [at, link, then, asked] = stands
  useEffect(() => { if (alias) location.replace(to(...alias)) }, [alias?.join('/')])
  const box = useBox(), { lang, places, trial } = useHouse(), me = useMe(), roles = useAll('role'), every = useCalled(useMemo(() => modules(lang), [modules, lang])), open = useMemo(() => openTo(roles.length ? pagesOf(box, me) : null, every, trial && closedTo(box, me)), [every, box, me, roles, trial]), all = useMemo(() => taking(present(open, { places }, own)), [open, places, own]), lets = at === 'settings' && link === 'apps' && then === 'ask' && !!asked
  // An undeclared route may edit any kind from an event handler. Resolve those
  // before mounting it. The shell and global badges can request more on read.
  // While they come the page before stands: this is a draw React may put off, and the outline is drawn over the rows already here.
  if (!opening) waitFor(box, all.find(one => one.id === (resolveRouteAlias(turns.drawn)?.[0] || turns.drawn[0] || 'home')))
  return <EveryModule value={every}><ModulesContext value={all}>{opening ?? (at === 'door' || !(me as Person | undefined) ? <div className="ws-door"><Suspense fallback={null}><Door doorman={doorman} link={at === 'door' ? link : undefined} then={then} back={lets ? location.hash : undefined} /></Suspense></div> : me.talent ? <Suspense fallback={null}><Own as={as} /></Suspense> : lets && box.source.apps ? <Suspense fallback={null}><LetIn id={asked} /></Suspense> : <Shell {...turns} stands={stands} modules={all} ownIds={own} as={as} out={open.find((one) => one.id === at && !all.includes(one))} />)}</ModulesContext></EveryModule>
}

/** What a phone keeps at the thumb, where the business has it; the places after these fill the bar in their own order. */
const drawnAs = (icon: string) => { const Icon = GLYPHS[readGlyph(icon, 'Layers').name]!; return <Icon aria-hidden="true" /> }
/** How you are, as everybody sees it: busy, or done for the day, and your phone stays quiet too. */
const FREE: Record<NonNullable<Person['presence']>, Availability> = { here: 'free', busy: 'busy', away: 'away', off: 'off' }
function Shell({ pressed, stands: standsAt, outlined, modules, ownIds = OWN, as, out }: Omit<ReturnType<typeof useStands>, 'drawn'> & { modules: Module[]; ownIds?: ReadonlySet<string>; as?: As | null; /** The block this address belongs to, when it is out. */ out?: Module }) {
  const box = useBox(), house = useHouse(), me = useMe(), t = useT(), { toast } = useToast(), saving = useSaving(), kept = useKept(), every = useContext(EveryModule), putBack = (one: Module) => box.patch('house', 'house', { places: turned(every, house, one.id, true) })
  // What lights up under the finger goes by `pressed`. All the rest belongs to the page that stands.
  const [at = 'home'] = standsAt, path = useMemo(() => standsAt.slice(1), [standsAt]), here = modules.find((one) => one.id === at), Page = here?.page, block = here as Block | undefined, counts = block?.currency
  const [finding, setFinding] = useState(false), [jotting, setJotting] = useState(false), [pickingAs, setPickingAs] = useState(false), [fit, setFit] = useState(8), [stands, setStands] = useState<{ what: 'talk' | 'helper'; at: string; /** What Ask was asked from the search. */ asked?: { words: string } } | null>(null), [told, setTold] = useState(saving), [twice, setTwice] = useState<Asks | null>(null), [leaving, setLeaving] = useState<Waits | null>(null)
  const main = useRef<HTMLDivElement>(null), voice = useVoice(), ring = useRing(), past = useThen()
  // An app that runs behind (own/running.ts) stands beside the page, and stays while somebody is elsewhere. Our places are away while one with a frame of its own is open.
  const runs = !!block?.runs && (!counts || counts === house.currency), [ran, setRan] = useState(false), [named, setNamed] = useState(''), [bars, setBars] = useState(false), ownFrame = runs && block?.ownFrame, alone = !!ownFrame || (!!block?.alone && !bars)
  if (runs && !ran) setRan(true); if (bars && (ownFrame || !block?.alone)) setBars(false)
  const own = atTop(useAll('screen'), me.id), waits = useWaits(modules); useFaults(box, here?.label); const label = own.find((one) => at === 'screens' && one.id === path[0])?.name ?? here?.label, called = outlined ? label ?? '' : (runs && named) || pageName(box, [at, ...path], here?.label); useApp(box, called, waits.needs.yours.length); usePlace(path.length || at !== 'home' ? [at, ...path] : ['home'])
  // A screen somebody made stands beside the modules, and nobody has to know that it is not one.
  const pinned = own.map((one) => ({ id: `screens/${one.id}`, label: one.name, icon: drawnAs(one.icon), href: to('screens', one.id) }))
  const phone = usePhone(), level = ([id, ...more]: string[]) => { const one = modules.find((each) => each.id === id), step = one?.deep ? one.deep(more) : more.length; return !id || id === 'home' ? 0 : id === 'screens' && own.some((each) => each.id === more[0]) ? step - 1 : step + Number(!!one?.aside) }
  useTurns(level)
  const day = useToday(), sells = sellsHere(box), shown = standing(modules, house), roles = useAll('role')
  const jobDaily = useMemo(() => dailyFor(box, me), [box, me, roles])
  const leadFront = jobDaily ?? house.front
  const companyOn = modules.some((one) => one.id === 'company') && shown.some((one) => one.id === 'company')
  const lens = useDeptLens(companyOn, at, path[0])
  if (told !== saving) { setTold(saving); if (saving.state === 'refused') { const { why, deed, again } = saving; if (again) setTwice(saving); else queueMicrotask(() => toast(deed ? { type: 'info', title: why, action: { label: t.see, onClick: () => go('yes', deed) } } : { type: 'error', title: t.refused, description: why })) } }
  const wrong = useAskWhat(), wrote = (where: string | undefined) => (error: unknown) => { void tellOf(box, error, where) }
  const broken = (again: () => void) => <Stop scene="offline" title={t.broke} line={t.brokeLine}><Button onClick={again}>{t.again}</Button><Button variant="ghost" onClick={() => askWhat(true)}>{t.tell}</Button></Stop>
  const undo = () => { const how = box.undo(); if (how) { recordLearnAct(box, 'undo'); toast(undoSays(box, how)) } }
  useListen('keydown', (event) => {
    if (typeof event.key !== 'string') return
    const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)), ctrl = event.metaKey || event.ctrlKey, key = event.key.toLowerCase()
    if (ctrl && !event.altKey && key === 'k' && (event.shiftKey || !block?.alone)) { event.preventDefault(); setFinding(true) }
    else if (ctrl && !event.altKey && !event.shiftKey && key === 'j') { event.preventDefault(); turnAsk() }
    else if (ctrl && !event.shiftKey && event.key === '.') { event.preventDefault(); setJotting(true) }
    // Over the whole page of a phone it closes from wherever the caret stands, unless something stands open over it.
    else if (phone && beside && event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open], [role=dialog][data-open]')) setBeside(null)
    else if (ctrl && key === 'z' && !typing) { event.preventDefault(); if (!event.shiftKey) undo(); else if (box.redo() === 'moved') toast(undoSays(box, 'moved')) }
  })
  // On a phone what stands beside the page is over it, and goes when the page does. The way back finds it as it was, a new tap on the same page does not.
  const placeNow = () => [stepNow(), at, ...path].join('/'), beside = stands && (!phone || stands.at === placeNow()) ? stands.what : null, setBeside = (what: 'talk' | 'helper' | null, words?: string) => setStands(what && { what, at: placeNow(), ...(words ? { asked: { words } } : {}) })
  // Closing it gives the caret back to the button in the bar, so the next key is not lost.
  const askAt = useRef<HTMLButtonElement>(null), turnAsk = () => { setBeside(beside === 'helper' ? null : 'helper'); if (beside === 'helper') askAt.current?.focus({ preventScroll: true }) }
  const reply = useReply(box, beside === 'helper')
  useHoldSpace(() => setBeside('helper'), !alone)
  // Another app draws the menu and the bar round this page: it is told what stands here, and its search key opens ours.
  const held = useHeld(); useTold(called, here?.label, standsAt); useSought(useCallback(() => setFinding(true), []))
  // On a phone: the way back out of what was stepped into, named after where it leads.
  const covered = useCovered(), deep = phone ? level([at, ...path]) || (covered ? 1 : 0) : 0, was = useBefore(standsAt, pressed), from = deep ? was : undefined, up = here?.aside ? 'home' : at, [last] = from ? partsOf(from.hash) : [up], back = deep ? { label: at === 'yes' ? t.back : (modules.find((one) => one.id === (last ?? 'home'))?.label ?? t.home), onBack: () => stepBack(main.current?.querySelector('a[data-up]')?.getAttribute('href') ?? to(up)) } : undefined
  const personal = usePersonal()
  const dark = personal.mode === 'dark' || (personal.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  // What both frames are told: whose it is, where one can go, and everything about you.
  const basePlaces = modules.flatMap((one, n) => [{ aside: !shown.includes(one) || (one.id === 'company' && (!lens.enabled || !lens.canSeeCompany)), id: one.id, label: day && one.id === 'home' ? t.today : one.label, short: day && one.id === 'day' ? undefined : one.short, icon: one.icon, menuIcon: <PagePicture id={one.id} icon={one.icon} />, href: to(one.id), badge: waits.of.get(one.id) || undefined }, ...(n ? [] : pinned)])
  const houseMark = house.logo ? <LogoMark of={house.logo} on={onFrame(groundOf(house), undefined, house.logo, house.look)} name={house.name} size={isWord(house.logo) ? Math.max(24, Math.min(28, 118 / house.logo.wide)) : 28} /> : house.mark ? <Glyph icon={house.mark} size={18} /> : undefined
  const brandPick = lens.enabled && lens.depts.length > 0 ? <Suspense fallback={<HouseFirst mark={houseMark} name={lens.depts.find((one) => one.id === lens.activeId)?.name ?? house.name} alone={lens.locked} />}><DeptSwitch houseName={house.name} houseMark={houseMark} depts={lens.depts} activeId={lens.activeId} canSeeCompany={lens.canSeeCompany} locked={lens.locked} onPick={lens.pick} /></Suspense> : undefined
  const lit = ([id = 'home', one]: string[]) => (id === 'screens' && own.some((each) => each.id === one) ? `screens/${one}` : id)
  // The menu, once for every frame: as the business sorts it, or the job of this person, and over that what they moved and put away.
  const atSide = house.frame === 'side', dept = lens.activeDept && !lens.locked ? lens.activeDept.name : undefined, chosen = personal.active[`menu.${personal.screen}`]?.value
  const menu = yourMenu({ places: atSide ? sideOrder(lens.applyPlaces(basePlaces, (items) => items), ownIds) : lens.applyPlaces(basePlaces, (items) => topRows(items, sells, leadFront)), thumb: [...thumbTop(sells, leadFront).filter((id) => shown.some((one) => one.id === id)), ...shown.map((one) => one.id)].filter((id, n, all) => all.indexOf(id) === n).slice(0, 4), phone, side: atSide, daily: jobDaily, choice: chosen, held: (one) => !atSide && !!dept && one.part === dept })
  const said = {
    brand: { name: house.name, href: lens.canSeeCompany ? '#/company' : '#/home', alone: isWord(house.logo), short: house.logo && <LogoMark of={squareOf(house.logo) ?? house.logo} on={onFrame(groundOf(house), undefined, house.logo, house.look)} name={house.name} size={house.logo.symbol ? 28 : Math.min(28, 100 / house.logo.wide)} />, mark: houseMark, pick: brandPick },
    current: lit(pressed),
    places: menu.places,
    phone: { first: menu.first, back, whole: !bars && here?.whole?.(path), head: <button type="button" className="ws-low-find" onClick={() => setFinding(true)}><Search aria-hidden="true" />{t.anything}</button>, onAgain: () => { for (const one of main.current?.querySelectorAll('*') ?? []) if (one.scrollTop > 0) one.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) } },
    foot: past || voice.call || voice.coming || voice.note || ring ? <Suspense fallback={null}>{past ? <Past then={past.then} /> : null}{voice.call || voice.coming || voice.note || ring ? <Call /> : null}</Suspense> : null,
  }
  // The places in sight are fetched while nothing else happens, any other when somebody reaches for a link to it.
  const row = menu.places, inSight = phone ? said.phone.first : row.filter((one) => !one.aside).slice(0, 8).map((one) => one.id)
  useAhead(inSight.flatMap((id) => modules.find((one) => one.id === id.split('/')[0])?.page ?? []))
  useWarm((place, sure) => { const one = modules.find((each) => each.id === place); if (!one) return; void (one.page as Partial<ReturnType<typeof late>>).ready?.().catch(() => undefined); if (sure) for (const kind of one.data ?? PAGED) try { box.require([kind]) } catch { /* On its way: what is thrown is what a page would wait for. */ } })
  // What the search needs to open on this person: their places in the order of the menu, and where they stood for more than a moment.
  const inFront = useMemo(() => row.filter((one) => !one.aside).map((one) => one.id), [row.map((one) => (one.aside ? '' : one.id)).join()])
  const besides = useMemo((): Beside[] => [{ id: 'helper', label: t.helper, icon: <AskSign />, run: (words) => setBeside('helper', words) }, ...(phone ? [] : [{ id: 'talk', label: t.talk, icon: <MessagesSquare />, run: () => setBeside('talk') }])], [t, phone, at, path])
  useAfter(as ? null : standsAt, 900, () => { noteBeen(box, standsAt); recordLearnVisit(box, standsAt) })
  const folded = trainingFolded(at, ownIds)
  useTrainingRedirect(folded, isOwner(me))
  // The page that stands is not drawn again for a press elsewhere, so the press answers at once. Whatever is edited draws it again, as ever.
  const sheet = useMemo(() => Page ? <PageAt value={standsAt}>{here!.bleed ? <Page key={here!.id} path={path} /> : <div key={here!.id} className="ws-sheet"><Page path={path} /></div>}{alone ? null : <Arrives key={`${here!.id} arrives`} within={main} />}</PageAt> : null, [Page, standsAt, box, box.beat, alone])
  const outline = here && { ...here, label: basePlaces.find((one) => one.id === lit(standsAt))?.label ?? here.label }
  const realBox = as?.live ?? box, realMe = as ? (as.live.one('person', as.live.me) ?? me) : me, canViewAs = realMe.access === 'owner' && !realMe.agent, has = useHas()
  // Signing out always works: a page that cannot fetch the part that keeps things has kept nothing, and the browser itself asks before what is on it goes.
  const signOut = (how?: 'keep' | 'drop') => { void import('./sync/kept.ts').then((all) => all.signOut(realBox, how), () => realBox.source.leave!().then(() => null)).then((waits) => { if (waits) { setLeaving(waits); return } go('door'); location.reload() }).catch((error: Error) => toast({ type: 'error', title: error.message })) }
  const account = { person: { name: realMe.name, line: realMe.role, photo: realMe.photo }, availability: FREE[realMe.presence ?? 'here'], onAvailability: (next: Availability) => { if (!as) box.quietly(() => box.patch('person', me.id, { presence: next === 'free' ? 'here' : next })) },
    groups: [[...(has('people') ? [{ id: 'you', label: t.you, icon: <UserRound />, href: to('people', realMe.id) }] : []), ...(realBox.source.sessions ? [{ id: 'signin', label: t.signin, icon: <KeyRound />, href: to('settings', 'here') }] : []), ...(canViewAs ? [{ id: 'view-as', label: t.viewAs, icon: <Eye />, onPick: () => setPickingAs(true) }] : []), ...(personal.safe || personal.locked ? [] : [{ id: 'night', label: t.night, icon: <TurnIcon from="sun" to="moon" on={dark} size={18} />, drawing: <DaySky dark={dark} />, checked: dark, onPick: () => personal.change('app.mode', dark ? 'light' : 'dark'), stay: true }]), { id: 'look', label: t.look, icon: <SlidersHorizontal />, href: to('settings', 'look') }, { id: 'phone', label: t.phone, icon: <Smartphone />, href: to('settings', 'phone') }, { id: 'settings', label: t.settings, icon: <Settings />, href: to('settings') }, { id: 'how-to', label: t.howTo, icon: <CircleHelp />, onPick: () => openLearn('page') }, ...(has('care') ? [{ id: 'help', label: t.help, icon: <LifeBuoy />, href: to('care') }] : []), { id: 'wrong', label: t.wrong, icon: <Flag />, onPick: () => askWhat(true) }], [...(canGoBack(box) ? [{ id: 'then', label: t.then, icon: <History />, onPick: () => { void goBack(box) } }] : []), { id: 'undo', label: t.undo, icon: <RotateCcw />, value: keyed('Z'), onPick: undo, stay: true }], realBox.source.sit ? [{ id: 'seat', label: t.seat, icon: <UsersRound />, href: to('door') }] : realBox.source.keys && !realBox.source.leave ? [] : [{ id: 'out', label: t.out, icon: <LogOut />, ...(realBox.source.leave ? { onPick: () => signOut() } : { href: to('door') }) }]] } satisfies AccountMenuProps
  const waiting = saving.state === 'waiting' ? <button type="button" className="ws-waiting" role="status" title={kept ? t.waiting : t.loose} onClick={() => box.retry()}><CloudOff aria-hidden="true" /><span className="sr-only">{kept ? t.waiting : t.loose}</span>{saving.many}</button> : null
  const presence = <BoxContext value={past?.box ?? box}><Here modules={modules} phone={phone} /><TeaButton invite />{!phone && <Walk modules={modules} />}</BoxContext>
  const now = <>
        {as || past ? null : <Pen layered={false} />}
        {waiting}
        {presence}
  </>
  const horizon = isBase(house) && !alone && !held
  const low = horizon && phone
  // What Customize has to know of it: how it comes, how many stand in front, and whether the others lie under one another.
  const arranges = { usual: menu.usual, front: phone ? (atSide || horizon ? 3 : 4) : atSide ? menu.daily : fit, under: atSide && !phone && !menu.daily, flat: menu.daily > 0, dept: atSide ? undefined : dept }
  usePhoneSheets(low)
  const [title, setTitle] = useState<HTMLElement | null>(null), [actions, setActions] = useState<HTMLElement | null>(null), learnNotes = useLearnNotesHost(), round = useRound()
  const bar = useMemo(() => ({ name: title, does: actions, low: true, back: !!back, everywhere:()=>setFinding(true) }), [title, actions, !!back])
  const desk = useMemo(() => ({ title, actions, notes: learnNotes }), [title, actions, learnNotes])
  const profile = <Suspense fallback={<Face name={me.name} src={me.photo} size={36} />}><Me {...account} /></Suspense>
  const heading = low ? <header className="ws-horizon-head" data-verify="phone-heading">
    {back ? <button type="button" className="ws-return" aria-label={back.label} onClick={back.onBack}><ChevronLeft /></button> : null}
    {at === 'home' ? brandPick ?? <a href={said.brand.href}>{houseMark}{isWord(house.logo) ? null : <b>{house.name}</b>}</a> : <>
      <div className="ws-horizon-title" ref={setTitle} /><strong role="heading" aria-level={1} data-long={(called || house.name).length > 17 ? '' : undefined}>{called || house.name}</strong>
    </>}
    {waiting}
    {at === 'home' && <span className="ws-office-door">{presence}</span>}
    {as || past ? null : <Pen layered />}
    <div className="ws-horizon-actions" ref={setActions} />
    {at === 'home' ? <News needs={waits.needs} /> : null}
    {at === 'home' ? profile : <button type="button" className="ws-horizon-search" aria-label={t.search} onClick={(event) => { movePlace(event.currentTarget, 'search'); setFinding(true) }}>{placeIcon('search', null)}</button>}
  </header> : undefined
  const inside = <>
      <BoxContext value={past?.box ?? box}><ClockContext value={past?.then ?? null}>
      <ContactMarks><div className="ws-page" data-beside={beside ?? undefined}>
        {ownFrame ? <PlacesBar current={said.current} phone={phone} places={menu.places.filter((one) => !one.hidden)}
          brand={phone && ownFrame !== true && ownFrame.brandOnPhone ? <>{houseMark}{said.brand.alone ? null : <b>{house.name}</b>}</> : null} /> : null}
        <div className="ws-main" ref={main}>
          <Catch at={standsAt.join('/')} notice={broken} onBroke={wrote(here?.label)}>
            <Suspense fallback={<PageOutline module={outline} />}>{outlined && Page ? <PageOutline key={at} module={outline} delayMs={0} /> : folded ? null : as && !as.person && ownIds.has(at) ? <Stop scene="locked" title={t.asRole} line={t.asRoleLine}><Button onClick={() => go('home')}>{t.home}</Button></Stop> : Page && counts && counts !== house.currency ? <Stop scene="locked" title={t.counts.replace('{it}', counts).replace('{ours}', house.currency)} line={t.countsLine}><Button onClick={() => go('home')}>{t.home}</Button></Stop> : Page ? sheet : out ? <Stop scene="locked" title={t.isOut.replace('{it}', out.label)} line={me.access === 'owner' ? t.isOutLine : t.isOutAsk}>{me.access === 'owner' ? <Button onClick={() => putBack(out)}>{t.putBack}</Button> : <Button onClick={() => go('home')}>{t.home}</Button>}</Stop> : <Stop scene="page-not-found" title={t.gone} line={t.goneLine}><Button onClick={() => setFinding(true)}><Search aria-hidden="true" />{t.anything}</Button><Button variant="outline" onClick={() => go('home')}>{t.home}</Button></Stop>}</Suspense>
          </Catch>
        </div>
        {ran ? <Suspense fallback={null}><Stay modules={modules} here={runs ? block : undefined} onTitle={setNamed} /></Suspense> : null}
        {beside ? <aside className="ws-beside" aria-label={beside === 'talk' ? t.talk : t.helper}><Catch at={beside} notice={broken} onBroke={wrote(beside === 'talk' ? t.talk : t.helper)}><Suspense fallback={<SkeletonText lines={6} />}>{beside === 'talk' ? <BesideTalk onClose={() => setBeside(null)} /> : <Helper modules={modules} asked={stands?.asked} onClose={turnAsk} />}</Suspense></Catch></aside> : null}
      </div>
      </ContactMarks></ClockContext></BoxContext>
      {block?.alone && !ownFrame ? <Suspense fallback={null}><WayOut open={bars} onTurn={setBars} /></Suspense> : null}
      <Suspense fallback={null}><Dress menu={arranges} /></Suspense>
      <With modules={modules} />
      <TeaRoom />
      <Finder open={finding} onOpen={setFinding} modules={modules} front={inFront} beside={besides} onBroke={wrote(t.search)} />
      <Suspense fallback={null}><FaceCards /></Suspense>
      <Suspense fallback={null}>{round ? null : <WinNews />}<Night />{useShown() ? <Point /> : null}{useHow() ? <HowHere at={at} label={here?.label ?? ''} /> : null}{useOut() ? <Again /> : null}{box.source.rules ? <LeftBehind loose={saving.state === 'waiting' && !kept ? t.loose : undefined} /> : null}{leaving ? <Leaving waits={leaving} onSay={(how) => { setLeaving(null); if (how) signOut(how) }} /> : null}{twice ? <Twice asks={twice} onDone={() => setTwice(null)} /> : null}</Suspense>
      <LearnDrawer pageId={at} pageLabel={here?.label} />
      <Dialog open={wrong} onOpenChange={askWhat}><DialogContent className="ws-quick" showCloseButton={false}><DialogTitle className="sr-only">{t.wrong}</DialogTitle><Suspense fallback={null}><Say title={called || undefined} onDone={() => askWhat(false)} /></Suspense></DialogContent></Dialog>
      <Dialog open={jotting} onOpenChange={setJotting}><DialogContent className="ws-quick" showCloseButton={false}><DialogTitle className="sr-only">{t.task}</DialogTitle><Suspense fallback={null}><Jot big autoFocus onDone={(row) => { setJotting(false); toast({ type: 'success', title: rowName(box, row.id), action: { label: t.undo, onClick: undo } }) }} /></Suspense></DialogContent></Dialog>
      {pickingAs ? <Suspense fallback={null}><ViewAsPicker open={pickingAs} onOpenChange={setPickingAs} live={realBox} as={as} /></Suspense> : null}
  </>
  // Whose eyes it is seen through, or that only a few see it yet, stands over all of it.
  const few = !as && here && house.trial?.[here.id] && me.access === 'owner' ? here : undefined, over = (frame: ReactNode) => <div className="ws-over ws-skied" data-horizon={horizon ? at : undefined} data-open-at={alone ? undefined : at}><span role="status" className="sr-only">{reply ? t.answered : null}</span>{horizon ? <Suspense fallback={null}><Sky place={at} /></Suspense> : null}{as || few ? <Suspense fallback={null}><AsBar as={as} page={few} /></Suspense> : null}{frame}{round ? <Suspense fallback={null}><RoundBar at={at} round={round} /></Suspense> : null}</div>
  if (held) return over(<HeldFrame back={back} end={waiting}>{inside}</HeldFrame>)
  if (house.frame === 'side') return over(<LearnHostContext value={true}><Suspense fallback={null}><SideFrame {...said} deep={house.side === 'deep'} daily={menu.daily} alone={alone} account={account} onFind={() => setFinding(true)} onWrong={() => askWhat(true)} ask={{ reply, open: beside === 'helper', onToggle: turnAsk }} end={<div className="ws-end">{now}<HowTo /><News needs={waits.needs} /></div>}>{inside}</SideFrame></Suspense></LearnHostContext>)
  return over(
    <NotchFrame className={alone ? 'ws ws-alone' : 'ws'} page={block?.alone ? 'div' : 'main'} bleed frame={house.frame} {...said} onFit={setFit}
      phone={{ ...said.phone, drawn: horizon, heading, head: low ? <div className="ws-horizon-tools">{said.phone.head}<HowTo className="ws-horizon-help" /><a href={to('settings')}><Settings />{t.settings}</a></div> : said.phone.head }}
      panels={phone ? [{ id: 'helper', label: t.helper, icon: <AskSign reply={reply} />, open: beside === 'helper', onToggle: turnAsk }] : undefined}
      end={<div className="ws-end">{now}
        {phone ? null : <button ref={askAt} type="button" className="ws-ask" aria-expanded={beside === 'helper'} aria-keyshortcuts="Meta+J Control+J" title={`${t.helper} (${keyed('J')})`} onClick={turnAsk}><AskSign full reply={reply} />{t.helper}</button>}
        <button type="button" className="ws-bell" aria-label={t.search} aria-keyshortcuts="Meta+K Control+K" title={`${t.search} (${keyed('K')})`} onClick={() => setFinding(true)}><Search aria-hidden="true" /></button>
        {phone ? null : <HowTo />}
        <News needs={waits.needs} />
        <Suspense fallback={<button type="button" className="bos bos-me-open" data-person="" aria-busy="true" aria-label={me.name}><span className="bos-me-face"><Face name={me.name} src={me.photo} size={36} /></span></button>}><Me {...account} /></Suspense>
      </div>}><BarContext value={low ? bar : null}><PageBarProvider value={low ? desk : null}>{inside}</PageBarProvider></BarContext></NotchFrame>
  )
}

/** The page itself is not there. It says so in one breath, with the way on. */
function Stop({ scene, title, line, children }: { scene?: SceneryName; title: string; line: string; children: ReactNode }) {
  return <NotHere scene={scene ?? 'page-not-found'} why={scene === 'locked' ? 'locked' : 'moved'} title={title} line={line}>{children}</NotHere>
}
/** Fetches the drawn pictures of the places the search opens on. */
/** The help of the page that is open, one press away: whoever is new looks for a question mark before they look in a menu. */

function Ahead() { useFamily('ceramic'); return null }
/** The search. Its code comes quietly once the page stands, and at the latest while ⌘ is on its way to K. Should it still not be here, the field already is, and
 *  what is typed in it is not lost. Should it break, it says so in its own place, and the page behind it goes on. */
function Finder({ open, onOpen, modules, front, beside, onBroke }: { open: boolean; onOpen: (open: boolean) => void; modules: Module[]; front: readonly string[]; beside: Beside[] } & Pick<ComponentProps<typeof Catch>, 'onBroke'>) {
  const t = useT(), typed = useRef(''), [soon, setSoon] = useState(false), ready = () => { setSoon(true); void Palette.ready().catch(() => undefined) }
  useAfter(true, 1_600, ready)
  useListen('keydown', (event) => { if (event.key === 'Meta' || event.key === 'Control') ready() })
  return <>{soon || open ? <Ahead /> : null}<Dialog open={open} onOpenChange={(next) => { typed.current = ''; onOpen(next) }}><DialogContent className="ws-finder" showCloseButton={false}><DialogTitle className="sr-only">{t.search}</DialogTitle><Catch at="search" onBroke={onBroke} notice={(again) => <div className="ws-finder-broke" role="alert"><p><b>{t.findBroke}</b>{t.brokeLine}</p><Button size="sm" onClick={again}>{t.again}</Button></div>}><Suspense fallback={<label className="ws-finder-soon"><Search aria-hidden="true" /><input autoFocus aria-label={t.search} placeholder={t.search} onChange={(event) => { typed.current = event.target.value }} /></label>}><FindStart typed={typed} restore={query => { typed.current = query; onOpen(true) }} modules={modules} front={front} beside={beside} onClose={() => { typed.current = ''; onOpen(false) }} /></Suspense></Catch></DialogContent></Dialog></>
}
function FindStart({ typed, ...rest }: { typed: { current: string } } & Omit<ComponentProps<typeof Palette>, 'start'>) { return <Palette {...rest} start={typed.current} /> }
