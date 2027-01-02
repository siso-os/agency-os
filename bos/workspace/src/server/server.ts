import { lookRound } from '../stores/look.ts'
import { storeDoor } from '../stores/door.ts'
// origin: siso build. The server of a workspace: one `fetch` handler, so it runs on Node (start.ts), in Hono, or beside another app.
// One Box in memory over the store, the same class a page has, so there is one way to lay two people's work together. Every step
// waits its turn: it is judged (sight.ts), laid over what is there, numbered, written down, and only then told to the others.
import { fetchOpenRouterModels } from '@siso-blocks/loop'
import { configureRegion, setLocale } from '@siso-blocks/ui'
import { pages } from './pages.ts'
import { planSettings, reviewSettings } from './settings-proposal.ts'
import { overviewReader } from './overview.ts'
import { isBigKind } from './big-tables.ts'
import { longLists, shopLists, wholeLists } from './whole-lists.ts'
import { findBigKind, makeReady, newestOrders, readBigPage, theirRecords } from './big-query.ts'
import { bitesFor, findsIn, itStands, patiently, theirDoor, type Theirs } from './their-box.ts'
import { bigBoot, bigFigures, bigJobGuards, bigReady, createBigOverview, openNow } from './big-overview.ts'
import { forgetSmall } from './small-kept.ts'
import { turns } from './turns.ts'
import { widePage, type Part } from './wide-page.ts'
import { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { textOf } from '../docs/write.ts'
import { captureSearchText } from '../docs/passages.ts'
import { noAiInChain } from '../base/seen.ts'
import type { RefusedSale } from '../order-rules/selling.ts'
import { isDeputyOrOwner, isOwner, namesAlone, needsStep } from '../base/line.ts'
import { observed, priceClock } from '../prices/observe.ts'
import { RIVAL_FETCH_INTERVAL_MS, runRivalFetch } from '../prices/fetch.ts'
import { SEARCH_INTERVAL_MS, runRivalSearch, searchFromEnv } from '../prices/search.ts'
import { wrongBatch } from '../prices/batch.ts'
import { wrongPrice } from '../prices/guard.ts'
import { calendarResponse } from '../booking/feeds.ts'
import { bookingError } from '../calendar/resources.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { wrongPromo } from '../goods-prices/promos.ts'
import { stampMakeCost } from '../making/server.ts'
import { joinedReceipt, keepBuyCosts, keepBuyRest, stampBuyBatchCosts } from '../buying/server.ts'
import { onto, same, slim, stands as isAsMade } from '../base/merge.ts'
import { TEXTS, near, textsOf, whole as withTexts, type Texts } from '../base/far.ts'
import { stopSays } from '../order-rules/say.ts'
import { safely } from './say.ts'
import { openingConflict } from '../till/drawer.ts'
import { Asked, Taken, Twice, KINDS, PAGED, newId, type Change, type Deed, type Held, type House, type Ice, type Kind, type Kinds, type Payment, type Person, type Row, type Source, type TillReceipt, type Spot, type Word } from '../base/model.ts'
import { defaultGate, retryRun, stopRun, type SendGate, type Sends } from '../rules/run.ts'
import { OFTEN, runRules } from '../rules/turns.ts'
import { dueOn, sayMorning } from '../daily/morning.ts'
import { filledIn, type OutsideFacts } from '../goods/door.ts'
import { dueNow, jobSpecOf, patchShopJob, productFactsJob, runShopJobs, SHOP_JOB_HANDLERS } from '../shop-jobs/door.ts'
import { comesAlone } from '../supply/hold.ts'
import { evaluateAutoJobs, parseLibraryBackupNote, parseShopJobTarget } from '../watch/auto-jobs.ts'
import { mailFor } from '../numbers/send.ts'
import { longMarks, papersRound, reportsRound } from './one-by-one.ts'
import { writeBooks } from '../books/nightly.ts'
import { watchBudgets } from '../profit/tell.ts'
import { giveJob } from '../agents/jobs.ts'
import { handOn, noticed } from '../snags/snags.ts'
import { isOurs } from '../snags/fault.ts'
import { readTrouble } from '../outside/trouble.ts'
import { sayDue } from '../talk/later.ts'
import { freeQuiet } from '../agents/hold.ts'
import { tellSpent } from '../agents/purse.ts'
import { stepBacks } from '../agents/trust.ts'
import { comeAgain } from '../shop/again.ts'
import { writeNight } from '../buying/night.ts'
import { goRound } from '../repeats/acts.ts'
import { buyTheirs } from '../supply/sells.ts'
import { markWay, moveIn } from '../goods-way/way.ts'
import { lapse } from '../evening/take.ts'
import { endHolds } from '../order-rules/waits.ts'
import { approveReturnRequest, editReturnRequest, endExchangeHolds, inspectAndSettleReturn, previewReturnMoney, refuseReturnRequest } from '../after/returns.ts'
import { inTime, keepPast } from '../docs/past.ts'
import { doors as openDoors, whereFrom } from './doors.ts'
import { EgressBlockedError, isZeroEgress, resolveServerIce, serverPeerPolicy, zeroEgressFetch, zeroEgressReach, type EnvReader } from './egress.ts'
import { KEY } from '../doors/keys.ts'
import { dueCases, recordCases, restoreCases } from './case-events.ts'
import { lets, letsFind, TooMuch } from '../base/bites.ts'
import { fingerprint, RefundConflict, reserveMail } from './effect.ts'
import { WAITS_FOR, openBook, refusal } from './book.ts'
import type { Keep, Run, Written } from './sql.ts'
import { openJobs } from './jobs.ts'
import { wake } from '../cover/agent.ts'
import { NAMES } from '../runs/names.ts'
import { isOn, named } from '../own/block.ts'
import { createHash } from 'node:crypto'
import { openSeal } from './seal.ts'
import { openVault } from './vault.ts'
import { openZalo } from './zalo.ts'
import { holderOf, pageAsked } from '../base/holder.ts'
import { sessions as accountSessions, type AccountsHost } from '../accounts/sessions.ts'
import { seesCosts } from '../profit/earned.ts'
import { openLogins } from './vault-logins.ts'
import { customerPage, mayRequest, notAll, ownRecord, recordsFor, requestsOf, scopedFiles, scopedKv, scopedSecrets, seesTheirPage, supplierWorkFor } from './requests.ts'
import { openSure } from './sure.ts'
import { touches, veiled, veilHeld, veilSteps } from './veil.ts'
import { turnedDown } from '../hatch/hatch.ts'
import { LONGEST_WORD, keeps, mayReveal, tellLeft } from '../logins/logins.ts'
import { AS_A_ROLE, openLooks } from './looks.ts'
import { openDays } from './days.ts'
import { openMoved, turnsRights, whoseRights } from './moved.ts'
import { Shut, openWays, waysApi } from './ways.ts'
import { openHooks, postBy } from './hooks.ts'
import { appBehind, runsHere } from './front.ts'
import { answers, isLine, plainly, whoIs, wired, wireOf, type OwnBridgeLive, type OwnDoor, type Whole } from './own.ts'
import type { Who } from './pass.ts'
import { openDoor, type Model } from '../masks/door.ts'
import { saidBy as saidOfWhom, together } from '../masks/left.ts'
import { keepBook, lend } from '../masks/kept.ts'
import { openReplies } from '../masks/reply.ts'
import { bookDisk } from './names-disk.ts'
import { defaultModelTarget, guardInstallModelAddress, guardModelAddress, openAtWork, openSeatBites, type AtWork, type RpcReply } from './at-work.ts'
import { cookieFrom, jarOf, asksPage, carry, noPage, under } from './running.ts'
import { again as saidAgain, refused, takenIn } from '../people/refused.ts'
import { leaveDue } from '../people/leaving.ts'
import { outsideHealth, sweepOutsideCloseouts } from '../people/outside.ts'
import { SHOWS, look as lookNew } from '../people/seen.ts'
import { askIn, forgetAsks, invited, readAsk } from '../people/asking.ts'
import { another } from '../proof/twice.ts'
import { rowName } from '../base/links.ts'
import { sum as sumSays } from '../base/money-say.ts'
import { supplierNotices, supplierSale } from '../orders/supplier-sale.ts'
import { underCost } from '../orders/buy-for-sale.ts'
import { assignee } from '../roles/assignment.ts'
import { arrive, knowing } from '../roles/came.ts'
import { hiddenSupplier, limitsOf, noSupplierListPrices, noSupplierPrices } from '../roles/rights.ts'
import { shelves } from '../buying/find.ts'
import { tableLot } from '../roles/things.ts'
import { buildSupplierAvailability } from '../supply/theirs.ts'
import { dress } from '../settings/style.ts'
import { closedTo, pagesOf } from '../roles/pages.ts'
import { postRoom, routeThread } from '../inbox/post.ts'
import { prepareReplyDraft } from '../inbox/draft-reply.ts'
import { isOutsideAiAllowed } from '../inbox/privacy.ts'
import { turnsOf } from '../inbox/threads.ts'
import { sureOf } from '../base/phones.ts'
import { rulesOf } from '../send/names.ts'
import { joinConflict, owner as ownsCatalogue } from '../goods-way/join-guard.ts'
import { postSpecs } from '../goods/spec-write.ts'
import { putReady, validOfferBatch } from '../goods/ready.ts'
import type { Outway } from '../goods-stalls/stalls.ts'
import { markTurns, sayBack } from '../goods/back.ts'
import { hasGone, lineUp, pageIn, ringFor, sendMorning, stillWanted } from './due.ts'
import { CARD, openSend } from './send.ts'
import { stopPage } from './stop-page.ts'
import { openPhones, type Phones } from './phone.ts'
import { openAir, readPlace, type TypingEvent } from './air.ts'
import { MOST_ICON, SIZES, appFile, iconFile, readIcon } from './app.ts'
import { drawn, handedOn, openLook } from './look.ts'
import type { Photos } from '../found/open.ts'
import type { Holds } from './hold.ts'
import { NotThere, type Post, type Reach } from './reach.ts'
import { memorySource } from '../base/browser.ts'
import type { PaperOf } from '../print/papers.ts'
import { fileOf, type PaperKind } from '../print/sheet.ts'
import { openSide, houseAt, pictureIn } from './outside.ts'
import { openShop } from './shop.ts'
import { openThin } from './thin.ts'
import type { ClientBrand } from './client-repo.ts'
import { narrows } from '../shop/shots.ts'
import { doOnceGate, openStripe } from './stripe.ts'
import { limits } from './limits.ts'
import { oneStatement, type BankRegion } from '../bank/region.ts'
import type { CountryPack } from '../base/country-pack.ts'
import { askByKey, boardFor, importMedia, mediaLibrary, mediaTaxonomy } from '../server-kinds.ts'
import { openCountryPack } from './country-pack.ts'
import { openAdoption } from './adoption.ts'
import { openExtensions } from './extensions.ts'
import { openBankFeeds } from './bank-feed.ts'
import { openApps, type Working } from './apps.ts'
import { openChats, type Chats } from './chats.ts'
import { CHAT_WAYS } from '../chat/names.ts'
import { MAY, type App, type AppFor } from '../apps/names.ts'
import { openLatch } from './latch.ts'
import { openTrade } from './trade.ts'
import { openGenuine } from './genuine.ts'
import { openSiteCheck, SITE_CHECK_AT } from '../after/site-check-door.ts'
import { openCustomerPortal } from '../customers/portal.ts'
import { openParcelTrack } from '../deliver/track.ts'
import { openDisplays } from '../till/display-door.ts'
import { isShut } from '../trade/mine.ts'
import { openRoutes, remember, remembers } from '../came/door.ts'
import { atHost, shopAt, shopsOf } from '../shop/shops.ts'
import { openOld } from '../found/door.ts'
import { openHelp } from '../help/door.ts'
import { isAt, portOf } from './ports.ts'
import { openStalls } from './stalls.ts'
import { spokenAfter } from '../room-automations/index.ts'
import { openFeeds } from './feeds.ts'
import { openGCal } from './gcal.ts'
import { openLists } from './lists.ts'
import { oldestRateAge, openRates } from './rates.ts'
import { passOn } from '../booking/book.ts'
import { wrongCustomerJoin, joinedAttribution } from '../customers/join.ts'
import { contactIndex, checkEntry } from '../customers/who.ts'
import { reviewTiers } from '../customers/tiers.ts'
import { askDue } from '../customers/how.ts'
import { tellDue } from '../booking/tell.ts'
import type { CopyShelf } from './copies.ts'
import { causes } from '../snags/cause.ts'
import { askAgent, askPerson } from '../watch/ladder.ts'
import type { OffsiteRaw } from '../watch/offsite.ts'
import { standBackup } from './backup-notice.ts'
import { Cannot, movingAnswer, movingAsksProof, type MovingDesk } from '../moving/door.ts'
import { openWatch, OUTSIDE } from './watch.ts'
import { SERVICES, typedOf } from '../keys/services.ts'
import { slowed } from '../wires/web.ts'
import { paymentTrouble, PaymentImbalance } from '../order-rules/book.ts'
import * as foundation from './foundation.ts'
import { ONCE } from './once.ts'
import { eraser, leaving, parting, type Eraser, type Forgotten, type Ready, type Whom } from './forget.ts'
import { goneFrom } from '../trade/people.ts'
import { lastTried, weekly } from './rehearse.ts'
import { sniff } from './bytes.ts'
import { stoodAt } from './past.ts'
import { seenDay, seenThen } from './then.ts'
import { lateSteps } from '../flow/late.ts'
import { recovery } from '../then/recovery.ts'
import { stretchOf } from '../then/stretch.ts'
import { handWork, WEEK, type HandWork } from '../rules/hand.ts'
import { web, type Pictures } from './web.ts'
import { hold } from '../yes/hold.ts'
import { countedAlone } from '../stock/count-check.ts'
import { aloneBack, doneAlone, isFresh, JOINS, left as gateLeft, missingApprover, ownPays, REVERSAL, toBeRead } from '../yes/gate.ts'
import { buildApprovalMeter, isApprovalKind, isMeterWindow, type ApprovalKind, type MeterWindow } from '../yes/meter.ts'
import { mayAnswer, writesTo, ownersPrice } from '../hands/answer.ts'
import { deedSays } from '../hands/told.ts'
import { line as jobLine } from '../agents/jobs.ts'
import { fitsHour } from '../hands/fuse.ts'
import { whereIs } from '../hands/where.ts'
import { speaksFor } from '../hands/speaks.ts'
import { deputyDirectOn, isOwnAiDeputy } from '../hands/own-ai-policy.ts'
import { leaned } from '../hands/goods.ts'
import { available } from '../mine/plan.ts'
import { answered, asSeen, carries, type Edit, type Here, judge, mayCarry, mayWrite, opens, ownerOf, reaches, sees, saidBy, signed, takenOut, told, turnsSight, whyWords, seenPast, unseen, visibleName } from './sight.ts'

/** What an agent can do here (`src/hands/`). The key has been looked at already: `box` is the workspace as this agent sees it, and
 *  what it changes there is judged like anybody's. */
export type Hands = (request: Request, agent: string, box: Box) => Promise<Response>
/** So many pages and pictures one owner may have read in ten minutes: twenty websites. */
const MOST_REACHED = 600
const NOT_THERE: Record<NotThere['why'] | 'egress', [en: string, vi: string]> = {
  address: ['That is not the address of a website.', 'Đây không phải địa chỉ của một trang web.'],
  inside: ['That address leads into your own network, so it is not read.', 'Địa chỉ này dẫn vào mạng nội bộ của bạn nên không được đọc.'],
  gone: ['That website did not answer. Is the address right?', 'Trang web đó không trả lời. Địa chỉ có đúng không?'],
  large: ['That page is too large to read.', 'Trang đó quá lớn để đọc.'],
  slow: ['That website takes too long to answer.', 'Trang web đó trả lời quá lâu.'],
  egress: ['Nothing leaves this install (ZERO_EGRESS=1): only its own local model, at the one address set for it, is let in.', 'Không gì rời khỏi bản cài đặt này (ZERO_EGRESS=1): chỉ mô hình cục bộ của nó, ở đúng địa chỉ đã đặt cho nó, được dùng.'],
}
export interface Serving {
  bankRegion?: Pick<BankRegion, 'binOfGateway' | 'currency'>
  /** Optional regional pack. When `bankRegion` is omitted, `countryPack.bankRegion` supplies bank feed rules. */
  countryPack?: CountryPack
  /** What extensions declared, written against `@agency-os/sdk` (extensions.ts). Nothing more goes in once this server has begun. */
  extensions?: import('../../packages/sdk/index.ts').Registry
  /** Validated Layer-3 client repository brand metadata (`CLIENT_REPO`, `client-repo.ts`). */
  clientBrand?: ClientBrand
  accounts?: AccountsHost
  keep: Keep
  /** What the workspace opens with, the very first time. */
  first: () => Held | Promise<Held>
  /** The look somebody gave it, as `own/style.json` says it (`../settings/style.ts`). */
  style?: unknown
  /** The host signs people in itself: whose request is this? Links and sessions are then not used. */
  who?: (request: Request) => string | null | Promise<string | null>
  /** Beside `who`: the host has asked them for their password again in the last minutes. Without it nobody gets a password of the house to see there. */
  sure?: (request: Request) => boolean | Promise<boolean>
  /** Everybody's seat is open and the page says whose it takes, by a cookie (`seatOf`): to show a business on this machine, and nowhere else. */
  seats?: boolean
  hands?: Hands
  /** The servers of this business's own blocks, by the name of the block (own.ts). */
  own?: Record<string, OwnDoor>
  /** What goes to an app that runs behind is not carried there from here, but by whoever holds the door: the answer is where to (`wireOf`). */
  apart?: boolean
  /** A model that answers from what was found, a few words at a time. */
  ask?: Model
  /** The kit's own pictures, for a page that is open to everybody. */
  pictures?: Pictures
  /** And its letters: the style sheet that names them. */
  fonts?: string
  /** The public address, "https://team.example.com", when it is not the one in the request. */
  address?: string
  /** Who helps two browsers in a call find each other. Left out: a public one that is enough for most networks, and never carries a voice. */
  ice?: Ice[]
  /** Fetches a page of somebody's website for an owner (`reach.ts`). Left out: nobody's website is read. */
  reach?: Reach
  /** Names the file that holds back whatever goes out (`hold.ts`). Left out: nothing does. */
  paused?: Holds
  /** Carries a rule's message to another program. Left out: `fetch`, for a host whose lines reach only the open internet. */
  post?: Post
  /** Opens photos and writes pictures (`photos.ts`, `found/inline.ts`). Left out: a shared page goes along with its plain photo. */
  photos?: Photos
  /** Where the backups lie (`copies.ts`). Left out: they are not looked at. */
  copies?: CopyShelf
  /** What the backup's own timer wrote down about the copies in another place (`BACKUP_STATUS` in `start.ts`). Left out: nothing is read. */
  offsite?: () => OffsiteRaw
  /** Where an owner moves a whole business in (`moving/desk.ts`). Left out: the page does not offer it. */
  moving?: MovingDesk
  machine?: () => foundation.RecordOfWork
  /** A key only this server has, for what it must be able to read again (`seal.ts`). Left out: it takes no such thing in. */
  seal?: string
  /** What stands in the server's own surroundings: a key there goes before one that was pasted. */
  env?: (name: string) => string | undefined
  /** The way out to other services. Left out: the platform's own. */
  fetch?: typeof fetch
  /** Optional shorter check interval (ms) for the existing `lists` job; unset uses the default server clock. */
  listsTickMs?: number
  rivalFetchTickMs?: number
  rivalSearchTickMs?: number
}
export interface Served {
  /** `from` is the address of whoever asks, so that wrong tries can be slowed. */
  fetch(request: Request, from?: string): Promise<Response>
  /** Everything, to read. To change something, `write` as somebody. */
  box: Box
  write(who: string, changes: Change[]): Promise<Asked | null>
  /** A one-time way in, "#/door/…": for this person, or the owner. */
  link(person?: string): Promise<string>
  /** Does the owner already hold a way in that still opens? Only looked at (`welcome` in `start.ts`). */
  hasValidOwnerLink(): Promise<boolean>
  /** Has anybody signed in yet? */
  used(): Promise<boolean>
  /** Was a shop asked at an address of its own? Then nobody else answers there (`front.ts`). */
  shopHere(request: Request): boolean
  /** Completion of the optional background work started by the first opening. */
  readonly overviewReady?: Promise<void>
  /** Validated Layer-3 client repository brand metadata when booted with `CLIENT_REPO`. */
  readonly clientBrand?: ClientBrand
  close(): Promise<void>
}

/** What else a shop needs at an address of its own: the pages made for one customer, and what a browser sends back. */
const BESIDE = /^\/(?:(?:h|jobs|n|o|out|p|r|t)(?:\/|$)|in\/(?:trouble$|shop\/))/
/** The name of the deed that asks to erase somebody (`forget.ts`). */
const FORGET = 'forget'
export const MOST_BYTES = 2_000_000, MOST_CHANGES = 2_000, MOST_FILE = 25 * 1024 * 1024
/** One word between two browsers of a call. */
const MOST_WORD = 64 * 1024, ICE: Ice[] = []
/** Missed more than this, and all of it is sent instead. */
const MOST_MISSED = 5_000
/** How long a sale beyond the stock rests before its purchase is written (ms): the next sale of a rush goes in the same turn. */
const SHORT_SOON = 300
/** A page waits so long for one answer about its figures; then it asks again. Shorter than anything between the two lets a line stand still. */
const MOST_FIGURING = 25_000
/** All of the business is held in memory, at about twice its written size. A computer of its own has room for this much with ease; one object at Cloudflare has 128 MB for everything. */
const CARRIES = globalThis.navigator?.userAgent === 'Cloudflare-Workers' ? 25_000_000 : 120_000_000
function roomOf(box: Box) { let many = 0, bytes = 0; for (const kind of KINDS) for (const one of box.all(kind)) { many += 1; bytes += JSON.stringify(one).length } return { many, bytes, most: CARRIES } }
/** So much waiting for a reader who does not read: it is let go, and comes back for what it missed. */
const MOST_WAITING = 32 * 1024 * 1024

/** A day, and an hour more for the one on which the clocks go back. How many edits are walked back at most. */
const MOST_STRETCH = 25 * 3_600_000 + 60_000, MOST_BACK = 60_000

class No extends Error { readonly status: number; constructor(status: number, words: string) { super(words); this.status = status } }
/** One change on its way: whole before (`had`) and after (`whole`), and slim for the log and the others. */
type Step = Written & { had: Kinds[Kind] | null }
interface Ear { scoped?: boolean; who: string; /** The chat on their phone it belongs to. */ link?: string; /** The window it belongs to, and how that hears who is here (air.ts). */ tab?: string; here?(spots: Spot[]): void; word?(word: Word): void; typing?(event: TypingEvent): void; send?(info: { at: number; reason?: string }): void; /** Versions of pages too: a page asks for them when somebody looks. */ whole?: boolean; /** The session it came in by. */ pass?: string; /** An app of theirs reads by it. */ app?: string; tell(changes: Change[], n: number): void; /** All of it anew. It is only worked out for who has to have it sent. */ all(held: () => Held, n: number, posted?: string): void; shut(): void; still?: () => Promise<boolean>; /** Pay and accounts are held back from it for now (sure.ts). */ hushed?: () => boolean }

const json = (value: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...more } })
/** The body, or null when it is longer than it may be. Counted as it comes: what a request says of its own length is not believed. */
async function bodyOf(request: Request, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get('content-length') ?? 0) > most) return null
  const parts: Uint8Array[] = []; let size = 0
  if (request.body) for (const reader = request.body.getReader(); ;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > most) { void reader.cancel().catch(() => {}); return null } parts.push(value) }
  const out = new Uint8Array(size); let at = 0
  for (const one of parts) { out.set(one, at); at += one.length }
  return out
}
const isThing = (one: unknown): one is Record<string, unknown> => !!one && typeof one === 'object' && !Array.isArray(one)
/** The one outside service an install that lets nothing out (ZERO_EGRESS=1) still takes a key for: its own model, at the address pinned for it. */
const OWN_MODEL = 'ai-custom', OWN_MODEL_AT = SERVICES.find((one) => one.id === OWN_MODEL)!.fields.find((one) => one.id === 'address')!
const isId = (one: unknown): one is string => typeof one === 'string' && one.length > 0 && one.length <= 300
const isChange = (one: unknown): one is Change => isThing(one) && isId(one.id) && isId(one.item) && KINDS.includes(one.of as Kind) && [one.was, one.now].every((side) => side === null || isThing(side)) && !!(one.was || one.now)
/** The workspace with a few things laid over it that are not there yet, or not there any more. */
function over(here: Here, laid: Map<string, Kinds[Kind] | null>): Here {
  return {
    one: ((of: Kind, id: string | null | undefined) => { const now = laid.get(`${of}/${id}`); return now === undefined ? here.one(of, id) : (now ?? undefined) }) as Here['one'],
    all: ((of: Kind) => { const own = [...laid].filter(([key]) => key.startsWith(`${of}/`)); return own.length ? [...here.all(of).filter((one) => !laid.has(`${of}/${one.id}`)), ...own.flatMap(([, one]) => (one ? [one] : []))] : here.all(of) }) as Here['all'],
  }
}
/** Shown as itself in a browser; anything else is handed over to be saved, because it could carry a script. */
/** So long a list waits for a small picture that is being made. */
const THIN_WAIT = 250
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('base64url').slice(0, 22)
const SHOWN = /^(image\/(png|jpeg|gif|webp|avif|bmp)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf)$/

/** Whose seat a page has taken; until it takes one, the seat of whoever the house begins with. A request that came through a proxy or
 *  by another name than this machine's gets none: a tunnel to it would open the whole business to everybody. */
export function seatOf(request: Request, box: Pick<Box, 'one' | 'all'>): string | null {
  const asked = request.headers.get('host') ?? new URL(request.url).host
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(asked) || ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'cf-connecting-ip', 'via'].some((name) => request.headers.has(name))) return null
  const taken = /(?:^|;\s*)seat=([\w-]+)/.exec(request.headers.get('cookie') ?? '')?.[1], sits = (id: string | undefined) => { const one = id ? box.one('person', id) : undefined; return one && !one.agent && !one.left ? one.id : null }
  return sits(taken) ?? sits(box.one('house', 'house')?.me) ?? box.all('person').find((one) => one.access === 'owner' && !one.agent && !one.left)?.id ?? null
}
/** The business as one person sees it, held for whoever works for them. `door`: the long lists are looked up through it, and not held. */
interface Seat { box: Box; ear: Ear; door?: Theirs }
export async function serve({ bankRegion, countryPack, extensions: registry, clientBrand, accounts, keep, first, style, seats: demo, who: given, sure: hostSure, hands, own: ownDoors, apart, ask, address, pictures, fonts, ice: givenIce, reach: givenReach, post: givenPost, photos, copies, offsite, moving, machine, seal: sealWith, env, fetch: givenWay, paused, listsTickMs, rivalFetchTickMs, rivalSearchTickMs }: Serving): Promise<Served> {
  const setting: EnvReader = (name) => (env ? env(name) : process.env[name])
  // The one chokepoint out: every way out this server hands on is wrapped here, once, and reads ZERO_EGRESS=1 at each call (`egress.ts`).
  const way = zeroEgressFetch(givenWay ?? (((...asked: Parameters<typeof fetch>) => globalThis.fetch(...asked)) as typeof fetch), setting)
  const reach = givenReach && zeroEgressReach(givenReach, setting), postOut = givenPost && zeroEgressReach(givenPost, setting)
  const ice = resolveServerIce(givenIce, ICE, setting), peers = serverPeerPolicy(setting), ruled = peers.zeroEgress || peers.localOnly || peers.disablePeer
  const installationId = await keep.beside(run => String([...run("SELECT value FROM about WHERE key='installation'")][0]?.value ?? ''))
  const kept = keep.big ? await keep.big.allSmall() : await keep.all(), ears = new Set<Ear>(), seats = new Map<string, Promise<Seat>>(), runningDeeds = new Set<string>()
  let at = kept.at
  let phones: Phones | undefined, chats: Chats | undefined, sure: Awaited<ReturnType<typeof openSure>> | undefined
  /** How often each owner had a website read lately. */
  const reached = new Map<string, { n: number; until: number }>()
  /** A page or a picture of a website for one of us, so many a while. */
  const bring = async (who: string, address: string, say = (en: string, _vi: string) => en) => {
    const now = Date.now(), had = reached.get(who), many = had && had.until > now ? had : { n: 0, until: now + 600_000 }; reached.set(who, many)
    if (++many.n > MOST_REACHED) throw new No(429, say('That is a lot of pages at once. Wait a few minutes.', 'Quá nhiều trang cùng lúc. Hãy đợi vài phút.'))
    return reach!(address).catch((error: unknown) => { throw new No(422, say(...NOT_THERE[error instanceof NotThere ? error.why : error instanceof EgressBlockedError ? 'egress' : 'gone'])) })
  }
  const linked = openLook(), moduleRequest = requestsOf()
  const { inTurn, givingWay, idle } = turns()

  /** What of a change this person gets: itself, that it is gone, or nothing. */
  const forWho = (who: string, { id, of, item, was: from, now, had, whole, by, at }: Step, before: Here): Change[] => {
    // Suppress empty deltas too. Even the author and time of a private read are private.
    if (of === 'room' && who !== by && had && whole && from && now &&
        [...Object.keys(from), ...Object.keys(now)].every(key => key === 'read')) return []
    const saw = !!had && sees(before, who, of, had), was = saw || !whole ? from : null; return whole && sees(box, who, of, whole) ? [{ id, of, item, was: was && told(box, who, of, whole, was), now: was ? now && told(box, who, of, whole, now) : asSeen(box, who, of, whole), by: saidBy(box, who, of, whole, by), at }] : saw ? [{ id, of, item, was: null, now: null, by: saidBy(before, who, of, had, by), at }] : [] }
  const bridges = new Map<string, OwnBridgeLive>()
  const ownerOfChanges = (changes: Change[]) => {
    for (const [name, { records }] of bridges)
      if (records && isOn(box.one('house', 'house')!, name) && records.owns(changes)) return records
  }
  const sources = (me: Person) => [...bridges].flatMap(([name, { records }]) =>
    records && me.access !== 'guest' && answers(box.one('house', 'house')!, name, ownDoors![name]!, '/', pagesOf(box, me), closedTo(box, me)) ? [records] : [])
  const view = (who: string, whole = false, shut = false): Held => {
    let all = seenAll(who, whole)
    const me = box.one('person', who)
    if (me && !whole) for (const source of sources(me)) all = source.project(all, me)
    return shut ? veilHeld(all) : all
  }
  const seenAll = (who: string, whole: boolean): Held => Object.fromEntries(KINDS.filter((of) => whole || of !== 'past').map((of) => [of, box.all(of).filter((one) => sees(box, who, of, one)).map((one) => asSeen(box, who, of, one))]))
  /** The same without the long lists, and with the past of pages: what a seat holds. */
  const seenSmall = (who: string, shut: boolean, past = true): Held => { const all = Object.fromEntries(KINDS.filter((of) => !isBigKind(of) && (past || of !== 'past')).map((of) => [of, box.all(of).filter((one) => sees(box, who, of, one)).map((one) => asSeen(box, who, of, one))])) as Held; return shut ? veilHeld(all) : all }
  /** The business as one person sees it now, for one piece of work that only reads. The long lists are looked up, so the work goes through `patiently`. */
  const eyesOf = async (who: string, shut = false): Promise<Box> => {
    const { big } = keep, settled = () => !big || at === big.logN()
    // A connector needs the whole view. Otherwise project only small records, outside the write queue.
    let own: Box
    if (big && opensAgain(who)) {
      const ready = await openSeatBites(box, big, who, shut, settled, false)
      if (!ready) throw gone()
      own = new Box(memorySource(), ready.held)
      own.attachBacking(theirDoor({ box, big, who, shut, settled }))
    } else own = new Box(memorySource(), view(who, false, shut))
    lets(own, bitesFor(box, `${who} ${shut}`, settled))
    return own
  }
  const lookHere = (target: Person): Here => target.id === AS_A_ROLE
    ? { one: ((of, id) => (of === 'person' && id === AS_A_ROLE ? target : box.one(of, id))) as Here['one'], all: ((of) => (of === 'person' ? [...box.all('person'), target] : box.all(of))) as Here['all'] }
    : box
  const lookHeld = (owner: Person, target: Person, shut = false, kinds: readonly Kind[] = KINDS): Held => {
    const here = lookHere(target)
    let all = Object.fromEntries(kinds.filter((of) => of !== 'past').map((of) => [of, here.all(of).filter((one) => (one.id === AS_A_ROLE || sees(box, owner.id, of, one)) && sees(here, target.id, of, one)).map((one) => asSeen(here, target.id, of, one))])) as Held
    for (const source of sources(target)) all = source.project(all, target)
    if (owner.id !== target.id && all.person) all.person = all.person.map(({ dayPlan: _plan, sort: _order, ...rest }) => rest)
    return shut ? veilHeld(all) : all
  }
  /** The same for a page of an own app, with the long lists of a large business read in bites first. */
  const lookBox = async (owner: Person, target: Person, shut: boolean): Promise<Box> => {
    if (!keep.big || isLittle() || sources(target).length) return new Box(memorySource(), lookHeld(owner, target, shut))
    const records = theirRecords(keep.big, () => ({ box, here: lookHere(target), me: owner, as: target, shows: shut ? 'veiled' : 'plain' }), () => at === keep.big!.logN())
    const long = new Map<Kind, readonly unknown[]>()
    for (const kind of PAGED) if (isBigKind(kind)) long.set(kind, (await records.ready(kind)) ?? records.now(kind) ?? records.atOnce(kind))
    return new Box(memorySource(), { ...lookHeld(owner, target, shut, KINDS.filter((of) => !long.has(of))), ...Object.fromEntries(long) } as Held)
  }
  const snapshots = pages(keep.big ? 64 : 16), summaries = overviewReader(), bigOverview = keep.big ? createBigOverview(keep.big, () => isLittle()) : undefined
  foundation.onWrite(keep, () => summaries.clear())
  if (bigOverview) foundation.onWrite(keep, () => bigOverview.clear())
  keep.serves?.()
  const days = openDays(keep)
  const looks = await openLooks(keep, { one: ((of, id) => box.one(of, id)) as Here['one'], all: ((of) => box.all(of)) as Here['all'] })
  const moved = openMoved(), /** What has to be so still when the body of a request is there at last. */ stands = new WeakMap<Request, (rights: boolean) => void>()
  // One place every committed write and connector refresh clears reused answers.
  function stale(step?: Step[]) {
    summaries.clear()
    bigOverview?.clear()
    if (!step) { snapshots.revoke(() => true); return }
    snapshots.record(step)
    const loses = (here: Here, who: string) => step.some(change =>
      (change.of === 'person' && change.item === who && !change.whole) ||
      turnsSight(here, who, change) ||
      (!!change.had && !!change.whole && sees(here, who, change.of, change.had) && !sees(here, who, change.of, change.whole)))
    const roleSight = (roleId: string) => {
      if (step.some(change => change.of === 'role' && change.item === roleId)) return true
      const target: Person = { id: AS_A_ROLE, name: '', role: '', team: '', email: '', access: 'member', roles: [roleId] }
      return loses(lookHere(target), AS_A_ROLE)
    }
    snapshots.revoke((who, as) => loses(box, who) || (!!as && (as.startsWith('role:') ? roleSight(as.slice(5)) : loses(box, as))))
  }
  let wakeLists: (() => void) | undefined
  let wakeShort: ((done: readonly Pick<Step, 'of'>[]) => void) | undefined
  function tell(step: Step[], writer?: string, from?: Ear, amend: Change[] = [], erased = false) {
    // An ordinary write is replayed after the snapshot. A permission change
    // closes it immediately, even if no event stream has connected yet.
    stale(erased ? undefined : step)
    marks?.wrote(step)
    // It opens just now: nobody is here yet.
    if (!phones) return
    const whose = whoseRights(box, step)
    const turnedRoles = step.filter(change => change.of === 'role').map(change => `role:${change.item}`)
    if (whose.size || turnedRoles.length) {
      moved.now([...whose, ...turnedRoles])
      if (whose.size) { air.look(); void looks.stop(whose).catch((error) => console.error(error)) }
    }
    phones.heard(step.map(({ of, had, whole }) => ({ of, was: had, now: whole })))
    chats?.heard(step)
    if (step.some((one) => one.of === 'supply' && one.whole && (one.whole as { ask?: number }).ask && (one.whole as { ask?: number }).ask! > ((one.had as { ask?: number } | null)?.ask ?? 0))) wakeLists?.()
    if (!ears.size) return
    // What went with it (a table and its rows) is judged by how things stood.
    const before = over(box, new Map(step.flatMap((one) => (one.whole ? [] : [[`${one.of}/${one.item}`, one.had] as const]))))
    for (const ear of ears) {
      // Taken off the list: their page is shut in a moment, and says so itself.
      if (!box.one('person', ear.who)) continue
      if (erased || step.some((one) => turnsSight(box, ear.who, one)) || (sources(box.one('person', ear.who)!).length && step.some(one => one.of === 'row' || one.of === 'table'))) { ear.all(() => view(ear.who, false, ear.hushed?.()), at); continue }
      const theirs = [...(ear === from ? [] : step.filter((one) => ear.whole || one.of !== 'past').flatMap((one) => forWho(ear.who, one, before))), ...(ear.who === writer ? amend : [])], changes = ear.hushed?.() ? veilSteps({ one: ((of: Kind, id: string) => box.one(of, id) ?? before.one(of, id)) as Here['one'] }, theirs) : theirs
      // Whoever wrote it hears the number at least: a page knows by it that all before has come.
      if (changes.length || ear.who === writer) ear.tell(changes, at)
    }
  }
  const number = (changes: Omit<Step, 'n'>[]): Step[] => changes.map((one, i) => ({ ...one, n: at + i + 1 }))

  const behind = appBehind(ownDoors)
  // What the server itself changes (the first things, what a rule does) stands in the box already, and is written down from there.
  // What has to be written in the same breath as the next step the server takes itself (an answer to a form, `once.ts`).
  let collectHooks: ReturnType<typeof openHooks>['collect'] | undefined
  let along: ((run: Run) => void) | undefined
  let indexed = false
  const own: Source = { rules: true, read: async () => kept.held, write: async changes => {
    if (ownerOfChanges(changes)) throw new No(403, whyWords(box, 'gone'))
    const step = number(changes.map(one => ({ ...one, ...slim(one.was, one.now), had: one.was, whole: one.now })))
    const also = along, hooks = collectHooks?.(step)
    along = undefined
    let hits: ReturnType<typeof recordCases> = []
    await foundation.write(keep, step, run => {
      also?.(run)
      hooks?.(run)
      if (indexed) {
        reserveMail(run, box, changes)
        hits = recordCases(run, box, changes)
      }
    })
    at += step.length
    tell(step)
    for (const hit of hits) rules.wake(hit.targets, hit.change)
    if (hooks) void jobs.now('hooks').catch(error => console.error(error))
    if (phones) await ended(step)
  } }
  const marks = keep.big ? longMarks() : undefined
  const endedBeforePhones: string[] = []
  let screens: ReturnType<typeof accountSessions> | undefined
  const box = await Box.open(own, async () => { const start = await first(); return { ...start, house: start.house?.map(knowing) } }), doors = openDoors(keep, box, (session) => { screens?.revoke(session); sure?.ends(session); for (const ear of ears) if (ear.pass === session) ear.shut(); if (phones) void phones.gone({ session }).catch((error) => console.error(error)); else endedBeforePhones.push(session) })
  const bigLists = keep.big ? wholeLists(box, keep.big, () => at === keep.big!.logN(), () => PAGED.reduce((n, kind) => n + (isBigKind(kind) ? keep.big!.count(kind) : 0), 0) <= MOST_MISSED) : undefined
  if (bigLists) box.attachBacking(bigLists.backing)
  const supplyDeps = new Set<Kind>(['house', 'role', 'table', 'row', 'supply'])
  const personAccessKey = (p: Kinds['person'] | null | undefined) => (p ? JSON.stringify([p.id, p.access, p.roles, p.exception, p.left, p.agent, p.talent, p.dept, p.team, p.boss, p.away, p.cover, p.off]) : '')
  let supplyDataGen = 0
  const bumpSupply = (step: readonly { of: Kind; was?: unknown; now?: unknown; had?: unknown; whole?: unknown }[]) => {
    for (const one of step) {
      if (supplyDeps.has(one.of)) { supplyDataGen += 1; return }
      if (one.of === 'person') {
        const a = (one.had !== undefined ? one.had : one.was) as Kinds['person'] | null | undefined
        const b = (one.whole !== undefined ? one.whole : one.now) as Kinds['person'] | null | undefined
        if (personAccessKey(a) !== personAccessKey(b)) { supplyDataGen += 1; return }
      }
    }
  }
  box.heed(bumpSupply, true)
  box.overhear(bumpSupply)
  box.leaving((of, was, now) => {
    if (was === undefined || supplyDeps.has(of)) supplyDataGen += 1
    else if (of === 'person' && personAccessKey(was as Kinds['person']) !== personAccessKey(now as Kinds['person'] | null)) supplyDataGen += 1
  })
  // Whom the business knows, for the wall before every model: kept, so that nobody waits while all of it is read again.
  const names = keep.big ? keepBook({ box, disk: bookDisk(keep.big, () => at === keep.big!.logN() && !PAGED.some((of) => box.hasStaged(of))) }) : undefined
  if (names) lend(box, names) // The first model request waits for names before any text is returned.
  const bigGuards = keep.big ? bigJobGuards(box, keep.big) : undefined
  const providers = Object.entries(ownDoors ?? {}).filter(([, door]) => door.whole?.login)
  if (providers.length > 1 || (providers.length && (demo || given))) throw new Error('Choose one workspace login provider')
  const provider = providers[0]?.[1].whole
  const host = demo ? (request: Request) => seatOf(request, box) : given
  box.whole = true
  box.me = 'server'
  arrive(box)
  dress(box, style)
  let worn: House | undefined
  const wear = () => { const house = box.one('house', 'house')!; if (house !== worn) { worn = house; setLocale(house.lang); configureRegion({ currency: house.currency, timeZone: house.zone }) } }
  wear(); box.subscribe(wear)
  const say = (en: string, vi: string) => (worn?.lang === 'vi' ? vi : en)
  // A rule hears all of the talk. It answers only to what whoever made it could have read.
  const hooks = openHooks({ keep, box, inTurn, post: postOut ?? postBy(way), own: address, holds: paused, nudge: () => { void jobs.now('hooks').catch((error) => console.error(error)) } }), sends: Sends = hooks.stage
  collectHooks = hooks.collect
  let sendGateRef: SendGate | undefined
  const ruleGate: SendGate = {
    quietEnd: (now) => (sendGateRef ?? defaultGate(box)).quietEnd(now),
    isStopped: (target) => (sendGateRef ?? defaultGate(box)).isStopped(target),
  }
  const rules = runRules(box, ({ rule }, { of, now }) => !!now && sees(box, rule.by, of, now), sends, ruleGate, true)
  const recoverCases = async () => {
    if (indexed || keep.writersOpen?.() === false) return
    const pending = await keep.beside(run => { bin.indexExisting(run); return restoreCases(run, box) })
    indexed = true
    rules.wake(pending)
    await box.settled()
  }
  const past = keepPast(box), book = openBook(box), tried = weekly(keep)
  const morning = async () => {
    const now = Date.now(), day = dueOn(box, now), said = day && (await inTurn(async () => { const one = sayMorning(box, day, now); await box.settled(); return one }))
    if (!day || !said) return 0
    await sendMorning(box, send, { ...said, day, now, address })
    return 1
  }
  let shopBooted = false
  const shopJobs = async (_signal?: AbortSignal, asked = false) => {
    if (!asked && !shopBooted) { shopBooted = true; return 0 }
    const res = await inTurn(async () => {
      const out = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: Date.now(), ai: { hasKey: hasVaultModel } })
      await box.settled()
      return out
    })
    if (res.errors > 0) throw new Error(`${res.errors} shop job(s) failed`)
    return res.cardsSent + res.proposals + res.autoDeeds
  }
  /** Empty product facts, filled at night: our own web shops are read first and nobody waits for them, then what they and the suppliers say goes in at once. */
  const productFacts = async (signal?: AbortSignal, asked = false) => {
    if (!(asked ? jobSpecOf(box.one('house', 'house')?.shopJobs, 'product_facts').enabled : dueNow(box, 'product_facts'))) return 0
    const missed: string[] = [], outside: OutsideFacts[] = []
    if (!isZeroEgress(setting)) for (const [name, { facts, keys }] of Object.entries(ownDoors ?? {})) if (facts && isOn(box.one('house', 'house')!, name)) {
      const ref = keys?.name ?? name
      try { const all = await facts(() => vault.get(`own-${name}`), signal ?? AbortSignal.timeout(4 * 60_000), way); if (all) outside.push({ ref, all }) } catch (error) { missed.push(ref); console.error(`${name}:`, error instanceof Error ? error.message : error) }
    }
    const had = new Set(box.all('factNight').map((one) => one.id))
    const res = await inTurn(async () => { const out = await runShopJobs(box, { product_facts: productFactsJob(outside, missed) }, { now: Date.now(), ...(asked ? { force: ['product_facts'] } : {}) }); await box.settled(); return out })
    if (res.errors > 0) throw new Error('Product facts could not be filled in.')
    return box.all('factNight').reduce((n, one) => n + (had.has(one.id) ? 0 : filledIn(one)), 0)
  }
  /** The business as somebody gets it in a paper or a mail: with the past of pages left out, and nothing of a connector's. The long lists are looked up. */
  const viewBox = (who: string): Box | null => {
    const one = box.one('person', who)
    if (!one || one.left) return null
    const held = keep.big ? seenSmall(who, false, false) : seenAll(who, false), their = new Box({ rules: true, read: async () => held, write: async () => {} }, held)
    if (keep.big) { their.attachBacking(theirDoor({ box, big: keep.big, who, settled: () => at === keep.big!.logN() })); lets(their, bitesFor(box, who, () => at === keep.big!.logN())) }
    their.me = who
    return their
  }
  const looked = new Map<string, string>()
  const papers = () => papersRound({ box, inTurn, eyesOf: viewBox })
  const reportJob = async () => reportsRound({ box, inTurn, eyesOf: viewBox, ...(marks ? { marks } : {}), add: (mail) => send.add({ ...mail, way: 'email', alone: true }), goes: (await send.rules()).on.email === true, looked })
  // Ways to other shops, out of the blocks of this business that are on: each is called by its block and its own name.
  const outways = () => Object.entries(ownDoors ?? {}).flatMap(([name, { outways: theirs }]) => (theirs && isOn(box.one('house', 'house')!, name) ? theirs(() => vault.get(`own-${name}`)).map((one): Outway => ({ id: `${name}.${one.id}`, name: one.name, sendFields: one.sendFields?.bind(one), send: (offer, signal) => one.send(offer, signal), readBack: (code, signal) => one.readBack(code, signal) })) : []))
  const stalls = openStalls({ keep, box, inTurn, ways: outways, blocked: () => !!paused?.() || isZeroEgress(setting) })
  const feeds = openFeeds({ box, reach, inTurn }), outsideNews = portOf(registry, 'outside-news')?.open({ box, reach, inTurn, zero: () => isZeroEgress(setting) }), lists = openLists({ box, reach, inTurn, keep, env: setting, fetch: way }), rates = openRates({ box, reach, inTurn, countryPack }), outLink = address ? (key: string) => `${address.replace(/\/$/, '')}/o/${key}` : undefined
  const holder = holderOf((name) => env?.(name))
  const seal = openSeal(sealWith), vault = await openVault({ keep, seal, env, fetch: way, own: Object.fromEntries(Object.entries(ownDoors ?? {}).flatMap(([name, { keys }]) => (keys ? [[name, keys]] : []))) }), ways = await openWays({ keep, here: box, doors, seal, say, changed: async (person) => { await apps.gone(person); await chats?.gone(person); await endApps([]) }, house: () => box.one('house', 'house')!.name, tell: (to, words) => { void inTurn(async () => { box.put('notice', { id: newId(), to, by: to, at: Date.now(), words }); await box.settled() }).catch((error) => console.error(error)) } }), waysIn = waysApi(ways, doors, async (request, cookie) => { const now = await doors.session(new Request(request.url, { headers: { cookie } })); if (now) sure!.holds(now.id, now.person) }, (person, by) => link(person, by))
  const zalo = openZalo({ vault, secrets: keep.secrets, way })
  if (provider?.login) await doors.restoreApps(providers[0]![0], provider.login, seal)
  else if (keep.writersOpen?.() !== false) for (const [key] of await keep.secrets.list('app-ticket/')) await keep.secrets.take(key)
  const ownerKeys = () => json({ why: say('Only owners can use AI app keys while company sign-in is on.', 'Chỉ chủ có thể dùng khóa ứng dụng AI khi đăng nhập qua công ty.') }, 403)
  const unavailable = () => say('The company app has not responded. Please try again in a few minutes.', 'Ứng dụng của công ty chưa trả lời. Vui lòng thử lại sau ít phút.')
  const gcal = openGCal({ keep, seal, vault, box, inTurn, fetch: way })
  /**
   * May a save of the install's own model service go on? What is typed is kept, so it meets the install's guard. A new key alone is tried
   * at the address kept already, so that meets it too. An address the server's own surroundings set is the operator's and is tried before
   * both (`vault.ts`): it is held to ZERO_EGRESS=1 only, where the pinned local model is all that may be reached.
   */
  const ownModelAt = async (given: unknown): Promise<true | 'address' | 'inside' | 'egress'> => {
    const guard = (at: string) => guardInstallModelAddress(at, setting, reach ? guardModelAddress : async () => true)
    const typed = typeof given === 'string' ? given.trim() : ''
    if (typed) { const said = await guard(typed); if (said !== true) return said }
    const near = OWN_MODEL_AT.env ? env?.(OWN_MODEL_AT.env)?.trim() : undefined
    if (near) return isZeroEgress(setting) ? guard(near) : true
    if (typed) return true
    const kept = (await vault.list()).find((one) => one.id === OWN_MODEL)?.fields.find((one) => one.id === OWN_MODEL_AT.id)?.says
    return kept ? guard(kept) : true
  }
  sure = await openSure({ keep, ways: provider ? { ...ways, guarded: () => true, hasStep: async () => false } : ways, say, turned: (session) => { void inTurn(async () => { for (const ear of ears) if (ear.pass === session) ear.all(() => view(ear.who, false, ear.hushed?.()), at) }) } })
  /** Their own AI apps and the keys they made (apps.ts). In a demo nobody signs in, so no app does. */
  const apps = await openApps({ keep, here: box, reach, address, off: demo, body: bodyOf, tell: (to, en, vi) => { void inTurn(async () => { if (box.one('person', to)) box.put('notice', { id: newId(), to, by: to, at: Date.now(), words: say(en, vi) }); await box.settled() }).catch((error) => console.error(error)) } })
  const endApps = async (ids: string[]) => { for (const ear of ears) if (ear.app && (ids.includes(ear.app) || apps.isOver(ear.app))) ear.shut() }
  const logins = openLogins({ keep, seal, box, beside: (also) => { along = also } })
  const accountOn = () => isOn(box.one('house', 'house')!, 'accounts')
  const accountDesk = screens = accountSessions(box, accounts, {
    enabled: accountOn,
    visible: (who, one) => sees(box, who, 'login', one),
    prices: who => seesCosts(box, who),
    active: id => !!id && !doors.isOver(id),
    unlock: one => logins.unlock(one),
  })
  const owners = () => box.all('person').filter((one) => one.access === 'owner' && !one.agent && !one.left)
  foundation.onOutage(keep, service => {
    const name = { email: say('Email', 'Email'), whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', card: say('Card payments', 'Thanh toán thẻ'), model: say('Agent model', 'Mô hình trợ lý') }[service]
    void inTurn(async () => {
      for (const to of owners()) box.put('notice', { id: newId(), to: to.id, by: to.id, at: Date.now(),
        words: say(`${name} is unavailable. Requests are paused and will resume when the service responds.`, `${name} hiện không khả dụng. Các yêu cầu tạm dừng và sẽ tiếp tục khi dịch vụ phản hồi.`) })
      await box.settled()
    }).catch(() => console.error('Service notice unavailable'))
  })
  let postRef: ReturnType<typeof postRoom> | undefined
  const hiring = portOf(registry, 'hiring'), news = portOf(registry, 'news')
  const readers = news?.round({ box, keep, send: () => send, inTurn, address, soon: () => { void jobs.now('send') } })
  let sendPing: ReturnType<typeof setTimeout> | undefined
  const notifySend = (reason: string) => {
    if (closing || sendPing) return
    sendPing = setTimeout(() => {
      sendPing = undefined
      const info = { at: Date.now(), reason }
      for (const ear of ears) if (ear.send && box.one('person', ear.who)?.access === 'owner') ear.send(info)
    }, 100)
    ;(sendPing as { unref?: () => void }).unref?.()
  }
  const send = await openSend({ keep, box, holds: paused, vault: { list: vault.list, get: async (one) => (one === 'whatsapp' ? post.keys() : one === 'zalo' ? zalo.get() : vault.get(one)) }, address, fetch: way, wanted: (one) => (one.kind === CARD ? !!chats?.wants(one) : one.kind === 'inbox' ? !!box.one('turn', one.about) : one.kind === 'news' || one.kind === 'join' ? !!readers?.wants(one) : stillWanted(box, one)), ...(readers ? { made: readers.made } : {}), went: (one) => (one.kind === CARD ? chats?.went(one) : one.kind === 'inbox' ? postRef?.emailSent(one.about, one.ref) : inTurn(async () => { hasGone(box, one); await box.settled() })), changed: notifySend,
    needs: () => inTurn(async () => { for (const to of owners()) box.put('notice', { id: newId(), to: to.id, by: to.id, at: Date.now(), words: say('A message did not go out, or may not have. Look at “Sending outside” in the settings.', 'Có tin chưa gửi được hoặc không chắc đã gửi. Hãy xem “Gửi ra ngoài” trong cài đặt.') }); await box.settled() }) })
  sendGateRef = send
  let nudge = () => {}, hasVaultModel = Boolean(await defaultModelTarget(box, vault))
  let atwork: AtWork | undefined
  const refreshVaultModel = async () => { hasVaultModel = Boolean(await defaultModelTarget(box, vault)) }
  const vaultModel = async (): Promise<Model | null> => {
    if (!atwork || !(await atwork.hasModel())) return null
    return async function* (question, found) {
      const text = await atwork!.answerCustomer(String(question), found.map((one) => ({ title: String(one.title), words: String(one.words), href: String(one.href) })), undefined, true)
      if (text) yield text
    }
  }
  /** Nothing here reaches a model but through this. */
  const models = await openDoor({ keep, box, model: ask, resolveModel: vaultModel, hasModel: () => hasVaultModel, vault, zeroEgress: () => isZeroEgress(setting), fetch: way, log: keep.big ? keep.big.before : async (after) => { const some = await keep.since(after, 1_000); return { to: some.at(-1)?.n ?? after, end: some.length < 1_000, lines: some.flatMap(({ of, item, was }) => (was ? [{ of, item, was }] : [])) } } })
  /** What reports here does so every quarter of an hour at most; a key is not found by trying. */
  const beating = slowed(120, 60_000), asking = slowed(120, 60_000), troubled = slowed(20, 60_000), /** Everybody of a new shop on one morning, from one address. */ wantsIn = slowed(20, 3_600_000)
  /** What is wrong is told in one place (watch.ts): beside each owner's name, on the phones of whoever has one, and on Telegram. */
  const banks = await openBankFeeds({ bankRegion: bankRegion ?? countryPack?.bankRegion, keep, box, seal, inTurn, body: bodyOf, say })
  const pack = openCountryPack({ countryPack, box, write: (who, asked) => write(who, asked), recordsFor, say, No, env: setting, fetch: way })
  /** The agent an owner named for this, as long as it works here and the house is not told to be still. */
  const menderIn = () => { const house = box.one('house', 'house'), one = box.one('person', house?.mender); return one?.agent && !one.left && !one.off && !house?.still ? one : undefined }
  const watch = await openWatch({ quiet: (now) => {
    const out = banks.quiet(now)
    const fx = oldestRateAge(box, now)
    if (fx?.stale) out.set('feed.fx', { kind: 'arrive', name: ['Currency rates', 'Tỷ giá tiền tệ'], line: ['Saved exchange rates are older than a day', 'Tỷ giá đã lưu cũ hơn một ngày'], page: 'settings/money' })
    const ext = outsideHealth(box, now)
    if (ext.stuck > 0) out.set('feed.outside-close', { kind: 'jobs', name: ['Outside accounts', 'Tài khoản bên ngoài'], line: [`${ext.stuck} leaving closeout(s) still waiting`, `${ext.stuck} việc đóng tài khoản vẫn đang chờ`], page: 'people' })
    return out
  }, keep, box, vault, reach, env: setting, trying: !!demo, shelf: copies, offsite, backup: (bad) => inTurn(async () => { if (standBackup(box, owners(), bad)) await box.settled() }), cleared: (id) => inTurn(async () => { let changed = false; for (const one of box.all('notice')) if (!one.read && one.wrong?.includes(id) && one.wrong.every((each) => each === id)) { box.patch('notice', one.id, { read: true }); changed = true } if (changed) await box.settled() }), address: address ?? '', hands: { every: (id) => jobs.list().find((one) => one.id === id)?.every, again: async (id) => (await jobs.now(id)).state === 'well', hasAgent: () => !!menderIn(),
    agent: (id, { name, line, tried: did }) => inTurn(async () => {
      const agent = menderIn(), owner = ownerOf(box); if (!agent || !owner) return null
      const met = id.startsWith('snag.') ? causes(box.all('snag').filter((one) => one.how === 'outside' && one.state === 'new')).find((one) => `snag.${one.key}` === id) : undefined
      const job = met ? handOn(box, met.all[0]!, agent, met.all) : giveJob(box, agent.id, askAgent(name, line, did, worn?.lang === 'vi'))
      await box.settled()
      return box.one('job', job.id)?.agent === agent.id ? { who: agent.id, job: job.id } : null
    }),
    person: (who, { id, name, line, level, tried: did }) => inTurn(async () => { box.put('notice', { id: newId(), to: who, by: who, at: Date.now(), words: askPerson(name, line, did, worn?.lang === 'vi'), alarm: level, wrong: [id] }); await box.settled() }) },
    tell: async ({ how, level, ids, kinds, names, line, page }) => {
    const n = ids.length, vi = worn?.lang === 'vi' ? 1 : 0, all = [...new Set(names.map((one) => one[vi]))], name = `${all.slice(0, 3).join(', ')}${all.length > 3 ? ` +${all.length - 3}` : ''}`, one = n === 1 ? names[0]![vi] : name
    const says = how === 'back' ? say(`${one}: all is well again.`, `${one}: đã ổn trở lại.`) : n > 1 ? say(`${n} things are ${how === 'still' ? 'still ' : ''}wrong: ${name}.`, `${n} thứ ${how === 'still' ? 'vẫn ' : ''}có vấn đề: ${name}.`) : `${how === 'still' ? say('Still: ', 'Vẫn còn: ') : ''}${one}. ${line[vi]}.`
    const on = page.startsWith('settings/') ? ({ of: 'settings' as const, id: page.slice(9) }) : undefined
    await inTurn(async () => {
      if (how === 'back') for (const notice of box.all('notice')) if (!notice.read && notice.wrong?.some((id) => ids.includes(id))) box.patch('notice', notice.id, { read: true })
      for (const to of owners()) box.put('notice', { id: newId(), to: to.id, by: to.id, at: Date.now(), words: says, alarm: level, ...(on ? { on } : {}), ...(how === 'back' ? {} : { wrong: ids.slice(0, 40) }) })
      await box.settled()
    })
    const hour = Math.floor(Date.now() / 3_600_000), bad = how !== 'back', now = level === 'now'
    // What lies in the way of customers has a line of its own there already when it may ring (due.ts).
    if (!kinds.includes('sending') && !(bad && now && kinds.every((kind) => kind === 'customers'))) await send.add({ ...ringFor(box, bad ? (n === 1 ? (kinds[0] === 'customers' ? 'snag' : 'job') : 'alarm') : 'back', kinds.every((kind) => kind === 'customers') ? '' : one, page, address), once: `watch.${how}.${ids.join(' ').slice(0, 200)}.${hour}`, by: ownerOf(box)?.id ?? '', alone: true, until: Date.now() + 6 * 3_600_000 })
  } })
  /** One of the owners has seen it: it is quiet for all of them, and what was said of it is read. */
  const seenBy = async (who: string, ids: string[]) => {
    const unseen = await watch.seen(ids, who)
    await inTurn(async () => { for (const one of box.all('notice')) if (!one.read && one.wrong?.some((id) => ids.includes(id)) && one.wrong.every((id) => !unseen.has(id))) box.patch('notice', one.id, { read: true }); await box.settled() })
  }
  /** Each of what the server does by itself is a job of its own (jobs.ts): what goes wrong in one is written down, and the others go on. */
  const step = (id: string, does: () => number | void, when = () => true) => async (signal?: AbortSignal) => (!when() ? 0 : bigLists ? bigLists.run(id, inTurn, does, signal) : inTurn(async () => { const n = does(); await box.settled(); return n })), SOON = 60_000, LONG = 5 * SOON, OFTEN_ENOUGH = OFTEN - 1_000
  const dropped = new Set<string>()
  // Before anything runs by itself: whatever waits here lets a job begin while the rest of this is not there yet.
  const stores = storeDoor(box, keep, inTurn, bodyOf)
  const stripe = openStripe({ keep, box, vault, inTurn, body: bodyOf, say, fetch: way, holds: paused })
  const latch = await openLatch(keep), trade = await openTrade({ keep, box, latch, inTurn: (run) => inTurn(run), body: (request, most) => bodyOf(request, most), ours: (request) => ours(request), send: async (one) => { await send.add(one); await jobs.now('send') }, owner: () => ownerOf(box)?.id ?? '', fonts, stripe })
  const genuine = await openGenuine({ keep, box, inTurn: (run) => inTurn(run), body: (request, most) => bodyOf(request, most), ours: (request) => ours(request), fonts })
  const siteCheck = await openSiteCheck({ keep, box, inTurn: (run) => inTurn(run), body: (request, most) => bodyOf(request, most), ours: (request) => ours(request), fonts })
  const customerPortal = await openCustomerPortal({ keep, box, inTurn: (run) => inTurn(run), body: (request, most) => bodyOf(request, most), ours: (request) => ours(request), fonts })
  const parcelTrack = await openParcelTrack({ keep, box, fonts })
  /** How much of what is here is used, by people and by agents: counts of a fixed list, and nothing of what was done (adoption.ts). */
  const adoption = await openAdoption({ keep, features: [...KINDS.map((id) => ({ id })), ...(registry?.extensions() ?? []).map(({ id, routes, tools, pages }) => ({ id: `ext-${id}`, measured: !!(routes?.length || tools?.length || pages?.length) }))] })
  const extensions = openExtensions({ registry, box, env: setting, fetch: way, say, ownerBox: () => seatWith(PAGED, ownerOf(box)!.id), used: (id, by) => { adoption.used([`ext-${id}`], by) } }), theirHands = hands && extensions.hands(hands)
  const displays = await openDisplays({ keep, box, inTurn, taken: takenIn, fonts, qr: countryPack?.transferQr })
  const bin = recovery(box, keep, No, (who, steps, also) => commit(who, steps, undefined, [], also))
  const jobs = await openJobs({
    keep,
    jobs: [
      ...([['rules', () => inTurn(async () => {
        await recoverCases()
        const now = Date.now()
        rules.wake(await keep.beside(run => dueCases(run, now)), undefined, now)
        rules.look(now)
        lateSteps(box, now, (who, one) => sees(box, who, 'case', one))
        await box.settled()
      })], ['bin', () => inTurn(() => bin.purge())], ['later', step('later', () => sayDue(box))], ['again', step('again', () => comeAgain(box), () => !bigGuards || bigGuards.canAgain())], ['repeats', async () => { const mails = (await send.rules()).on.email === true; return step('repeats', () => goRound(box, { mails }))() }], ['night', step('night', () => writeNight(box))], ['theirs', async (signal?: AbortSignal) => {
        if (bigGuards && !bigGuards.canTheirs()) return 0
        // A supplier list alone does not enable buying to sell. Check row overrides in bites
        // before preparing every order. Existing drafts still need to be amended or cancelled.
        if (bigLists && !box.one('house', 'house')?.sellsTheirs && !box.one('house', 'house')?.sellingPolicy?.buyShort && !box.all('buy').some(b => b.sells && b.state === 'draft' && !b.placed)) {
          const overrides = await bigLists.sift('row', () => row => row.theirs === 'always', signal)
          if (overrides && !overrides.length) return 0
        }
        return step('theirs', () => buyTheirs(box))(signal)
      }], ['evening', step('evening', () => lapse(box), () => !bigGuards || bigGuards.canEvening())], ['holds', step('holds', () => endHolds(box) + endExchangeHolds(box), () => !bigGuards || bigGuards.canHolds())], ['shelf', step('shelf', () => putReady(box), () => !bigGuards || bigGuards.canShelf())], ['way', async (signal?: AbortSignal) => {
        if (bigGuards && !bigGuards.canWay()) return 0
        const now = Date.now(), some = await bigLists?.sift('row', () => { const moves = moveIn(box, now); return (row) => !!moves(row) }, signal)
        // Looked at in bites: only what comes to another step is written, and only that waits for its turn.
        return some ? (some.length && !signal?.aborted ? inTurn(async () => { const n = markWay(box, now, some); await box.settled(); return n }) : 0) : step('way', () => markWay(box))(signal)
      }], ['back', async () => { const n = step('back', () => markTurns(box))(); await n; return (await send.talk({ by: '', alone: true, answers: false })) === 'go' ? step('back-2', () => sayBack(box, Date.now(), pageIn(box, address)))() : n }], ['visits', step('visits', () => passOn(box).length)], ['remind', async () => ((await send.talk({ by: '', alone: true, answers: false })) === 'go' ? step('remind', () => tellDue(box, Date.now(), outLink))() : 0)], ['ask', step('ask', () => askDue(box, Date.now(), outLink))], ['paper', papers], ['morning', morning], ['reports', reportJob], ['stays', async () => { await inTurn(() => logins.sweep()); await inTurn(() => sweepOutsideCloseouts(box)); return step('stays', () => { forgetAsks(box); return leaveDue(box) + lookNew(box) })() }], ['budgets', step('budgets', () => { watchBudgets(box); return tellSpent(box) })], ['books', step('books', () => writeBooks(box, ownerOf(box)?.id ?? '', Date.now()))], ['held', step('held', () => freeQuiet(box) + stepBacks(box))], ['desk', step('desk', () => wake(box).length)], ['phones', () => { phones?.look(); chats?.look() }]] as const).map(([id, run]) => ({ id, every: OFTEN_ENOUGH, most: SOON, run })),
      { id: 'shop-jobs', every: OFTEN_ENOUGH, most: SOON, run: shopJobs },
      { id: 'product-facts', every: OFTEN_ENOUGH, most: LONG, run: productFacts },
      { id: 'customer-tiers', every: OFTEN_ENOUGH, most: SOON, run: step('customer-tiers', () => reviewTiers(box)) },
      { id: 'know-read', every: OFTEN_ENOUGH, most: LONG, run: async () => (await import('../docs/capture-server.ts')).runPendingCaptures({ box, keep, transcribeAudio: (req) => models.transcribeAudio(req), env: setting, inTurn }) },
      { id: 'watch', every: OFTEN_ENOUGH, most: SOON, run: () => watch.round() },
      ...(hands ? [{ id: 'atwork', every: OFTEN_ENOUGH, most: LONG, run: (signal: AbortSignal) => atwork?.look(signal) ?? 0 }] : []),
      // It begins the steps and does not wait for them: one that takes long holds up no other.
      { id: 'mend', every: OFTEN_ENOUGH, most: SOON, run: async () => { const begun = await watch.mend(); for (const one of begun) void one.catch((error) => { console.error(error) }); return begun.length } },
      ...(copies ? [{ id: 'copies', every: 15 * SOON, most: LONG, run: (_signal: AbortSignal, asked: boolean) => watch.copies(Date.now(), asked) }] : []),
      ...(offsite ? [{ id: 'offsite', every: LONG, most: LONG, run: () => watch.offsite(Date.now()) }] : []),
      ...(reach && !demo ? [{ id: 'stores', every: SOON, most: LONG, run: (signal: AbortSignal) => lookRound(box, reach, inTurn, signal) }] : []),
      ...(reach ? [{ id: 'beat', every: LONG, most: SOON, run: async () => (await watch.call(Date.now()) ? 1 : 0) }] : []),
      { id: 'stalls', every: 5 * SOON, most: LONG, run: (signal) => stalls.run(signal) },
      { id: 'send', every: OFTEN_ENOUGH, most: LONG, run: async (signal) => { await lineUp(box, send, { link: outLink, address, big: keep.big }); nudge(); return send.look(Date.now, signal) } },
      ...(hiring ? [{ id: 'hiring', every: OFTEN_ENOUGH, most: LONG, run: async () => { const n = await hiring.lettersOut(box, send, inTurn), old = hiring.outOfTime(box); if (n) void jobs.now('send'); if (old.length) await goneWith(leaving(box, new Set(old), '', Date.now()), ''); return n + old.length } }] : []),
      ...(readers ? [{ id: 'news', every: OFTEN_ENOUGH, most: LONG, run: () => readers.look() }] : []),
      { id: 'hooks', every: OFTEN_ENOUGH, most: LONG, run: (signal) => hooks.look(signal) },
      { id: 'thrown', every: 15 * SOON, most: SOON, run: async () => { await apps.tidy(); let n = 0; for (const id of turnedDown(box)) if (!dropped.has(id)) { if (await keep.dropFile(id)) n++; dropped.add(id) } return n } },
      { id: 'feeds', every: OFTEN_ENOUGH, most: LONG, run: () => feeds() }, ...(outsideNews ? [{ id: 'outnews', every: OFTEN_ENOUGH, most: LONG, run: () => outsideNews() }] : []), { id: 'cards', every: 5 * SOON, most: LONG, run: () => stripe.look() }, { id: 'gcal', every: 15 * SOON, most: LONG, run: () => gcal.syncAll(address) }, { id: 'lists', every: OFTEN_ENOUGH, most: LONG, run: () => lists.look() }, { id: 'rates', every: 360 * SOON, most: SOON, run: () => rates() },
      ...(keep.rehearse ? [{ id: 'copy', every: 15 * SOON, most: 30 * SOON, run: async (_signal: AbortSignal, asked: boolean) => { const one = await tried(asked); if (one && !one.ok) throw new Error(one.why ?? 'copy'); return one ? 1 : 0 } }] : []),
      ...extensions.jobs(LONG),
      ...Object.entries(ownDoors ?? {}).flatMap(([name, { jobs: theirs = [] }]) => theirs.map((one) => ({ id: `own-${name}-${one.id}`, name: one.name, every: Math.max(1, one.every) * SOON, most: LONG, run: async (signal: AbortSignal) => { if (!isOn(box.one('house', 'house')!, name)) return 0; const owner = await seatWith(PAGED, ownerOf(box)!.id), did = await one.run(owner, () => vault.get(`own-${name}`), signal, { fetch: way, takeOrder: (event) => shop.take(name, event) }); await owner.settled(); return did } }))),
    ],
    tell: async ({ id, name, how, why }) => {
      if (id === 'copy' && how !== 'well') await inTurn(async () => { noticed(box, 'broke', '/copy', 'Copy', say('Getting everything back', 'Lấy lại mọi thứ'), ''); await box.settled() })
      await watch.job({ id, name: name ?? NAMES[id]?.[0] ?? [id, id], how, ...(why ? { why } : {}) })
    },
  })
  let looking: Promise<unknown> = Promise.resolve()
  const look = () => { const before = looking, now = jobs.look(); looking = (async () => { await before; await now })() }
  wakeLists = () => { void jobs.now('lists').catch(() => {}) }
  const listsTimer = listsTickMs ? setInterval(() => { if (!closing) void jobs.now('lists').catch(() => {}) }, Math.max(50, listsTickMs)) : undefined
  if (listsTimer && typeof listsTimer === 'object' && 'unref' in listsTimer) listsTimer.unref()
  // A sale beyond the stock is saved by now. Its purchase is written a moment later, in a turn of its own, so it can neither hold up nor refuse the sale.
  // What fails here comes again with the clock.
  let shortSoon: ReturnType<typeof setTimeout> | undefined, shortAgain = false
  const shortLater = () => {
    shortSoon = setTimeout(async () => {
      shortAgain = false; if (!closing) await jobs.now('theirs').catch(() => {})
      shortSoon = undefined; if (shortAgain && !closing) shortLater()
    }, SHORT_SOON)
    shortSoon.unref?.()
  }
  wakeShort = (done) => {
    if (!box.one('house', 'house')?.sellingPolicy?.buyShort || !done.some(({ of }) => of === 'order' || of === 'trip' || of === 'buy')) return
    shortAgain = true; if (!shortSoon) shortLater()
  }
  const rivalStop = new AbortController()
  let rivalRunning = false
  const runRivalsIfDue = async () => {
    if (closing || rivalRunning || paused?.()) return
    const cfg = box.one('house', 'house')?.rivalFetch
    if (!cfg || cfg.on !== true) return
    if (isZeroEgress(setting)) {
      if (cfg.lastReason !== 'zero_egress') {
        await inTurn(async () => {
          const cur = box.one('house', 'house')?.rivalFetch
          if (!cur || cur.on !== true) return
          box.patch('house', 'house', { rivalFetch: { ...cur, lastRunAt: Date.now(), lastReason: 'zero_egress' } })
          await box.settled()
        })
      }
      return
    }
    if (Date.now() - (cfg.lastRunAt ?? 0) < RIVAL_FETCH_INTERVAL_MS) return
    rivalRunning = true
    try {
      await runRivalFetch(box, {
        signal: rivalStop.signal,
        write: (fn) => inTurn(async () => { fn(); await box.settled() }),
      })
    } catch (error) {
      const msg = error instanceof Error ? error.message.slice(0, 160) : 'error'
      console.error('rivalFetch failed:', error instanceof Error ? error.name : 'error')
      await inTurn(async () => {
        const cur = box.one('house', 'house')?.rivalFetch
        if (!cur) return
        box.patch('house', 'house', { rivalFetch: { ...cur, lastRunAt: Date.now(), lastStatus: 'failed', lastReason: 'error', lastError: msg } })
        await box.settled()
      }).catch(() => {})
    } finally {
      rivalRunning = false
    }
  }
  const rivalTimer = setInterval(() => { void runRivalsIfDue() }, Math.max(50, rivalFetchTickMs ?? 15 * 60_000))
  if (typeof rivalTimer === 'object' && 'unref' in rivalTimer) rivalTimer.unref()
  let rivalSearchRunning = false
  const runRivalSearchIfDue = async () => {
    if (closing || rivalSearchRunning || paused?.()) return
    const cfg = box.one('house', 'house')?.rivalSearch
    if (!cfg || cfg.on !== true || !(cfg.ownDomains?.length)) return
    const blockedReason = isZeroEgress(setting) ? 'zero_egress' : !searchFromEnv(setting) ? 'no_source' : null
    if (blockedReason) {
      if (cfg.lastReason !== blockedReason) {
        await inTurn(async () => {
          const cur = box.one('house', 'house')?.rivalSearch
          if (!cur || cur.on !== true) return
          box.patch('house', 'house', { rivalSearch: { ...cur, lastRunAt: Date.now(), lastReason: blockedReason } })
          await box.settled()
        })
      }
      return
    }
    const src = searchFromEnv(setting)!
    rivalSearchRunning = true
    try {
      await runRivalSearch(box, {
        source: src,
        signal: rivalStop.signal,
        write: (fn) => inTurn(async () => { fn(); await box.settled() }),
      })
    } catch (error) {
      const msg = error instanceof Error ? error.message.slice(0, 160) : 'error'
      console.error('rivalSearch failed:', error instanceof Error ? error.name : 'error')
      await inTurn(async () => {
        const cur = box.one('house', 'house')?.rivalSearch
        if (!cur) return
        box.patch('house', 'house', { rivalSearch: { ...cur, lastRunAt: Date.now(), lastStatus: 'failed', lastReason: 'error', lastError: msg } })
        await box.settled()
      }).catch(() => {})
    } finally {
      rivalSearchRunning = false
    }
  }
  const rivalSearchTimer = setInterval(() => { void runRivalSearchIfDue() }, Math.max(50, rivalSearchTickMs ?? SEARCH_INTERVAL_MS))
  if (typeof rivalSearchTimer === 'object' && 'unref' in rivalSearchTimer) rivalSearchTimer.unref()

  const autoJobsStatus = async (now = Date.now()) => {
    const house = box.one('house', 'house')
    const haravanInstalled = Boolean(ownDoors?.haravan)
    const haravanKeys = haravanInstalled ? await vault.get('own-haravan').catch(() => null) : null
    const watching = await watch.shown(now)
    const rawLibrary = copies?.library ? await copies.library().catch(() => null) : null
    return evaluateAutoJobs({
      box,
      now,
      runs: jobs.list(now),
      sheetSync: lists.status(),
      watching: { copies: watching.copies, offsite: watching.offsite },
      canMakeCopy: Boolean(copies?.make),
      haravan: {
        installed: haravanInstalled,
        enabled: house ? isOn(house, 'haravan') : false,
        hasToken: Boolean(haravanKeys?.token),
        hasSecret: Boolean(haravanKeys?.secret),
      },
      hasSearchSource: Boolean(searchFromEnv(setting)),
      zeroEgress: isZeroEgress(setting),
      libraryBackup: rawLibrary ? parseLibraryBackupNote(rawLibrary) : null,
    })
  }
  look()
  const air = openAir(box, ears, (id, { from, to, by, who }) => {
    const room = box.one('room', id), names = who.map((one) => box.one('person', one)?.name).filter(Boolean).join(', '), long = Math.max(1, Math.round((to - from) / 60_000))
    // Alone in a room is nothing to tell of; alone between two is a call nobody took.
    if (!room || (who.length < 2 && room.kind !== 'direct')) return
    const words = who.length < 2 ? say(`${names} called.`, `${names} đã gọi.`) : say(`Talked for ${long} min: ${names}.`, `Đã trò chuyện ${long} phút: ${names}.`)
    void inTurn(async () => { box.put('message', { id: newId(), room: id, by, at: to, words, marks: {}, talked: { from, to, who } }); await box.settled() }).catch((error) => console.error(error))
  })
  const READ_ASK_APP: App = { id: 'ask', name: 'Ask', may: MAY.read, reads: true }
  const replies = openReplies({ box, door: models, keep, inTurn, limits: limits(keep, 'stranger') })
  if (hands) {
    atwork = openAtWork({
      box, keep, vault, models, fetch: way, inTurn, env: setting,
      // Left plain: at work the pinned local model is judged before this, and a zero-egress install refuses everything else first.
      guardAddress: reach ? guardModelAddress : async () => true,
      seatOf: async (who, isHushed) => (await seat(who, isHushed, 'ask')).box,
      rpc: async (agentId, method, params = {}) => {
        const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: newId(), method, params }) })
        return (await (await agentCall(agentId, req)).json()) as RpcReply
      },
      readRpc: async (who, isHushed, method, params = {}) => {
        const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: newId(), method, params }) })
        return (await (await userReadCall(who, isHushed, req)).json()) as RpcReply
      },
    })
  }
  // A connector publishes a fresh authorised view, never its private rows or a second copy in the local log.
  const changed = (writer?: string, posted?: string) => {
    stale()
    for (const ear of ears) if (box.one('person', ear.who))
      ear.all(() => view(ear.who, false, ear.hushed?.()), at, ear.who === writer ? posted : undefined)
  }
  for (const [name, { bridge }] of Object.entries(ownDoors ?? {})) if (bridge) bridges.set(name, bridge({ box, inTurn, changed, getKeys: () => vault.get(`own-${name}`), env: env ?? ((one) => process.env[one]), fetch: way, media: { get: (id) => keep.file(id), put: (id, file) => keep.putFile(id, file), drop: (id) => keep.dropFile(id) }, kv: scopedKv(`own-${name}/`, keep.secrets), ...(reach ? { reach } : {}) }))
  const whatsappLink = async () => { for (const one of bridges.values()) { const got = await one.whatsapp?.(); if (got) return got } return null }
  const post = postRoom({ keep, box, inTurn, beside: (also) => { along = also }, body: bodyOf, seal, may: send.talk, sendEmail: async (msg) => { const res = await send.add(msg); if ('id' in res) void jobs.now('send'); return res }, ourEmails: async () => { const em = await vault.get('email'); return em?.from ? [em.from] : [] }, resendKey: async () => (await vault.get('email'))?.key, once: doOnceGate(keep), staff: (came) => chats?.staff(came) ?? Promise.resolve(came), came: (turn, at) => replies(turn, address?.replace(/\/$/, '') ?? at), link: whatsappLink, fetch: way })
  postRef = post
  nudge = post.look

  /** Who is signed in: their budget is their own, wherever they sit. */
  const insider = async (request: Request) => (await doors.session(request))?.person ?? null, working = slowed(1_800, 60_000)
  const outside = openSide({ keep, box, inTurn, beside: (also) => { along = also }, body: bodyOf, ours: (request) => ours(request), pictures, fonts, staff: insider, stripe })
  const routes = openRoutes({ box, inTurn, line: async () => (await post.wires.list()).find((one) => one.on && one.wire === 'whatsapp')?.line })
  const old = openOld({ box, inTurn })
  const openings = hiring?.door({ box, keep, inTurn, body: bodyOf, ours: (request) => ours(request), mails: async () => (await send.rules()).on.email === true, ...(fonts ? { fonts } : {}), address })
  const letters = news?.door({ box, keep, inTurn, body: bodyOf, ours: (request) => ours(request), send, soon: () => { void jobs.now('send') }, ...(fonts ? { fonts } : {}), address })
  const helps = openHelp({ box, keep, inTurn, body: bodyOf, ours: (request) => ours(request), ...(fonts ? { fonts } : {}), address })
  // The small pictures of the lists inside: known by the file and by what is in it, so one that was sent again is made again.
  const thinned = photos?.fit && openThin(async (ref) => keep.file(ref.split(' ')[0]!), photos.fit, { hand: 1500 })
  const shop = openShop({ keep, box, inTurn, beside: (also) => { along = also }, storefront: (name) => { const one = Object.hasOwn(ownDoors ?? {}, name) ? ownDoors![name]!.storefront : undefined; return one && isOn(box.one('house', 'house')!, name) ? one(() => vault.get(`own-${name}`), box.one('house', 'house')!.lang) : undefined }, body: bodyOf, ours: (request) => ours(request), pictures, fonts, address, staff: insider, latch, reach, photos, stripe, news: { goes: () => !!letters && !!address && send.leaves('email'), join: letters?.join ?? (async () => false) } })

  const undoable = new Map<string, { who: string; item: Kinds[Kind] }>()
  /** Numbered, written down with what stands beside it, and only then told to the others. */
  async function commit(who: string, step: Omit<Step, 'n'>[], from?: Ear, amend: Change[] = [], also?: (run: Run) => void, removal?: Worked) {
    const approval = step.find(s => s.of === 'deed' && (s.had as Deed | null)?.tool === FORGET && (s.had as Deed).state === 'asks' && (s.whole as Deed | null)?.state === 'done')
    if (approval) {
      const deed = approval.had as Deed
      if (!removal || !removal.row || step.length !== 2 || !step.some(s => s.of === 'row' && s.item === removal.row!.id && !s.whole)
        || !isOwner(box.one('person', deed.by)) || deed.whom !== removal.how.fingerprint()) throw new No(409, OTHER())
      // Check the original proposal in the same transaction. Only its sanitized receipt
      // and the shell go to disk. No intermediate row deletion, undo entry or event.
      const finish = book(who, step), receipt = removal.ready.step.find(s => s.of === 'deed' && s.item === deed.id)
      if (!finish || !receipt) throw new No(409, OTHER())
      receipt.id = approval.id; receipt.by = who
      receipt.whole = receipt.now = { ...(approval.whole as Deed), changes: [], told: '', why: undefined }
      const shell = removal.ready.step.find(s => s.of === 'row' && s.item === removal.row!.id)!
      shell.id = step.find(s => s.of === 'row')!.id; shell.by = who
      try { await goneWith(removal.how, deed.by, removal.ready, run => { also?.(run); finish(run) }) }
      catch (error) { const no = refusal(error); throw no ? new No(no.status, say(...no.words)) : error }
      return
    }
    keepBuyRest(step)
    bumpSupply(step)
    supplierNotices(box, step, () => over(box, new Map(step.map(one => [`${one.of}/${one.item}`, one.whole]))))
    const done = number(step), whole = done.map(({ id, of, item, by, at, had, whole }): Change => ({ id, of, item, by, at, was: had, now: whole }))
    const next = over(box, new Map(done.map(one => [`${one.of}/${one.item}`, one.whole]))), yes = book(who, step, next)
    const problem = bookingError(next, whole, Date.now())
    if (problem) throw new No(problem.status, say(...problem.words))
    let hits: ReturnType<typeof recordCases> = []
    try { await foundation.write(keep, done, run => {
      also?.(run)
      yes?.(run)
      bin.record(run, done)
      const actor = box.one('person', who)
      if (actor?.agent) {
        // Recheck inside the serialized server write. Reports go straight into
        // jobs without a deed, so include those from the committed log as well.
        const edits = whole.filter(change => change.of !== 'deed')
        const now = Date.now()
        const jobIds = () => [...run('SELECT id FROM log WHERE at>? AND who=? AND kind=?', now - 3_600_000, who, 'job')].map(row => String(row.id))
        if (!fitsHour(box, actor, edits, undefined, now, { jobIds })) {
          throw new No(429, say('That exceeds the hourly limit for this kind of work.', 'Đã vượt giới hạn trong một giờ cho loại việc này.'))
        }
      }
      reserveMail(run, next, whole)
      hits = recordCases(run, next, whole)
    }) } catch (error) {
      if (error instanceof PaymentImbalance) throw new No(409, say('The payment does not balance. Check ', 'Giao dịch không cân đối. Kiểm tra ') + error.message)
      if (error instanceof RefundConflict) throw new No(409, say('The card balance cannot cover this refund.', 'Số dư thẻ không đủ để hoàn khoản này.'))
      const no = refusal(error); throw no ? new No(no.status, say(...no.words)) : error }
    at += done.length; box.hear(whole)
    for (const { of, item, had, whole } of done) { const key = `${of}/${item}`; undoable.delete(key); if (had && !whole) undoable.set(key, { who, item: had }) }
    for (const key of undoable.keys()) { if (undoable.size <= MOST_MISSED) break; undoable.delete(key) }
    tell(done, who, from, amend)
    await ended(done)
    spokenAfter(box, done, who, (person, rule) => sees(box, person, 'roomrule', rule))
    // A card refund somebody wrote or agreed to goes out at once. One that does not get through is sent in the round of `cards`.
    for (const { of, had, whole } of done) if (of === 'payment' && !had && whole && (whole as Payment).dir === 'back' && (whole as Payment).way === 'card') void stripe.executeRefund(whole as Payment).catch((error) => { console.error(error) })
    await parted(done, who)
    for (const hit of hits) rules.wake(hit.targets, hit.change)
    past.heard(whole); rules.heard(whole); if (done.some((one) => SHOWS.has(one.of))) lookNew(box); await box.settled()
    if (atwork) {
      for (const { of, had, whole: next } of done) {
        if (of !== 'message' || had || !next) continue
        const msg = next as Kinds['message'], sender = box.one('person', msg.by), room = box.one('room', msg.room)
        if (!sender || sender.agent || !room || room.kind !== 'direct') continue
        const peer = room.people.map((id) => box.one('person', id)).find((one) => one?.agent && !one.off && !one.left && !!one.mind?.on)
        if (peer) void atwork.answerChat(room.id, msg.id, msg.by, peer.id)
      }
    }
    wakeShort?.(done)
    for (const { of, had, whole: next } of done) {
      if (of !== 'turn' || had || !next) continue
      const turn = next as Kinds['turn'], thread = box.one('thread', turn.thread)
      if (turn.way === 'in' && thread?.wire === 'pretend') void replies(turn, address?.replace(/\/$/, '') ?? '')
    }
    for (const { of, whole: next } of done) {
      if (of === 'doc' && next && !(next as Kinds['doc']).bin && (next as Kinds['doc']).capture?.status === 'pending') {
        void jobs.now('know-read').catch(() => {})
        break
      }
    }
  }
  /** Whoever is not here any more comes in no way, whoever wrote it down: somebody, or the clock on their last day. */
  async function ended(done: Pick<Step, 'of' | 'item' | 'had' | 'whole' | 'by'>[]) {
    for (const { of, item, had, whole } of done) if (of === 'person' && (!whole || ((whole as Person).left && !(had as Person | null)?.left))) { await doors.gone(item); await apps.gone(item); await phones?.gone({ person: item }); await chats?.gone(item); for (const ear of ears) if (ear.who === item) ear.shut(); seats.delete(item); seats.delete(`${item} hushed`) }
    for (const { of, item, had, whole } of done) if (of === 'person' && (!whole || (whole as Person).left) && !(had as Person | null)?.left) for (const { to, login } of tellLeft(box, item)) box.put('notice', { id: newId(), to, by: to, at: Date.now(), words: say(`Change the password of ${login.name}: ${(had as Person).name} knew it and has left.`, `Hãy đổi mật khẩu ${login.name}: ${(had as Person).name} biết mật khẩu này và đã nghỉ.`), on: { of: 'login', id: login.id } })
    for (const one of done) if (isShut(box, one)) await latch.shut(one.item)
    // Who may have an app of their own hangs on the rules, the roles and who has which.
    if (done.some(({ of }) => of === 'house' || of === 'role' || of === 'person')) { await endApps(await apps.look()); await chats?.turned() }
    for (const { of, item, had, whole } of done) if (of === 'person' && (had as Person | null)?.access === 'owner' && ((whole as Person | null)?.access !== 'owner' || (whole as Person).left)) await lessThan(had as Person)
    // Somebody else changed what they may do: every browser they were in is signed out, and whoever signs in after it begins with what holds now. Whoever has
    // no password stays in, because no link would let them back: their page is sent anew at once all the same, with what they may still see.
    for (const { of, item, had, whole, by } of done) if (of === 'person' && had && whole && by !== item && turnsRights(had as Person, whole as Person) && ways.guarded(item)) {
      await doors.others(item)
      box.put('notice', { id: newId(), to: item, by: box.one('person', by) ? by : item, at: Date.now(), words: say('What you may do here was changed, so you were signed out everywhere. It counts from now on.', 'Quyền của bạn ở đây vừa được thay đổi nên bạn đã bị đăng xuất trên mọi thiết bị. Quyền mới có hiệu lực từ bây giờ.') })
    }
  }
  /** An owner is one no longer. Agents that worked with a key they made stand still, so the owners hear of it. */
  async function lessThan({ id, name }: Person) {
    const still = (await doors.noOwner(id)).map((one) => box.one('person', one)?.name).filter(Boolean).join(', ')
    if (still) for (const to of box.all('person')) if (to.access === 'owner' && !to.agent && !to.left) box.put('notice', { id: newId(), to: to.id, by: to.id, at: Date.now(), words: say(`${name} is no owner any more, so the keys they made have stopped. Make a new key for: ${still}.`, `${name} không còn là chủ, nên các khoá họ tạo đã ngừng. Hãy tạo khoá mới cho: ${still}.`) })
  }
  /** What needs a yes first is not made: it is kept as a deed that asks, and whoever wants it hears who has to say so. */
  async function holds(who: string, step: Omit<Step, 'n'>[], yes: Deed | undefined, receipt?: (run: Run, count: number, asked?: Asked) => void, pressed = false): Promise<Asked | null> {
    const held = hold(box, who, step.map(({ id, of, item, had, whole, by, at }) => ({ id, of, item, was: had, now: whole, by, at })), yes, Date.now(), pressed)
    if (!held) return null
    // Two customers put together is one step of many parts, and only the whole of it says that it waits. With nobody to answer it, it is not asked.
    const made = held.keep.find((one) => one.of === 'deed' && one.item === held.deed)?.now as Deed | undefined, nobody = made?.gates?.includes(JOINS) ? missingApprover(box, made.by, made.changes) : undefined
    if (nobody) throw new No(403, nobody)
    // Asked again with the same words, after an answer that got lost on the way: it waits already.
    const asked = new Asked(held.words, held.deed)
    if (!box.one('deed', held.deed)?.gates) await commit(who, held.keep.map(({ was, now, ...one }) => ({ ...one, ...slim(was, now), had: was, whole: now })), undefined, [], run => receipt?.(run, held.keep.length, asked))
    return asked
  }
  /** Whoever was taken off the list of people at a customer, and stands with no other customer either. */
  async function parted(done: Pick<Step, 'of' | 'had' | 'whole'>[], by: string) {
    const ids = new Set(done.flatMap(({ of, had, whole }) => (of === 'buyer' ? goneFrom(had as Kinds['buyer'] | null, whole as Kinds['buyer'] | null).map((one) => one.id) : []))); for (const one of box.all('buyer')) for (const each of one.people ?? []) ids.delete(each.id)
    if (ids.size) await goneWith(parting(box, ids, by, Date.now()), by)
    // Somebody who applied and was taken out is out for good: nothing of it stays in the log.
    // Whoever no longer works here takes their hours with them.
    const went = done.flatMap(({ of, had, whole }) => (of === 'person' && had && (!whole || (whole as Person).left) && !(had as Person).left ? [had.id] : [])); if (went.length) await days.wipe(went)
    const left = new Set(done.flatMap(({ of, had, whole }) => (of === 'hopeful' && had && !whole ? [had.id] : []))); if (left.size) await goneWith(leaving(box, left, by, Date.now()), by)
  }
  /** The box hears who is gone. An answer may be on its way that still says who it was: whoever hides names is told first, and keeps it no longer than that answer. */
  const hearGone = (whole: Step[]) => models.erase(whole.map(({ of, item }) => `${of}/${item}`), together([...whole.flatMap(({ of, had }) => (had ? [saidOfWhom(of, had, box)] : []))]), () => box.hear(whole.map(({ id, of, item, by, at, whole: now }) => ({ id, of, item, by, at, was: null, now, had: undefined })), true))
  async function goneWith(how: Eraser, by: string, ready?: Ready, approve?: (run: Run) => void): Promise<Forgotten> {
    if (ready) how.approve = run => {
      if (!isOwner(box.one('person', by)) || !keep.still?.(how, ready)) throw new No(409, OTHER())
      approve?.(run)
    }
    const { step, lines } = await keep.erase(how, by, Date.now(), ready), whole = step.map((one): Step => ({ ...one, had: box.one(one.of, one.item) ?? null }))
    at += step.length + 1; hearGone(whole); if (keep.big) forgetSmall(keep.big)
    box.changes = []; undoable.clear(); tell(whole, undefined, undefined, [], true)
    return { ...how.said(), lines, ...(keep.tidy?.() === false ? { later: true as const } : {}) }
  }
  const OTHER = () => say('What belongs to this customer has changed since you were asked. Nothing was erased. Look at it again.', 'Dữ liệu của khách này đã thay đổi từ lúc bạn được hỏi. Chưa xoá gì. Hãy xem lại.')
  type Worked = { row?: Row; how: ReturnType<typeof eraser>; ready: Ready }
  async function readied(whom: Whom, by: string, field?: import('../base/model.ts').Mention): Promise<Worked> {
    const { row, how, steps } = await inTurn(async () => {
      const thread = whom.of === 'thread' ? box.one('thread', whom.id) : undefined
      const row = box.one('row', whom.of === 'row' ? whom.id : thread?.row)
      if (row?.joined) throw new No(409, OTHER())
      if (row?.erased || (!row && !thread)) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
      const how = eraser(box, row ? { of: 'row', id: row.id } : whom, by, Date.now(), field)
      return { row, how, steps: keep.ready?.(how) }
    })
    if (!steps) return { row, how, ready: await keep.foresee(how) }
    let ready!: Ready
    await givingWay(async () => {
      if (closing) throw new No(503, say('The app is being closed.', 'Ứng dụng đang đóng.'))
      for (const until = performance.now() + 6; performance.now() < until;) {
        const next = steps.next()
        if (next.done) { ready = next.value; return true }
      }
      return false
    })
    return { row, how, ready }
  }
  const foresee = async (who: string, whom: Whom) => {
    const { how, ready } = await readied(whom, who)
    if (!keep.still?.(how, ready)) throw new No(409, OTHER())
    const visible = (key: string) => { const [kind, id] = key.split('/') as [Kind, string], it = box.one(kind, id); return !!it && sees(box, who, kind, it) }
    const papers = how.papers.filter(visible), list = how.list.filter(visible)
    const current = new Set(how.list)
    const historyOnly = new Set(ready.found.filter(e => e.kind !== 'deed').map(e => e.kind + '/' + e.item).filter(key => !current.has(key)))
    return { papers, more: how.papers.length - papers.length, is: how.fingerprint(), list,
      hidden: how.list.length - list.length, historyOnly: historyOnly.size,
      mentions: how.mentions, hiddenMentions: how.hiddenMentions(), maybe: how.said().maybe, retention: offsite?.().retention }
  }
  async function forget(who: string, asked: Whom, told: number, is: unknown, field: unknown): Promise<Forgotten | Asked> {
    const release = keep.holdCopies?.()
    try {
      const preview = await readied(asked, who)
      if (is !== preview.how.fingerprint() || told !== preview.how.papers.length) throw new No(409, OTHER())
      const pick = field && preview.how.mentions.find(one => same(one, field))
      if (field && !pick) throw new No(409, OTHER())
      const chosen = pick ? await readied(asked, who, pick as import('../base/model.ts').Mention) : preview
      return await inTurn(async () => {
        if (!keep.still?.(preview.how, preview.ready) || !isOwner(box.one('person', who))) throw new No(409, OTHER())
        const { row, how, ready } = chosen
        if (pick && !how.mentions.some(one => same(one, pick))) throw new No(409, OTHER())
        if (row && !pick) {
          const now = Date.now(), out = { id: newId(), of: 'row' as const, item: row.id, was: row, now: null, by: who, at: now }
          const deed: Deed = { id: newId(), by: who, at: now, tool: FORGET, state: 'asks', changes: [out], whom: how.fingerprint(),
            told: told ? say(`Erase for good, including ${told} papers`, `Xoá vĩnh viễn, cùng ${told} giấy tờ`) : say('Erase for good', 'Xoá vĩnh viễn') }
          const waits = await holds(who, [{ ...out, had: row, whole: null }, { id: newId(), of: 'deed', item: deed.id, was: null, now: deed, by: who, at: now, had: null, whole: deed }], undefined)
          if (waits) return waits
        }
        return goneWith(how, who, ready)
      })
    } finally { release?.() }
  }
  /** What is not theirs is not there: it is answered the same, so nobody finds out what there is by asking for it. */
  const refuse = (why: string) => new No(why === whyWords(box, 'gone') ? 404 : 403, why)
  // Only report a competing self-claim when the log proves that the row was
  // free and this person could have claimed it. The request alone cannot.
  async function claimConflict(here: Here, who: string, row: Row, change: Change) {
    const rule = here.one('table', row.table)?.assignment
    if (!rule || !rule.unassigned || !change.was || !change.now) return
    const { field } = rule
    if (assignee(here, (change.now as Row).values?.[field]) !== who) return
    const winner = assignee(here, row.values[field])
    if (!winner || winner === who) return
    const [last] = await keep.about('row', row.id, 1)
    if (!last?.was || !last.now || last.by !== winner || assignee(here, (last.now as Row).values?.[field]) !== winner) return
    const before = onto(last.now, last.was, row) as Row
    if (assignee(here, before.values[field]) !== undefined || !same(before.values[field], (change.was as Row).values?.[field])) return
    const claim = onto(change.was, change.now, before) as Row
    if (mayWrite(here, who, { of: 'row', was: before, now: claim }) !== true) return
    const name = visibleName(here, who, winner)
    return new No(409, name ? say(`${name} has just taken this one.`, `${name} vừa nhận khách này.`)
      : say('Somebody else has just taken this one.', 'Người khác vừa nhận khách này.'))
  }
  /** One person's step, whole or not at all. `Asked` when it has to wait for somebody's yes. */
  const write = async (who: string, asked: Change[], from?: Ear, /** An app of theirs does it. */ app?: string, /** It comes from a chat of theirs. */ link?: string, envelope?: { id: string; result?: TillReceipt }, /** Whoever is signed in did it on their own screen. Only the doors of the screen say so. */ pressed = false): Promise<Asked | null> => {
    const deed = asked.filter(s => s.of === 'deed' && (s.now as Deed | null)?.state === 'done').map(s => box.one('deed', s.item)).find(d => d?.state === 'asks' && d.tool === FORGET)
    const id = deed?.changes.find(s => s.of === 'row' && !s.now)?.item
    const release = id && keep.holdCopies?.()
    try {
      const removal = id && deed ? await readied({ of: 'row', id }, deed.by) : undefined
      const waits = await inTurn(() => writeInTurn(who, asked, from, app, link, envelope, removal, pressed))
      // Somebody's own screen, or an agent. What a job or an app writes in their name is neither.
      const agent = !!box.one('person', who)?.agent
      if (!waits && (pressed || agent)) adoption.used(asked.map((one) => one.of), agent ? 'agent' : 'person')
      return waits
    } finally { if (release) release() }
  }
  async function writeInTurn(who: string, asked: Change[], from?: Ear, app?: string, link?: string, envelope?: { id: string; result?: TillReceipt }, removal?: Worked, pressed = false): Promise<Asked | null> {
    if (ownerOfChanges(asked)) throw new No(403, whyWords(box, 'gone'))
    const conflict = () => new No(409, say('This till request conflicts with a previous sale.', 'Yêu cầu này xung đột với giao dịch trước đó.'))
    const digest = envelope && fingerprint(asked)
    if (envelope) {
      const row = await keep.beside(run => [...run('SELECT * FROM till_receipt WHERE id=?', envelope.id)][0])
      if (row) {
        if (row.principal !== who && envelope.id.startsWith('return/')) throw new No(403, say('Wrong till operator.', 'Sai người dùng quầy.'))
        if (row.principal !== who || row.fingerprint !== digest) throw conflict()
        envelope.result = JSON.parse(String(row.receipt)) as TillReceipt
        return null
      }
    }
    const receipt = (run: Run, count: number, wait?: Asked) => {
      if (!envelope || !digest) return
      envelope.result = { id: envelope.id, at: at + count, fingerprint: digest, ...(wait ? { asked: { deed: wait.deed, words: wait.message } } : {}) }
      run('INSERT INTO till_receipt VALUES(?,?,?,?)', envelope.id, who, digest, JSON.stringify(envelope.result))
    }
    if (link && (!chats || chats.isOver(link))) throw new No(403, whyWords(box, 'gone'))
    if (app && (apps.isOver(app) || touches(box, asked))) throw new No(403, whyWords(box, 'gone'))
    const had = await keep.known(asked.map((one) => one.id)), laid = new Map<string, Kinds[Kind] | null>(), here = over(box, laid), step: Omit<Step, 'n'>[] = [], amend: Change[] = [], now = Date.now(), returned = new Set<string>(); let lost = 0
    if (envelope && (had.size || new Set(asked.map(one => one.id)).size !== asked.length)) throw conflict()
    const answers = asked.map((one) => answered(box, who, one)).filter((one) => !!one)
    const staleSettings = reviewSettings(box, who, asked, answers)
    if (staleSettings) throw new No(409, staleSettings)
    for (const sent of asked) {
      const { id, of, item } = sent
      // The same request again is the first answer again. The same key with something else in it is refused, whoever comes with it.
      if (another(of, here.one(of, item), sent)) throw new No(409, say('That was asked for already, and it said something else then. Look at what is there.', 'Việc này đã được yêu cầu với nội dung khác. Hãy xem lại khoản đã ghi.'))
      const before = had.get(id)
      // A key belongs to one thing and to whoever used it first: what comes under it for something else was never done.
      if (before && (before.of !== of || before.item !== item || before.by !== who)) throw new No(409, say('That key was used for something else already. Load the page again and do it once more.', 'Mã này đã dùng cho việc khác. Hãy tải lại trang rồi làm lại.'))
      if (before) continue
      had.set(id, { of, item, by: who })
      const was = here.one(of, item) ?? null, key = `${of}/${item}`
      const taken = of === 'row' && !was ? undoable.get(key) : undefined
      const fixed = withTexts(sent, was as Row | null, of === 'row' && was ? here.one('table', (was as Row).table) : undefined, taken?.who === who ? taken.item as Row : undefined), change = fixed === 'lost' ? sent : fixed
      if (of === 'person' && was && change.was && change.now) {
        const before = (change.was as Person).dayPlan, after = (change.now as Person).dayPlan
        if (!same(before, after) && (who !== item || !isAsMade({ dayPlan: after }, { dayPlan: before }, was)))
          throw new No(409, say('Your plan changed. Try again.', 'Kế hoạch đã thay đổi. Hãy thử lại.'))
      }
      // A parked bill is taken as a whole. Merging a stale tab's claim would hand it out twice.
      if (envelope && of === 'order' && was && 'drawer' in was && was.drawer && 'state' in was && was.state === 'draft' && !same(change.was, asSeen(here, who, of, was))) throw conflict()
      if (envelope && of === 'order' && was && 'state' in was && was.state === 'over' && envelope.id.startsWith('return/') && !same(change.was, asSeen(here, who, of, was))) throw conflict()
      // Made twice (two people begin the same round): the first one stands, and what is written in it comes after.
      const twice = !change.was && !!change.now && !!was, mine = twice ? was : (onto(change.was, change.now, was) as Kinds[Kind] | null)
      // A queued swipe (or its undo) may arrive after a newer read on another device.
      if (of === 'room' && was && mine && change.was && change.now && 'read' in change.now && 'read' in change.was) {
        const previous = (change.was as Kinds['room']).read[who] ?? 0
        const current = (was as Kinds['room']).read[who] ?? 0
        const target = (mine as Kinds['room']).read[who] ?? 0
        if (previous !== current && target < current) throw new No(409, say('Read position changed on another device.', 'Vị trí đọc đã thay đổi trên thiết bị khác.'))
      }
      // Part of a yes to an agent, or of taking back what it did: word for word what the agent asked for, so it is judged as the agent's.
      const yes = answers.find((one) => carries(one, who, of, item, was, mine, box)), agent = yes?.deed.by
      // What is not theirs is not there: the answer is the same, so nobody finds out what there is by asking for it.
      if (was && !reaches(here, who, of, was) && !(agent && reaches(here, agent, of, was))) {
        const taken = of === 'row' && !agent && !app && await claimConflict(here, who, was as Row, change)
        throw taken || refuse(whyWords(box, 'gone'))
      }
      if (!was && change.was) { lost += 1; continue }
      // An offline tick or undo must not overwrite a newer status or remove work already started on the next occurrence.
      if (of === 'row' && was && change.was && !agent && !app) {
        const old = change.was as Row, after = change.now as Row | null
        const tookRepeat = !after && old.again && /\.\d{4}-\d{2}-\d{2}$/.test(item)
        const completion = after && old.done !== after.done
        const reassigned = completion && here.one('table', old.table)?.fields.some(field =>
          field.type === 'person' && !same(old.values?.[field.id], (was as Row).values?.[field.id]))
        if (reassigned || ((tookRepeat || completion) && !isAsMade(after, old, asSeen(here, who, of, was) as Row)))
          throw new No(409, say('This task changed. Review it and try again.', 'Việc này đã thay đổi. Hãy kiểm tra và thử lại.'))
      }
      // Taken back only while it stands as it was made: written over or built on a moment ago, by anybody, it stays with them.
      if (yes?.back && was && (!isAsMade(change.now, change.was, asSeen(here, who, of, was)) || (!mine && leaned(here, yes.deed).has(item)))) throw new No(409, say('Somebody has changed that since, or added to it. It was left as they have it.', 'Có người đã sửa hoặc thêm vào mục này. Hệ thống giữ nguyên như hiện tại.'))
      const blind = unseen(here, who, change)
      if (blind) throw refuse(blind)
      if (fixed === 'lost') throw new No(409, say('The long text of this product was not read yet, so nothing was written over it. Open the product and do it once more.', 'Phần mô tả dài của sản phẩm này chưa tải xong nên hệ thống không ghi đè. Hãy mở sản phẩm rồi làm lại.'))
      if (of === 'row' && was && !agent && !app && change.was && change.now) {
        const row = was as Row, rule = here.one('table', row.table)?.assignment
        if (rule) {
          const prior = (change.was as Row).values?.[rule.field], target = (change.now as Row).values?.[rule.field]
          if (!same(prior, target) && !same(prior, row.values[rule.field])) {
            throw await claimConflict(here, who, row, change) ||
              new No(409, say('The seller changed. Refresh before reassigning.', 'Người bán đã thay đổi. Hãy tải lại trước khi phân công.'))
          }
        }
      }
      // Undo brings back all of what was there, with what is not for them.
      const back = was ? undefined : undoable.get(key), again = !!back && back.who === who && same(asSeen(here, who, of, back.item), mine)
      let next = again ? back.item : signed(agent && !yes.back ? agent : who, of, was, of === 'house' && mine && was ? { ...(mine as House), me: (was as House).me } : mine, here)
      if (of === 'rival' && next) next = observed(box, here, was as Kinds['rival'] | null, next as Kinds['rival'], now)
      if (of === 'row' && next) next = priceClock(here, who, was as Kinds['row'] | null, next as Kinds['row'], now)
      if (of === 'row' && was && next && !agent && !app && here.one('person', who)?.access === 'owner') {
        const row = next as Row, rule = here.one('table', row.table)?.assignment
        if (rule) {
          const value = row.values[rule.field], previous = Array.isArray(value) && value.length === 1 ? value[0] : value
          if (typeof previous === 'string' && here.one('person', previous)?.left && !same(value, (was as Row).values[rule.field])) {
            next = { ...row, values: { ...row.values, [rule.field]: [] } }
            const words = say('That seller has left. The customer is now unassigned.', 'Người bán này đã nghỉ. Khách hàng hiện chưa được phân công.')
            const notice: Kinds['notice'] = { id: newId(), to: who, by: who, at: now, words, on: { of: 'row', id: item } }
            step.push({ id: newId(), of: 'notice', item: notice.id, by: who, at: now, was: null, now: notice, had: null, whole: notice })
          }
        }
      }
      if (of === 'buy' && next && was) next = keepBuyCosts(here, who, was as Kinds['buy'], next as Kinds['buy'])
      // Route ephemeral inbox typing strictly through in-memory air.ts pub/sub (zero SQLite WAL writes).
      if (of === 'thread' && was && next && !same((was as Kinds['thread']).typing, (next as Kinds['thread']).typing)) {
        const prevT = (was as Kinds['thread']).typing ?? {}, nextT = (next as Kinds['thread']).typing ?? {}
        const diffKeys = [...new Set([...Object.keys(prevT), ...Object.keys(nextT)])].filter((k) => prevT[k] !== nextT[k])
        if (diffKeys.length > 0 && diffKeys.every((k) => k === who)) {
          air.type(who, item, nextT[who] !== undefined, now)
          const clean = { ...(next as Kinds['thread']) }
          if ((was as Kinds['thread']).typing === undefined) delete clean.typing
          else clean.typing = (was as Kinds['thread']).typing
          next = clean
        }
      }
      if (next && next.id !== item) throw new No(400, say('That change is not one.', 'Thay đổi không hợp lệ.'))
      if (next !== mine || twice) amend.push({ id: newId(), of, item, was: null, now: next && asSeen(box, who, of, next), by: who, at: now })
      if (envelope && twice) throw conflict()
      if (same(was, next)) {
        if (envelope) throw conflict()
        continue
      }
      if (of === 'contactKey' && next && !was) {
        const key = next as Kinds['contactKey']
        if (typeof key.value === 'string' && contactIndex(here).find(key.kind, key.value).length) throw new No(409, say('This account is already linked.', 'Tài khoản này đã được liên kết.'))
      }
      const entry = of === 'row' && next && !same((was as Row | null)?.intake, (next as Row).intake)
      if (of === 'row' && next && (entry || (!was && !again && !agent && !app))) {
        const error = checkEntry(here, who, was as Row | null, next as Row)
        if (error) throw new No(!was && !(next as Row).intake?.file ? 400 : 409, error)
      }
      const checked = of === 'buy' && was && next ? joinedReceipt(here, who, was as Kinds['buy'], next as Kinds['buy'], step)
        : of === 'row' && next && (entry || (was && joinedAttribution(box, asked, was as Row, next as Row))) ? { ...next as Row, came: (was as Row | null)?.came } : next
      const edit: Edit = { of, was, now: checked, back: again, app }, said = agent ? mayCarry(here, who, agent, edit) : mayWrite(here, who, edit)
      if (of === 'case' && said === whyWords(box, 'stepped')) throw new No(409, said)
      if ((of === 'case' || of === 'flow' || of === 'day') && said === whyWords(box,'unfilled')) throw new No(400, said)
      if (said !== true && of === 'row' && !agent && !app && ownsCatalogue(box.one('person',who)) && ((was as Row | null)?.joined || (next as Row | null)?.joined)) {
        throw new No(409,say('This product was merged or is still in use. Review the merge again.', 'Sản phẩm đã gộp hoặc vẫn đang được dùng. Hãy kiểm tra lại.'))
      }
      if (said !== true) throw refuse(said)
      if (!was && of === 'drawer' && next) {
        const conflict = openingConflict(here, next as Kinds['drawer'])
        if (conflict) throw new No(409, conflict)
      }
      // An app answers for nobody, whichever way it came in, except a deputy's own AI managing supplier code pairs when enabled (and undoing earlier pair deeds even after the brake is pulled).
      const appendedPairSteps = edit.of === 'pair' && edit.now ? (edit.now as Kinds['pair']).steps.slice((edit.was as Kinds['pair'] | null)?.steps.length ?? 0) : []
      const purePairUndo = appendedPairSteps.length > 0 && appendedPairSteps.every((s) => !!s.undoes)
      const realPerson = here.one('person', who)
      const ownAiRules = here.one('house', 'house')?.ownAi
      const ownAiPair = edit.of === 'pair' && (deputyDirectOn(realPerson, ownAiRules) || (purePairUndo && isOwnAiDeputy(realPerson, ownAiRules)))
      if (app && !agent && !ownAiPair && speaksFor(edit, who)) throw refuse(whyWords(box, 'agent'))
      laid.set(key, next)
      step.push({ id, of, item, by: who, at: now, ...slim(was, next), had: was, whole: next }); if (yes?.back || (of === 'deed' && answers.some((one) => one.back && one.deed.id === item))) returned.add(id)
      // Approval already has a list of exclusive files. The ordinary bin step would also move shared ones.
      if (!removal) for (const file of takenOut(here, of, was, next)) { const had = here.one('file', file.id)!; const own = newId(); if (yes?.back) returned.add(own); laid.set(`file/${file.id}`, file); step.push({ id: own, of: 'file', item: file.id, by: who, at: now, ...slim(had, file), had, whole: file }) }
    }
    // A completion or handoff by someone else also ends the pick on an offline teammate's account.
    // Only inspect changed work. Never treat a filtered or partially loaded client list as evidence of removal.
    const changedWork = new Set(step.filter(one => ['row', 'doc', 'round', 'make'].includes(one.of)).map(one => one.of + '/' + one.item))
    if (changedWork.size) for (const person of here.all('person')) {
      if (!person.dayPlan?.length) continue
      const dayPlan = person.dayPlan.filter(pick => !changedWork.has(pick.of + '/' + pick.item) || available(here, person.id, pick))
      if (dayPlan.length === person.dayPlan.length) continue
      const next = { ...person, dayPlan }
      laid.set('person/' + person.id, next)
      step.push({ id: newId(), of: 'person', item: person.id, by: who, at: now, ...slim(person, next), had: person, whole: next })
    }
    // Somebody else took one of several things away: the rest is done all the same. When nothing they ask for is there, that is the answer.
    if (envelope && (lost || !step.length)) throw conflict()
    if (lost && lost === asked.length) throw refuse(whyWords(box, 'gone'))
    const whole = step.map(({ id, of, item, by, at, had, whole }): Change => ({ id, of, item, by, at, was: had, now: whole })), twice = saidAgain(box, whole, displays.reserved)
    if (twice) throw twice
    if (joinConflict(box,whole)) throw new No(409,say('The products or open documents changed. Review the merge again.', 'Sản phẩm hoặc chứng từ đã thay đổi. Hãy kiểm tra lại trước khi gộp.'))
    if (!validOfferBatch(box,whole)) throw new No(409,say('The product changed. Review its facts again.', 'Sản phẩm đã thay đổi. Hãy kiểm tra lại thông số.'))
    const attempts: RefusedSale[] = []
    const against = refused(box, whole, sale => attempts.push(sale), displays.reserved)
    // A submitted version is kept for review. A refusal is rolled back.
    // Both leave one private note per order with every attempted price.
    for (const sale of attempts) for (const owner of owners()) {
      const order = (whole.find(one => one.of === 'order' && one.item === sale.order)?.now ?? box.one('order', sale.order)) as Kinds['order'] | null | undefined
      // Record who and which products only — never prices, net sums, or currency amounts.
      const lines = sale.lines.map((line, i) => (box.one('row', line.item) ? rowName(box, line.item) : order?.lines[i]?.words ?? '')).filter(Boolean)
      const title = against ? say('Sale refused', 'Từ chối bán') : say('Quote needs review', 'Báo giá cần duyệt')
      box.put('notice', { id: 'sale-audit-' + newId(), to: owner.id, by: owner.id, at: now, ...(box.one('order', sale.order) ? { on: { of: 'order', id: sale.order } } : {}), words: [title, box.one('person', sale.by)?.name ?? sale.by, order ? order.number : sale.order, ...lines].join(' · ') })
    }
    if (attempts.length) await box.settled()
    if (against) {
      const lang = box.one('house', 'house')?.lang ?? 'en'
      const conflict = (['expired', 'pendingTransfer', 'creditLimit'] as const).some(stop => against === stopSays(stop, lang))
      throw new No(conflict ? 409 : 403, against)
    }
    if (wrongBatch(box, whole)) throw new No(409, say('Prices changed. Check the batch again.', 'Giá đã thay đổi. Kiểm tra lại đợt giá.'))
    const priceStop = wrongPrice(here, whole, pressed)
    if (priceStop) throw new No(400, priceStop === 'large' ? say('Confirm the large change in Products.', 'Xác nhận thay đổi lớn trong Sản phẩm.') : say('Check the price and its floor in Products.', 'Kiểm tra giá và giá sàn trong Sản phẩm.'))
    const badPromo = wrongPromo(box, whole)
    if (badPromo) throw new No(403, badPromo)
    const agreed = answers.find((one) => !one.back)?.deed
    const wrongJoin = wrongCustomerJoin(box, who, whole, agreed)
    if (wrongJoin) throw new No(409, wrongJoin)
    if (agreed?.gates && now - agreed.at > WAITS_FOR) throw new No(410, say('That has waited too long. Ask again if it is still wanted.', 'Việc này đã chờ quá lâu. Hãy hỏi lại nếu vẫn cần.'))
    // Only a person on their own screen lets go what nobody else said yes to. An app with their sign-in cannot, and what it asked for a deputy does not let through themselves: an owner may, as anywhere.
    const pays = namesAlone(box) ? ownPays(whole, who) : []
    if (pays.length && (!pressed || (agreed && !isOwner(box.one('person', who))))) throw new No(403, say('Somebody else has to say yes to paying this.', 'Khoản chi này phải do người khác duyệt.'))
    const own = pressed ? doneAlone(box, who, agreed ? whole.filter((one) => one.of === 'bill') : whole) : []
    // Only what is taken back goes past the sentences that hold things: whatever else comes with it is asked like anything.
    const waits = step.some((one) => !returned.has(one.id)) ? await holds(who, step, agreed, receipt, pressed) : null
    if (waits) return waits
    // Whoever works here alone gives money back without a second person: it goes ahead, and stands in the book as let through.
    // So does what the shop lets some do alone: money back, a paid sale called off, a supplier paid, a cost that jumps.
    const why = (one: (typeof own)[number]) => { const thing = one.kind === 'cost' ? rowName(box, one.on.id) : '', sums = [one.was, one.cents].map((n) => sumSays(n ?? 0, one.currency)); return ({
      void: say('Called off a paid sale without a second person', 'Tự huỷ đơn đã trả tiền, không có người thứ hai duyệt'), back: say('Gave this back without a second person', 'Tự trả lại, không có người thứ hai duyệt'), pay: say('Agreed to pay this without a second person', 'Tự duyệt khoản chi, không có người thứ hai duyệt'),
      cost: say(`Cost of ${thing} went from ${sums[0]} to ${sums[1]} without a second person`, `Giá vốn của ${thing} đổi từ ${sums[0]} thành ${sums[1]}, không có người thứ hai duyệt`) })[one.kind] }
    const alone = [...own.map((one) => ({ id: one.on.of === 'payment' || one.on.of === 'bill' ? one.on.id : `${one.on.of}-${one.on.id}-${whole[0]!.id}`, alone: true as const, on: one.on, cents: one.cents, currency: one.currency, why: why(one) })),
      ...(own.some((one) => one.kind === 'back') ? [] : aloneBack(box, who, whole).map((one) => ({ id: one.id, on: { of: 'payment' as const, id: one.id }, cents: one.amount, currency: one.currency, why: say('Given back with nobody else here to say yes', 'Đã trả tiền khi không có ai khác để duyệt') })))]
    if (pressed) for (const { slip, cents } of countedAlone(box, who, whole)) alone.push({ id: `slip-${slip.id}-${whole[0]!.id}`, alone: true as const, on: { of: 'slip' as const, id: slip.id }, cents, currency: box.one('house', 'house')!.currency, why: slip.state === 'off' ? say('Called off a stock count without a second person', 'Tự huỷ phiếu kiểm kho, không có người thứ hai duyệt') : say('Put the stock right from a count without a second person', 'Tự sửa tồn theo kiểm kho, không có người thứ hai duyệt') })
    for (const { id, ...one } of alone) {
      const odd: Kinds['odd'] = { id: `alone-${id}`, ...one, day: dayIn(now, zoneOf(box)), by: who, at: now }
      step.push({ id: newId(), of: 'odd', item: odd.id, by: who, at: now, was: null, now: odd, had: null, whole: odd })
    }
    if (step.length) {
      planSettings(box, step)
      stampMakeCost(here, who, step)
      // The share of what is off has to be right before the goods get their cost.
      keepBuyRest(step)
    bumpSupply(step)
      stampBuyBatchCosts(here, who, step)
      await commit(who, step, from, amend, run => receipt(run, step.length), removal)
      await displays.settled(step)
      if (box.one('tierPlan', 'tiers') && step.some(s => ['tierPlan', 'payment', 'order', 'bill', 'row'].includes(s.of))) { reviewTiers(box); await box.settled() }
    }
    else if (amend.length) for (const ear of ears) if (ear.who === who) ear.tell(amend, at)
    return null
  }

  /** What somebody missed since a number: each thing as it stands now. Null is "all of it", when it was too much or their rights have changed. */
  async function missed(who: string, from: number): Promise<Change[] | null> {
    if (from > at || at - from > MOST_MISSED) return null
    const log = await keep.since(from, MOST_MISSED)
    // Something was erased meanwhile: what they still have of it goes with the rest.
    if (log.some((one) => (!one.was && !one.now) || turnsSight(box, who, one))) return null
    const newest = new Map(log.map((one) => [`${one.of}/${one.item}`, one])), before = over(box, new Map([...newest].flatMap(([key, one]) => (one.now ? [] : [[key, one.was] as const]))))
    return [...newest.values()].filter((one) => one.of !== 'past').flatMap(({ id, of, item, was, now, by, at }) => { const one = box.one(of, item) ?? null; return forWho(who, { n: 0, id, of, item, by, at, was: null, now, had: one ? null : was, whole: one }, before) })
  }
  /** A business kept on the disk is never built whole for one listener: their page opens again, in pages. What a connector adds is only in the whole. */
  const opensAgain = (who: string) => { const one = box.one('person', who); return !!keep.big && !!one && !sources(one).length }
  /** A page from before `reset` can still be sent all of it when that is little. */
  const isLittle = () => PAGED.reduce((n, kind) => n + (isBigKind(kind) ? keep.big!.count(kind) : 0), 0) <= MOST_MISSED
  /** What an opening needs of the large lists, worked out before its turn, so that nobody who saves waits for it. */
  const ready = async (who: string, as?: () => Person | undefined, /** Only this list is asked for. */ kind?: Kind) => {
    if (!keep.big || !bigOverview) return
    const lookNow = () => { const me = box.one('person', who), seen = as?.(); return me && !sources(seen ?? me).length ? { box, here: seen ? lookHere(seen) : box, me, as: seen } : undefined }
    if (kind) return isBigKind(kind) ? makeReady(keep.big, lookNow, () => at === keep.big!.logN(), kind) : undefined
    await bigReady({ big: keep.big, summaries: bigOverview, settled: () => at === keep.big!.logN(), lookNow })
  }
  let warming: Promise<void> | undefined, closing = false
  /** The figures of the first page, for those who were told that they are on their way. One work for each of them, however often it is asked. */
  const figuring = new Map<string, Promise<void>>()
  function figured(key: string, who: string, as: () => Person | undefined): Promise<void> {
    let work = figuring.get(key)
    if (!work) {
      const { big } = keep, lookNow = () => { const me = box.one('person', who), seen = as(); return me && !me.left && !sources(seen ?? me).length ? { box, here: seen ? lookHere(seen) : box, me, as: seen } : undefined }
      // The book is begun at the start, for everybody: only what is this person's own is left then.
      work = Promise.resolve(warming).catch(() => { /* it was said there */ }).then(() => bigReady({ big: big!, summaries: bigOverview!, whole: true, lookNow, settled: () => { if (closing) throw new Error('Business closed'); return at === big!.logN() } }))
        .finally(() => { figuring.delete(key) })
      figuring.set(key, work)
      work.catch((error) => { if (!closing) console.error(error) })
    }
    return work
  }
  function afterOpening() {
    const big = keep.big
    if (warming || !big || !bigOverview || isLittle()) return
    // Let the listener serve the first requests before parsing the saved
    // money book. Print code and fonts are loaded only by a print request.
    warming = new Promise<void>(done => setTimeout(done, 500)).then(async () => {
      if (closing) return
      // The links and the order by date are all the book needs. They are made since the file was opened; the search may still be a long way off, the first time.
      while (!closing && !(big.linksReady() && big.datesReady())) await new Promise((done) => setTimeout(done, 50))
      if (closing) return
      await bigOverview.build(box, () => {
        if (closing) throw new Error('Business closed')
        return at === big.logN()
      })
    })
    void warming.catch(error => { if (!closing) console.error(error) })
  }
  function follow(scoped: boolean, paged: boolean, who: string, pass: string | undefined, hushed: () => boolean, tab: string | undefined, from: number, still: () => Promise<boolean>): Promise<Response> {
    const words = new TextEncoder(); let to: ReadableStreamDefaultController<Uint8Array>, ear: Ear
    const send = (text: string) => { try { if ((to.desiredSize ?? 0) < -MOST_WAITING) ear.shut(); else to.enqueue(words.encode(text)) } catch { ears.delete(ear) } }
    const body = new ReadableStream<Uint8Array>({ start(one) { to = one }, cancel() { ears.delete(ear); air.look() } }, new ByteLengthQueuingStrategy({ highWaterMark: 1 << 20 }))
    ear = { scoped, who, pass, hushed, tab, still, here: (spots) => send(`event: here\ndata: ${JSON.stringify(spots)}\n\n`), word: (word) => send(`event: word\ndata: ${JSON.stringify(word)}\n\n`), typing: (event) => send(`event: typing\ndata: ${JSON.stringify(event)}\n\n`), send: (info) => send(`event: send\ndata: ${JSON.stringify(info)}\n\n`), tell: (changes, n) => {
      if (scoped && changes.length) send(`event: invalidate\ndata: ${JSON.stringify({ at: n, kinds: [...new Set(changes.map(one => one.of))] })}\n\n`)
      send(n ? `id: ${n}\ndata: ${JSON.stringify(changes)}\n\n` : 'event: beat\ndata: 1\n\n') }, all: (held, n, posted) => {
        if (scoped) send(`event: invalidate\ndata: {"reset":true}\n\n`)
        else if (posted) send(`event: posted\nid: ${n}\ndata: ${JSON.stringify({ held: held(), posted })}\n\n`)
        else if (!opensAgain(who) || (!paged && isLittle())) send(`event: all\nid: ${n}\ndata: ${JSON.stringify(held())}\n\n`)
        else if (paged) send('event: reset\ndata: 1\n\n')
        else ear.shut()
      }, shut: () => { ears.delete(ear); air.look(); try { to.close() } catch { /* it was closed at the other end first */ } } }
    return inTurn(async () => {
      send('retry: 2000\n\n')
      const active = sources(box.one('person', who)!)
      for (const source of active) await source.refresh()
      const some = active.length ? null : await missed(who, from)
      if (!some && !scoped && !paged && opensAgain(who) && !isLittle()) throw new No(409, say('Load this page again.', 'Hãy tải lại trang này.'))
      if (!some) ear.all(() => view(who, false, hushed()), at); else ear.tell(hushed() ? veilSteps(box, some) : some, at)
      ears.add(ear); air.look()
      return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' } })
    })
  }
  /** The workspace as an agent sees it, kept up to date like a page. */
  const history = async (who: string, row: string) => seenPast(box, who, row, await keep.about('row', row, 400))
  /** All of it as it was, for as long as a day. The whole of what changed since is walked back, so there is an end to how far that goes. */
  const tooFar = () => new No(413, say('Too much has happened since then to go back that far.', 'Từ đó đến nay có quá nhiều thay đổi nên không quay lại được.'))
  const stretch = (who: string, from: number, until: number, window = false, kind: string | null = null) => inTurn(async () => {
    const large = keep.big && !isLittle()
    if (large && !window && kind === null) throw new No(413, say('There are too many orders and rows here to show all of the past on one page. Open one of them: its history there tells what changed, when and by whom.', 'Ở đây có quá nhiều đơn và dòng nên không thể xem lại toàn bộ quá khứ trên một trang. Hãy mở từng mục: lịch sử ở đó cho biết điều gì đã đổi, khi nào và do ai.'))
    if (!Number.isFinite(from) || !Number.isFinite(until) || until <= from || until - from > MOST_STRETCH) throw new No(400, say('Ask for a day at most.', 'Chỉ xem được tối đa một ngày.'))
    const list = PAGED.find(of => of === kind)
    if (kind !== null && !list) throw new No(400, say('Unknown list.', 'Danh sách không hợp lệ.'))
    if (list || large) {
      const { log, first } = await keep.after(from, MOST_BACK + 1, { until, ...(list ? { kind: list } : {}) })
      if (log.length > MOST_BACK) throw tooFar()
      return seenDay(box, who, from, until, first, log, list)
    }
    const { log, first } = await keep.after(from, MOST_BACK + 1)
    if (log.length > MOST_BACK) throw tooFar()
    return seenThen(box, stretchOf(Object.fromEntries(KINDS.filter((of) => of !== 'past').map((of) => [of, box.all(of)])), log.filter((one) => one.of !== 'past'), from, until, first), who)
  })
  /** What was done by hand this week, as far as this owner sees the things it was done to. Read at most every ten minutes. */
  const counted = new Map<string, { at: number; work: HandWork }>()
  const byHand = async (who: string): Promise<HandWork> => {
    const now = Date.now(), had = counted.get(who)
    if (had && now - had.at < 600_000) return had.work
    const steps: Change[] = []
    for (let from = now - WEEK; ;) {
      const { log } = await keep.after(from, MOST_BACK)
      // What is gone is not counted: nobody can say any more who might see it.
      for (const one of log) { const here = box.one(one.of, one.item); if (here && sees(box, who, one.of, here)) steps.push(one) }
      if (log.length < MOST_BACK) break
      from = Math.max(from + 1, log.at(-1)!.at)
    }
    const work = handWork(box, steps)
    counted.set(who, { at: now, work })
    return work
  }
  /** Asked for a second step, and without one. A server that cannot keep one asks nobody. */
  const stepless = async (person: string | undefined, session?: string) => !!person && !(session && doors.appName(session)) && seal.ready && needsStep(box.one('house', 'house'), box.one('person', person)) && !(await ways.hasStep(person))
  const seat = (agent: string, /** A page that has to wait for the second look (sure.ts) gets a seat of its own. */ hushed = false, /** So does each app of theirs, and nothing on it is what people are paid. */ app?: string, /** And each chat of theirs on a phone: what it writes is taken only while it is connected. */ link?: string) => {
    const place = app ? `${agent} app ${app}` : link ? `${agent} chat ${link}` : hushed ? `${agent} hushed` : agent
    const existing = seats.get(place)
    if (existing) return existing
    const install = (prepared?: Held): Seat => {
      // A connector takes the whole of what somebody sees and gives another whole, so whoever has one is still given all of it.
      const door = opensAgain(agent) ? theirDoor({ box, big: keep.big!, who: agent, shut: hushed, settled: () => at === keep.big!.logN(), open: () => openNow(keep.big!, bigOverview!, () => { const me = box.one('person', agent); return me && !me.left ? { box, me } : undefined }, () => at === keep.big!.logN()) }) : undefined
      const held = () => (door ? seenSmall(agent, hushed) : view(agent, true, hushed))
      const ear: Ear = { who: agent, whole: true, ...(app ? { app } : {}), ...(link ? { link } : {}), ...(hushed ? { hushed: () => true } : {}), tell: (changes) => { if (changes.length) own.hear(changes) }, all: (all) => { if (!door) own.again(all()); else if (opensAgain(agent)) own.again(held()); else ear.shut() }, shut: () => { ears.delete(ear); seats.delete(place) } }
      const own: Box = new Box({ rules: true, kept: (id) => { const job = box.one('job', id); return job && asSeen(box, agent, 'job', job) }, talking: () => air.talking(agent), steps: (row) => history(agent, row), stretch: async (from, until) => { if (keep.big && !isLittle()) return stoodAt({ box, big: keep.big, who: agent, seat: place, shut: hushed, settled: () => at === keep.big!.logN(), most: MOST_BACK, tooMany: tooFar, since: from }, own, until); const was = await stretch(agent, from, until); return hushed ? { ...was, held: veilHeld(was.held), steps: veilSteps(box, was.steps) } : was }, read: async () => held(), write: async (changes) => { const waits = await write(agent, changes, ear, app, link); if (waits) throw waits }, ...(reach ? { reach: async (address: string) => { const { bytes, type, at } = await bring(agent, address); return { blob: new Blob([bytes]), type, at } } } : {}) }, prepared ?? held())
      if (door) { own.attachBacking(door); own.heed(itStands, true); lets(own, bitesFor(box, place, () => at === keep.big!.logN())); if (!hushed) letsFind(own, findsIn(keep.big!, () => at === keep.big!.logN())) }
      if (names) lend(own, names, true)
      if (!app && !link && box.one('person', agent)?.agent) own.source.accountReport = (job, account) => accountDesk.report(agent, job, account)
      ears.add(ear)
      return { box: own, ear, ...(door ? { door } : {}) }
    }
    const open = async (): Promise<Seat> => {
      const { big } = keep
      for (;;) {
        const ready = big && opensAgain(agent) ? await openSeatBites(box, big, agent, hushed, () => at === big.logN()) : undefined
        // A save may have finished while we were waiting for our turn. Subscribe at exactly the
        // position we projected, or catch up outside the queue and try again.
        const opened = await inTurn(async () => {
          const person = box.one('person', agent)
          if (closing || !person || person.left || seats.get(place) !== one) throw gone()
          if (!big || !opensAgain(agent)) return install()
          if (ready && ready.at === at && at === big.logN()) return install(ready.held)
        })
        if (opened) return opened
      }
    }
    const one = open().catch(error => {
      if (seats.get(place) === one) seats.delete(place)
      throw error
    })
    seats.set(place, one)
    return one
  }
  /** For work that cannot wait in the middle: the lists it goes through are read first, in bites. */
  const seatWith = async (kinds: readonly Kind[], ...whose: Parameters<typeof seat>) => { const one = await seat(...whose); await one.door?.prepare(kinds); return one.box }
  /** What is asked of somebody on their phone goes through these. */
  const ASKED: readonly Kind[] = ['order', 'payment', 'bill']

  phones = openPhones({ allows: doors.allows, keep, box, seat: async (id) => { const theirs = await seatWith(ASKED, id); theirs.me = id; return theirs }, inFront: (id) => air.inFront(id), seen: seenBy, from: address?.startsWith('https:') ? address : 'https://localhost', fetch: way })
  for (const session of endedBeforePhones.splice(0)) await phones.gone({ session })
  chats = await openChats({ allows: doors.allows, keep, box, shut: (link) => { for (const one of [...ears]) if (one.link === link) one.shut() }, tell: (id, words) => inTurn(async () => { box.put('notice', { id: newId(), to: id, by: id, at: Date.now(), words }); await box.settled() }), seat: async (id, link) => { const theirs = await seatWith(ASKED, id, false, undefined, link); theirs.me = id; return theirs }, inFront: (id) => air.inFront(id), send, keys: async (one) => (one === 'whatsapp' ? post.keys() : one === 'zalo' ? zalo.get() : vault.get(one)), address, way, off: !!demo, lined: () => { void jobs.now('send').catch((error) => console.error(error)) } })

  if (provider) await chats.turned()
  await recoverCases()
  const clock = setInterval(() => { look(); sure!.look(); for (const ear of ears) { if (!ear.still) continue; ear.tell([], 0); void ear.still().then((yes) => { if (!yes) ear.shut() }, () => {}) } }, OFTEN)
  ;(clock as { unref?: () => void }).unref?.()

  const hostOf = (words: string) => { try { return new URL(words).host } catch { return '' } }
  const originOf = (words: string) => { try { const parsedUrl = new URL(words); return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:' ? parsedUrl.origin : '' } catch { return '' } }
  /** A page of another site can send a request with your cookie on it, but not with our full origin (scheme + host) or same-origin fetch metadata. */
  const ours = (request: Request, needed = true) => {
    const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase()
    if (fetchSite === 'cross-site') return false
    const origin = request.headers.get('origin')
    if (!origin) return !needed
    const given = originOf(origin)
    if (!given) return false
    const parsedUrl = new URL(request.url), host = request.headers.get('host') ?? parsedUrl.host, addr = address ? originOf(address) : ''
    const current = originOf(`${parsedUrl.protocol}//${host}`)
    return (current !== '' && given === current) || (addr !== '' && given === addr)
  }
  /** A new workspace calls its owner "You", which is wrong as soon as somebody else reads it. */
  const nameless = (person: string) => box.one('person', person)?.name === 'You'
  const link = async (person = ownerOf(box)?.id ?? '', by: string | null = null) => { const { token, until } = await doors.link(person, by); return { link: `#/door/${token}`, until } }
  /** What happened to an invitation, on the thread of whoever it was for: once, and only the one that stands. */
  const saw = (person: string, what: 'opened' | 'used' | 'off') => inTurn(async () => { const link = box.one('stay', person)?.link; if (!link || link[what] || link.used || link.off) return; box.quietly(() => { box.patch('stay', person, { link: { ...link, [what]: Date.now() } }) }); lookNew(box); await box.settled() })
  const opensHouse = (key: string) => { const open = box.one('house', 'house')?.joins?.open; return !!open && KEY.test(key) && open.key === key }
  const face = (one: Person | undefined) => one && { name: one.name, role: one.role, ...(one.photo ? { photo: one.photo } : {}) }
  const gone = () => new No(404, say('There is nothing here.', 'Không có gì ở đây.')), notOwner = () => new No(403, whyWords(box, 'owner'))
  /** `judged`: what is in it is judged by itself, by what they may do then. */
  const parsed = async (request: Request, judged = false): Promise<Record<string, unknown>> => {
    const body = await bodyOf(request, MOST_BYTES); stands.get(request)?.(!judged)
    if (!body) throw new No(413, say('That is more than 2 MB at once. Put big pictures in Files.', 'Nhiều hơn 2 MB một lần. Hãy đưa ảnh lớn vào mục Tệp.'))
    try { const value: unknown = JSON.parse(new TextDecoder().decode(body)); if (isThing(value)) return value } catch { /* said below, the same for every body that cannot be read */ }
    throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
  }

  async function userReadCall(who: string, isHushed: boolean, request: Request): Promise<Response> {
    if (!hands) return json({ why: 'There is nothing here.' }, 404)
    const { request: plain, lost, told } = await models.agent(who, request, true)
    if (lost) return lost
    const { box: theirs } = await seat(who, isHushed, 'ask'); theirs.app = READ_ASK_APP
    const answer = await askHands(plain, (plain) => hands(plain, who, theirs))
    return answer.status === 403 ? json({ jsonrpc: '2.0', error: { code: -32600, message: 'Read-only access.' } }, 403) : told(answer)
  }

  /** A request can be read once, and what waited for the disk begins again: each time it has one of its own. */
  const askHands = (one: Request, work: (plain: Request) => Response | Promise<Response>) => patiently(() => work(one.clone()), true).catch(async error => {
    // Preparing the tool's view can exceed the budget before its own error handler runs.
    if (!(error instanceof TooMuch)) throw error
    const { id } = await one.json() as { id?: string | number }
    return json({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: error.message }] } })
  })
  async function agentCall(agent: string, request: Request): Promise<Response> {
    if (!hands) return json({ why: 'There is nothing here.' }, 404)
    const { request: plain, asked, lost, told } = await models.agent(agent, request)
    if (lost) return lost
    const { box: theirs } = await seat(agent), before = theirs.changes.at(-1), answer = await askHands(plain, (plain) => theirHands!(plain, agent, theirs) as Promise<Response>)
    const place = whereIs(theirs, asked, theirs.changes.slice(before ? theirs.changes.lastIndexOf(before) + 1 : 0))
    if (place) air.say(agent, null, place)
    // What the agent was told is done is on the disk.
    await theirs.settled()
    await box.settled()
    return told(answer)
  }

  async function agents(request: Request, from: string): Promise<Response> {
    if (!hands) return json({ why: 'There is nothing here.' }, 404)
    if (request.method !== 'POST') return json({ why: 'Only POST.' }, 405, { allow: 'POST' })
    if (!ours(request, false)) return json({ why: 'Not from another site.' }, 403)
    const authHeader = request.headers.get('authorization')?.trim() ?? '', rawBearer = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (/^dak_/i.test(rawBearer) || /^dak_/i.test(request.headers.get('x-api-key')?.trim() ?? '')) {
      return json({ error: 'old_key', why: say('This old key (dak_) no longer works. Open Settings → Connected apps to make a new key.', 'Khoá cũ (dak_) không còn dùng được. Mở Cài đặt → Ứng dụng đã kết nối để tạo khoá mới.') }, 401, { 'www-authenticate': apps.challenge(request, 'error="invalid_token", ') })
    }
    const theirOwn = await apps.of(request)
    if (theirOwn && !doors.allows(theirOwn.person)) return ownerKeys()
    if (theirOwn?.app.write_specs) return json({why:'Use POST /goods/specs.'},403)
    if (theirOwn) return appWorks(request, theirOwn)
    const agent = await doors.agent(request)
    if (!agent) {
      const n = doors.tries.wrong(`mcp ${from}`)
      await new Promise((done) => { setTimeout(done, Math.min(4_000, n > 5 ? 100 * 2 ** (n - 5) : 0)) })
      return json({ why: 'That key does not open this.' }, 401, { 'www-authenticate': apps.challenge(request, request.headers.has('authorization') ? 'error="invalid_token", ' : '') })
    }
    return agentCall(agent, request)
  }

  /** An app in somebody's name: it reads what they see, but for what people are paid, and every word goes by the same door as an agent's. */
  async function appWorks(request: Request, { app, person, grant }: Working): Promise<Response> {
    if (working(person)) return json({ why: 'That was a lot at once. Go on in a minute.' }, 429, { 'retry-after': '60' })
    const { request: plain, lost, told } = await models.agent(person, request, true)
    if (apps.isOver(grant) || !apps.may(person)) return json({ why: 'That key does not open this.' }, 401, { 'www-authenticate': apps.challenge(request, 'error="invalid_token", ') })
    if (await stepless(person)) return json({ why: 'Turn on your second step in Settings → Signing in first.' }, 403)
    if (lost) return lost
    const { box: theirs } = await seat(person, true, grant); theirs.app = app
    await names?.ready()
    const answer = await askHands(plain, (plain) => hands!(plain, person, theirs))
    await theirs.settled()
    return answer.status === 403 ? json({ why: 'This was let in to read only.' }, 403, { 'www-authenticate': apps.challenge(request, 'error="insufficient_scope", ') }) : told(answer)
  }

  /** Your own phones, and what is pressed on them. */
  async function phone(request: Request, path: string, me: string, session: string | undefined, url: URL): Promise<Response> {
    const { method } = request, own = phones!, one = /^\/([\w-]{36})$/.exec(path)?.[1], given = method === 'POST' && path !== '/try' ? await parsed(request) : {}
    if (method === 'GET' && path === '/key') return json({ key: await own.key() })
    if (method === 'GET' && !path) return json(await own.list(me, url.searchParams.get('line') ?? undefined))
    if (method === 'POST' && !path) { const made = await own.join(me, given.line, whereFrom(request.headers.get('user-agent') ?? ''), session); if (!made) throw new No(400, say('This browser cannot be told anything.', 'Trình duyệt này không nhận được thông báo.')); return json(made) }
    if (method === 'POST' && path === '/try') return json({ many: await own.try(me) })
    if (method === 'GET' && path === '/quiet') return json({ quiet: await own.quiet(me), digest: await own.digest(me) })
    if (method === 'POST' && path === '/quiet') {
      const quiet = await own.setQuiet(me, {
        ...(typeof given.from === 'string' ? { from: given.from } : {}),
        ...(typeof given.until === 'string' ? { until: given.until } : {}),
        ...(typeof given.zone === 'string' ? { zone: given.zone } : {}),
        ...(typeof given.digest === 'boolean' ? { digest: given.digest } : {}),
      })
      return json({ quiet, digest: await own.digest(me) })
    }
    if (method === 'POST' && path === '/digest') {
      const sent = await own.flushDigests(Date.now(), me, given.force === true)
      return json({ sent, digest: await own.digest(me) })
    }
    if (method === 'POST' && path === '/answer') {
      const done = typeof given.id === 'string' ? await own.answer(me, given.id, given.yes === true, typeof given.mark === 'string' ? given.mark : undefined) : null
      if (!done) throw new No(410, say('That is settled already.', 'Việc này đã xong rồi.'))
      return json(done)
    }
    if (method === 'POST' && one) { const wants = Object.fromEntries((['asks', 'words', 'night'] as const).flatMap((name) => (typeof given[name] === 'boolean' ? [[name, given[name]]] : []))), now = await own.want(me, one, wants); if (!now) throw gone(); return json(now) }
    if (method === 'DELETE' && one) { await own.leave(me, one); return json({}) }
    throw gone()
  }
  async function api(request: Request, path: string, from: string): Promise<Response> {
    const { method } = request, is = (how: string, where: string) => method === how && path === where, url = new URL(request.url)
    const [, block, rest = '/'] = /^\/own\/([\w-]+)(\/.*)?$/.exec(path) ?? [], whole = block ? ownDoors?.[block]?.whole : undefined, free = !!whole && under(whole.open, rest)
    const goOn = async (one: Whole, path: string, who: Who | null) => {
      const there = new Request(url.origin + path + url.search, request)
      const cookie = one === provider && session ? doors.appCookie(session.id) : undefined
      const signal = cookie && session ? doors.appSignal(session.id) : undefined
      const wire = await one.wire(there, who, cookie)
      if (wire instanceof Response) return wire
      if (isLine(request)) return wired(signal ? { ...wire, signal } : wire)
      if (apart && !cookie) return wired(wire)
      return carry(wire, signal ? new Request(request, { signal: AbortSignal.any([request.signal, signal]) }) : request)
    }
    // What anybody may open there is asked for by strangers too, and by machines that say nothing of where they are.
    if (!whole && behind && under(ownDoors![behind]!.whole!.open, `/api${path}`)) return api(request, `/own/${behind}/api${path}`, from)
    const reads = method === 'GET' || (whole && method === 'HEAD')
    // The app that shows our pages inside its own sends its people in from there, so that one address hears from it and from nobody else.
    const arrives = !!holder && is('POST', '/door/held')
    if (arrives ? !holder.by.includes(request.headers.get('origin') ?? '') : (reads ? block && isLine(request) : !free) && !ours(request)) throw new No(403, say('That came from another site.', 'Yêu cầu này đến từ trang khác.'))
    const calendar = async (whose: Parameters<typeof calendarResponse>[2]) => {
      const who = whose.who ?? (whose.key && KEY.test(whose.key) ? box.all('feed').find(one => one.subscription === whose.key)?.id : undefined)
      const person = box.one('person', who)
      const since = person && moved.of(person.id)
      const own = person && !person.left && box.one('agenda', 'agenda')?.phone ? await eyesOf(person.id, true) : undefined
      // Recheck the subscription and membership on every retry. A view made under old rights cannot be reused.
      return patiently(() => calendarResponse(box, id => {
        if (!own || id !== who || moved.of(id) !== since) throw gone()
        return own
      }, whose))
    }
    if (method === 'GET' && path.startsWith('/cal/ics/')) {
      if (asking(from)) return new Response(null, { status:429, headers:{'retry-after':'60'} })
      const key = path.slice('/cal/ics/'.length)
      const person = provider && box.all('feed').find(one => one.subscription === key)?.id
      if (person && !doors.allows(person)) return new Response(null, { status: 403 })
      return calendar({ key })
    }
    const session = host ? null : await doors.session(request), known = host ? await host(request) : session?.person, found = known ? box.one('person', known) : undefined, me = found?.left ? undefined : found
    const fresh = session?.cookie ? { 'set-cookie': session.cookie } : undefined
    if (is('GET', '/hello')) { const { name, mark, line, look, mode, lang, ground, logo, letters, frame, icons, door } = box.one('house', 'house')!; const canAsk = Boolean(ask || (await atwork?.canAsk())), bare = await stepless(session?.person, session?.id), who = bare ? null : me?.id ?? null, packInfo = who ? pack.summary() : undefined, extensionPages = who && me ? extensions.pagesFor(me) : []; return json({ workspace: 1, who, ...(bare ? { step: true } : {}), ask: canAsk, doors: !host, ...(!host && (provider || await ways.any()) ? { words: true } : {}), ...(demo ? { seats: true } : {}), ...(packInfo ? { pack: packInfo } : {}), ...(extensionPages.length ? { extensions: extensionPages } : {}), ...(holder ? { held: holder } : {}), ...(clientBrand ? { clientBrand } : {}), house: { name, mark, line, look, mode, lang, ground, logo, letters, frame, icons, ...(door ? { door } : {}) } }, 200, fresh) }
    if (arrives && !provider?.login?.held) return json({ why: 'There is nothing here.' }, 404)
    if (provider?.login && (arrives || is('POST', '/door/word'))) {
      const form = arrives ? new URLSearchParams(new TextDecoder().decode(await bodyOf(request, 8_192) ?? undefined)) : null
      const { name, word, code } = form ? {} as Record<string, unknown> : await parsed(request)
      // Whoever does not get in this way stands at our own door, on the page they asked for.
      const onward = (cookies: string[] = []) => { const headers = new Headers({ location: pageAsked(form?.get('next') ?? '/') ?? '/?embed=app', 'cache-control': 'no-store' }); for (const one of cookies) headers.append('set-cookie', one); return new Response(null, { status: 303, headers }) }
      // This client treats 401 as an expired session and automatically retries it.
      const deny = (status: number) => json({ why: status === 503 ? unavailable()
        : status === 403 ? say('Your workspace access is closed. Ask the owner.', 'Bạn không còn quyền vào không gian làm việc này. Hãy hỏi chủ.')
        : status === 401 && code ? say('That code is wrong or has expired.', 'Mã chưa đúng hoặc đã hết hạn.')
        : status === 429
        ? say('Too many tries. Try again later.', 'Thử quá nhiều lần. Vui lòng thử lại sau.')
        : say('That name and password do not fit.', 'Tên và mật khẩu không khớp.') }, status === 401 ? 403 : status)
      const comes = form ? await provider.login.held!(form.get('token') ?? '') : null
      if (typeof comes === 'number') return onward()
      if (!comes && (typeof name !== 'string' || typeof word !== 'string')) return deny(401)
      const challenge = /(?:^|;\s*)bosChallenge=([a-f0-9-]+)/.exec(request.headers.get('cookie') ?? '')?.[1]
      const attempt = comes ? null : await ways.appTry(name as string, from)
      if (attempt?.wait) return deny(429)
      const config = provider.login.config
      const ticket = comes ?? await provider.login(name as string, word as string, typeof code === 'string' ? code : '', challenge, from, request)
      if (typeof ticket === 'object' && 'challenge' in ticket) {
        attempt?.back()
        const secure = request.url.startsWith('https:') ? '; Secure' : ''
        return json({ code: true }, 200, { 'set-cookie': `bosChallenge=${ticket.challenge}; HttpOnly; Path=/api/door/word; SameSite=Strict; Max-Age=300${secure}` })
      }
      if (typeof ticket === 'number') {
        if (ticket === 503) attempt?.back()
        return deny(ticket)
      }
      attempt?.right()
      const says = ticket.is, jobs = says ? says.jobs.flatMap((job) => box.all('role').find((one) => one.name.toLowerCase() === job.toLowerCase()) ?? []) : []
      const result = await inTurn(async () => {
        if (says && !says.owner && !jobs.length) return deny(403)
        const prefix = 'app-person/' + encodeURIComponent(providers[0]![0]) + '/'
        const key = prefix + encodeURIComponent(ticket.username), pending = 'pending/' + key
        const linked = await keep.secrets.get(key)
        const owner = config.owner === ticket.username
        const target = owner ? box.one('house', 'house')?.me : undefined
        if (owner && (!target || box.one('person', target)?.access !== 'owner')) return deny(403)
        const id = target || linked || await keep.secrets.get(pending) || newId()
        if (id !== linked) {
          if (linked) await doors.others(linked)
          for (const [other, person] of await keep.secrets.list(prefix)) {
            if (person !== id) continue
            if (!owner) return deny(403)
            await doors.others(id)
            await keep.secrets.take(other)
          }
          if (!target) {
            // A retry after either write resumes the reserved ID, even after a process restart.
            await keep.secrets.put(pending, id)
            if (!box.one('person', id)) box.put('person', { id, name: ticket.username, email: '', team: '', role: '', access: 'member' })
            await box.settled()
          }
          if (!box.one('person', id)) return deny(403)
          await keep.secrets.put(key, id)
          await keep.secrets.take(pending)
        }
        if (says) {
          const was = box.one('person', id)!, now = { ...was, name: says.name || was.name, email: says.email, role: jobs[0]?.name ?? says.jobs[0] ?? was.role, access: says.owner || owner ? 'owner' as const : 'member' as const, roles: [...new Set(jobs.map((one) => one.id))] }
          if (!was.left && JSON.stringify(now) !== JSON.stringify(was)) { box.put('person', now); await box.settled() }
        }
        const person = box.one('person', id)
        if (!person || person.left || person.agent || person.access === 'guest') return deny(403)
        if (session) await doors.leave(request)
        const { cookie } = await doors.enterApp(id, request, ticket)
        const response = json({ who: id }, 200, { 'set-cookie': cookie })
        for (const line of ticket.cookies) {
          if (line.startsWith('bosAppDevice=')) response.headers.append('set-cookie', line)
          else {
            const local = cookieFrom(line, jarOf(person), request.url.startsWith('https:'))
            if (local) response.headers.append('set-cookie', local)
          }
        }
        return response
      })
      if (!result.ok) ticket.leave()
      return form ? onward(result.ok ? result.headers.getSetCookie() : []) : result
    }
    if (!host && is('POST', '/door/word')) return waysIn.enter(request, await parsed(request), from)
    if (!host && is('POST', '/door/ask')) {
      const wait = doors.tries.wait(from), given = await parsed(request), said = readAsk(given)
      if (wait) return json({ why: say('Too many tries. Wait a few minutes.', 'Thử quá nhiều lần. Hãy đợi vài phút.') }, 429, { 'retry-after': String(Math.ceil(wait / 1000)) })
      if (typeof given.key !== 'string' || !opensHouse(given.key)) { doors.tries.wrong(from); throw new No(410, say('This address does not open anything any more. Ask for a new one.', 'Địa chỉ này không còn dùng được. Hãy xin địa chỉ mới.')) }
      if (!said) throw new No(400, say('Write your name and your email.', 'Hãy ghi tên và email của bạn.'))
      // One address does not fill the house with names. Asking is no wrong try: whoever has a link behind the same address still gets in.
      if (wantsIn(houseAt(from))) return json({ why: say('Many people are asking from where you are. Try again in an hour.', 'Có nhiều người ở cùng nơi với bạn đang xin vào. Hãy thử lại sau một giờ.') }, 429, { 'retry-after': '3600' })
      const id = await inTurn(async () => { const one = askIn(box, said, say); await box.settled(); return one })
      if (!id) throw new No(429, say('Many people are asking just now. Try again tomorrow.', 'Đang có nhiều người xin vào. Hãy thử lại vào ngày mai.'))
      const { token, until } = await doors.link(id, id)
      await inTurn(async () => { invited(box, id, { by: id, at: Date.now(), until }); await box.settled() })
      return json({ link: token })
    }
    if (!host && (is('POST', '/door') || is('POST', '/door/look'))) {
      const wait = doors.tries.wait(from), { link, name, once, code } = await parsed(request), token = typeof link === 'string' ? link : ''
      if (wait) return json({ why: say('Too many tries. Wait a few minutes.', 'Thử quá nhiều lần. Hãy đợi vài phút.') }, 429, { 'retry-after': String(Math.ceil(wait / 1000)) })
      // An old link of ours is no guess, and neither is whoever is signed in: ten of them in one shop must not shut the door for the eleventh.
      const expired = async () => { if (!me && !(await doors.made(token))) doors.tries.wrong(from); return new No(410, say('This link has been used, or it is too old. Ask for a new one.', 'Liên kết này đã được dùng hoặc đã quá hạn. Hãy xin liên kết mới.')) }
      if (path === '/door/look' && opensHouse(token)) return json({ id: '', name: '', role: '', asks: true })
      if (path === '/door/look') { const one = await doors.look(token); if (!one) { if (await doors.waits(token)) return json({ id: '', name: '', role: '', waits: true }); throw await expired() } if (one.by !== one.person || box.one('stay', one.person)?.link?.by === one.person) await saw(one.person, 'opened'); return json({ id: one.person, ...face(box.one('person', one.person)), ...(nameless(one.person) ? { nameless: true } : {}), ...(one.by && one.by !== one.person ? { by: face(box.one('person', one.by)) } : {}) }) }
      const called = typeof name === 'string' ? name.trim().slice(0, 80) : ''
      const whose = await doors.look(token), asks = !!whose && await ways.asks(whose)
      if (asks && (typeof code !== 'string' || !code)) return json({ code: true })
      if (asks) await ways.code(whose.person, (code as string).slice(0, 40), from)
      const open = await doors.open(token, request, typeof once === 'string' && ONCE.test(once) ? once : '', called)
      if (!open) throw await expired()
      if (open === 'other') throw new No(409, say('You are in already. Open the page again.', 'Bạn đã vào rồi. Hãy mở lại trang.'))
      if (session && doors.appName(session.id)) await doors.leave(request)
      doors.tries.right(from)
      const was = box.one('person', open.person)
      if (was && called && nameless(was.id)) await write(was.id, [{ id: newId(), of: 'person', item: was.id, was, now: { ...was, name: called }, by: was.id, at: Date.now() }])
      if (whose && !asks && whose.by !== whose.person) await ways.back(whose.person, whose.by)
      if (whose && (whose.by !== whose.person || box.one('stay', whose.person)?.link?.by === whose.person)) await saw(whose.person, 'used')
      const said = json({ who: open.person }, 200, { 'set-cookie': open.cookie }); said.headers.append('set-cookie', await doors.device.keep(request, open.person, open.cookie)); return said
    }
    if (!host && is('POST', '/door/leave')) return json({}, 200, { 'set-cookie': await doors.leave(request) })
    if (whole && free) return answers(box.one('house', 'house')!, block!, ownDoors![block!]!, rest) ? goOn(whole, rest, me && me.access !== 'guest' && ours(request, !reads) ? whoIs(me, box) : null) : noPage('shut', 404)
    if (!me) return whole && asksPage(request) ? noPage('door', 401) : json({ why: say('Sign in first.', 'Hãy đăng nhập trước.') }, 401)
    // This house asks them for a second step and they have none: until then nothing opens but the page that sets it up.
    if (session && !(path === '/way' || path.startsWith('/way/')) && (await stepless(me.id, session.id))) return json({ why: say('Turn on your second step first.', 'Hãy bật bước hai trước.'), step: true }, 403, fresh)
    if (working(me.id)) return json({ why: say('That was a lot at once. Go on in a minute.', 'Quá nhiều yêu cầu một lúc. Hãy tiếp tục sau một phút.') }, 429, { 'retry-after': '60' })
    const isOwner = me.access === 'owner' && !me.agent, since = moved.of(me.id)
    stands.set(request, (rights) => {
      if (session && doors.isOver(session.id)) throw new No(401, say('Sign in first.', 'Hãy đăng nhập trước.'))
      if (rights && moved.of(me.id) !== since) throw new No(409, say('What you may do here has just changed. Look again.', 'Quyền của bạn ở đây vừa thay đổi. Hãy xem lại.'))
    })
    const hushed = () => !!session && sure!.shut(session.id, me.id), unsure = () => { const none = !provider && !ways.guarded(me.id); return json({ why: none ? say('Choose a password of your own first. It is asked before one of the house is shown.', 'Hãy đặt mật khẩu của riêng bạn trước. Hệ thống hỏi lại mật khẩu này trước khi cho xem mật khẩu chung.') : say('Show once more that it is you.', 'Hãy xác nhận lại đó là bạn.'), ...(none ? { none } : {}) }, 428) }
    const looking = () => looks.as(session?.id ?? me.id)
    const lookKey = (as?: Person) => (!as ? '' : as.id === AS_A_ROLE ? `role:${as.roles?.[0] ?? ''}` : as.id)
    const lookOnly = (as: Person) => new No(403, say(`You only look here, as ${as.name}. Go back to yourself to change something.`, `Bạn chỉ đang xem như ${as.name}. Hãy trở về là bạn để sửa.`))
    // Whoever looks as somebody else only looks: every door that writes is shut, also one that is added later. Open stay ending the look, saying one is here and one's own second step.
    if (method !== 'GET' && method !== 'HEAD' && !['/looks', '/here', '/sure'].includes(path)) { const as = looking(); if (as) throw lookOnly(as) }
    await bigLists?.near(longLists(`/api${path}`))
    // Only the module namespace and the existing customer page can enter here. A proposal goes through
    // /changes below, including the usual approval, rights, size and ordered-write checks.
    let proposal: { changes: unknown; till?: never; who?: never } | undefined
    if (path.startsWith('/pack/')) {
      const body = method === 'POST' ? await parsed(request) : {}
      const answered = await pack.handle(method, path, me, body, hushed())
      if (answered) return json(answered.value, answered.status ?? 200, fresh)
    }
    if (path === '/ext' || path.startsWith('/ext/')) {
      const as = looking(), them = as ?? me
      return extensions.handle(method, path, them, async () => { const theirs = as ? await lookBox(me, them, hushed()) : await seatWith(PAGED, them.id, hushed()); if (as) theirs.still = () => { throw lookOnly(as) }; return theirs },
        async (rest) => { const body = method === 'GET' || method === 'HEAD' ? {} : { body: await bodyOf(request, MOST_BYTES) }, { headers } = request, kept = new Headers(); stands.get(request)?.(true)
          // Who is asking is said by the caller, never by their cookie or key.
          for (const [name, value] of headers) if (name !== 'cookie' && name !== 'authorization') kept.set(name, value)
          return new Request(url.origin + rest + url.search, { method, headers: kept, signal: request.signal, ...body }) })
    }
    if (path === '/adoption') {
      if (!isOwner) throw notOwner()
      if (method !== 'GET') return json({}, 405)
      return json(await adoption.summary(), 200, fresh)
    }
    if (path.startsWith('/modules/') || path.startsWith('/trade/') || path === '/bins' || path.startsWith('/bins/') || path === '/site-ready' || path.startsWith('/site-ready/')) {
      const route = moduleRequest(method, path)
      if (route) {
        const allowed = () => {
          stands.get(request)!(true)
          if (!mayRequest(route, box.one('person', me.id)) || (host && 'customerPage' in route)) throw gone()
          if (method !== 'GET' && looks.as(session?.id ?? me.id)) throw gone()
          if (!('customerPage' in route) && route.fresh && hushed()) throw new No(403, say('Show once more that it is you.', 'Hãy xác nhận lại đó là bạn.'))
        }
        allowed()
        if ('customerPage' in route) await bigLists?.near(['order', 'bill'])
        const raw = !('customerPage' in route) && route.raw
        const body = raw ? {} : method === 'POST' ? await parsed(request) : {}
        const bytes = raw ? await bodyOf(request, MOST_FILE) : undefined
        const answer = await inTurn(async () => {
          allowed()
          if ('customerPage' in route) {
            const person = body.person !== undefined && body.person !== '' ? (isId(body.person) ? body.person : '') : undefined
            return customerPage(route.customerPage, box, latch, me.id, isId(body.row) ? body.row : '', address ?? url.origin, say, gone, No, person)
          }
          const save = route.write ? async (changes: Change[]) => {
            const step = changes.map(({ was, now, ...one }) => ({ ...one, ...slim(was, now), had: was, whole: now }))
            if (route.write === 'held' && await holds(me.id, step, undefined)) return false
            await commit(me.id, step)
            return true
          } : undefined
          if (route.path === '/modules/orders/buy-for-sale' && box.one('house', 'house')?.settings?.rules?.buyToSell && body.action !== 'decide_product') {
            if (session && sure!.shut(session.id, me.id)) throw gone()
            return supplierSale(box, keep, me.id, method === 'GET' ? { action: 'options' } : body, save, url.searchParams.get('row') ?? undefined)
          }
          return route.run({
            here: recordsFor(box, me.id, !!session && sure!.shut(session.id, me.id)),
            who: me.id,
            query: url.searchParams,
            body,
            ...(raw ? { bytes } : {}),
            ...(route.secrets ? { secrets: scopedSecrets(route.secrets, keep, seal) } : {}),
            ...(route.files ? { files: scopedFiles(route.files, keep) } : {}),
            ...(route.own ? { own: ownRecord(box, me.id, route.own) } : {}),
            ...(save ? { commit: save } : {}),
            ...(route.path.startsWith('/modules/deliver/')
              ? {
                  ...(countryPack && box.one('house', 'house')?.currency === countryPack.currency && countryPack.carriers
                    ? { carrierFactories: countryPack.carriers }
                    : {}),
                  carrierPost: (targetUrl, init) => way(targetUrl, {
                    method: init.method,
                    headers: init.headers,
                    ...(init.body === undefined ? {} : { body: init.body }),
                    signal: init.signal,
                  }),
                  carrierEnv: setting,
                }
              : {}),
            underCost: (line) => underCost(box, line),
            supplierAvailability: (now) => {
              const caller = box.one('person', me.id), callerLimits = limitsOf(box, caller)
              return buildSupplierAvailability(
                box,
                now,
                hiddenSupplier(callerLimits),
                noSupplierListPrices(box, callerLimits),
                (row) => sees(box, me.id, 'row', row),
                (list) => sees(box, me.id, 'supply', list),
              )
            },
            supplierWork: (now) => supplierWorkFor(box, me.id, !!session && sure!.shut(session.id, me.id), now, supplyDataGen),
            ...(route.path.startsWith('/modules/supply/bare')
              ? { bare: { board: (now: number) => boardFor(box, box.one('person', me.id), now), ask: (body: Record<string, unknown>, now: number) => askByKey(box, box.one('person', me.id), body, now) } }
              : {}),
          })
        })
        allowed()
        if ('response' in answer) return answer.response
        if ('value' in answer) return json(answer.value)
        if (method !== 'POST') throw gone()
        const text = JSON.stringify({ changes: answer.changes })
        if (new TextEncoder().encode(text).length > MOST_BYTES) throw new No(413, say('Too much at once.', 'Quá nhiều cùng lúc.'))
        proposal = JSON.parse(text)
        path = '/changes'
      }
    }
    if (is('POST', '/stores/key')) { const { id, revoke } = await parsed(request, true); return stores.key(me.id, id, revoke) }
    if (is('GET', '/cal/ics')) return calendar({ who:me.id })
    if (is('GET', '/media/taxonomy') || is('GET', '/media/library') || is('POST', '/media/drive-import')) {
      if (!isOwner || looking() || hushed()) throw gone()
      if (path === '/media/taxonomy') return json(mediaTaxonomy, 200, fresh)
      const body = method === 'POST' ? await parsed(request) : undefined
      try {
        const result = await keep.beside(run => body ? importMedia(run, body) : mediaLibrary(run, url.searchParams))
        return json(result, 200, fresh)
      } catch (error) {
        if (error instanceof TypeError) throw new No(400, say('Check the manifest or filters.', 'Kiểm tra danh sách hoặc bộ lọc.'))
        throw error
      }
    }
    if (is('GET', '/supply/sync')) {
      const limits = limitsOf(box, me)
      if (hiddenSupplier(limits) || noSupplierPrices(box, limits)) throw gone()
      const status = lists.status()
      const tables = shelves(box)
      const canAddSource = me.access !== 'guest' && limits.every(({ roles }) => !tables.length || tables.some((table) => roles.some((role) => tableLot(role, table.id).change)))
      if (!canAddSource) {
        const { serviceEmail: _email, serviceEmailState: _state, ...restricted } = status
        return json(restricted, 200, fresh)
      }
      return json(status, 200, fresh)
    }
    // Their rights may have changed while this was made ready.
    const still = () => { stands.get(request)!(false); const now = box.one('person', me.id); if (!now || now.left) throw gone(); return now }
    // A preview is never a snapshot. Older pages and all counts keep the complete /boot contract.
    if (is('GET', '/newest')) {
      const big = keep.big, as = looking(), shut = hushed()
      if (!big || sources(as ?? me).length) return json({}, 200, fresh)
      const first = url.searchParams.get('first') === '1'
      const steps = newestOrders(big, { box, here: as ? lookHere(as) : box, me, as }, shut, first)
      let answer: Response | undefined
      const read = async () => {
        const now = still(), target = looking()
        if (now !== me || lookKey(as) !== lookKey(target) || shut !== hushed() || sources(target ?? now).length || box.hasStaged('order')) return true
        const step = steps.next()
        if (!step.done) return false
        const orders = step.value.map(({ id, number, who, at, lines }) => ({ id, number, who, at, lines: lines.map(({ words, count }) => ({ words, count })) }))
        answer = json({ installationId, who: (target ?? now).id, orders }, 200, fresh)
        return true
      }
      if (first) await inTurn(read)
      else await givingWay(read)
      return answer ?? json({}, 200, fresh)
    }
    if (is('GET', '/boot')) return ready(me.id, looking).then(() => inTurn(async () => {
      const me = still()
      const shut = hushed(), as = looking()
      if (keep.big && bigOverview && !sources(as ?? me).length) {
        const opened = bigBoot({
          big: keep.big, box, me, as, shut, at, installationId, lookHere,
          wantParts: url.searchParams.has('parts'),
          wantPreview: request.headers.get('x-opening') === 'preview',
          remember: (held) => snapshots.remember(me.id, session?.id, shut, at, held, lookKey(as)),
          summaries: bigOverview,
        })
        afterOpening()
        if (opened.soon) void figured(`${me.id}\0${lookKey(as)}`, me.id, looking).catch(() => { /* said there */ })
        return json(opened, 200, fresh)
      }
      const counts: Partial<Record<Kind, number>> = {}
      const held = as ? lookHeld(me, as, shut) : view(me.id, false, shut), who = (as ?? me).id
      const recent: { kind: Kind; at: number }[] = []
      for (const kind of KINDS) {
        const items = held[kind]
        if (!items?.length) continue
        counts[kind] = items.length
        let latest = 0
        for (const one of items) if ('at' in one && typeof one.at === 'number') latest = Math.max(latest, one.at)
        if (latest) recent.push({ kind, at: latest })
      }
      const shell = { name: box.one('house', 'house')?.name.slice(0, 128), who }
      const parts = url.searchParams.has('parts') ? snapshots.remember(me.id, session?.id, shut, at, held, lookKey(as)) : undefined
      // The first paint needs only the operator, house and role names, all from this same projection.
      const preview = parts && request.headers.get('x-opening') === 'preview'
        ? { house: held.house, person: held.person?.filter(one => one.id === who), role: held.role } : undefined
      return json({ at, installationId, parts, preview, pageSize: parts ? 2000 : undefined, shell, overview: shut ? undefined : summaries.read(held, Date.now()), permissions: { access: (as ?? me).access, shut }, counts, recent: recent.sort((a, b) => b.at - a.at).slice(0, 5) }, 200, fresh)
    }))
    // The page is open and waits for its figures: answered when they stand, or after a while that they are still on their way.
    if (is('GET', '/figures')) {
      if (!keep.big || !bigOverview) return json({}, 200, fresh)
      const { big } = keep, now = () => inTurn(async () => { const me = still(), as = looking(); return sources(as ?? me).length ? {} : bigFigures({ big, box, here: as ? lookHere(as) : box, me, as, shut: hushed(), at, summaries: bigOverview }) })
      const said = await now()
      if (!said.soon) return json(said, 200, fresh)
      let enough: ReturnType<typeof setTimeout> | undefined
      await Promise.race([figured(`${me.id}\0${lookKey(looking())}`, me.id, looking), new Promise<void>((done) => { enough = setTimeout(done, MOST_FIGURING) })]).finally(() => clearTimeout(enough))
      return json(await now(), 200, fresh)
    }
    if (is('GET', '/parts')) return inTurn(async () => {
      const one = snapshots.find(url.searchParams.get('key') ?? '', me.id, session?.id, hushed(), lookKey(looking()))
      if (!one) throw new No(400, 'Invalid or expired snapshot')
      const held = { ...one.held }
      for (const kind of PAGED) delete held[kind]
      return json({ held, at: one.at, installationId }, 200, fresh)
    })
    // The long texts a page left behind, of the products it asks for, as this person may read them.
    if (is('GET', '/texts')) return inTurn(async () => {
      const me = still(), shut = hushed(), as = looking(), here = as ? lookHere(as) : box, whoId = (as ?? me).id
      const ids = [...new Set((url.searchParams.get('ids') ?? '').split(',').filter(Boolean))]
      if (!ids.length || ids.length > TEXTS) throw new No(400, 'Invalid page')
      const texts: Texts = {}
      for (const id of ids) {
        const one = box.one('row', id)
        if (!one || (as && !sees(box, me.id, 'row', one)) || !sees(here, whoId, 'row', one)) continue
        const shown = asSeen(here, whoId, 'row', one), seen = (shut ? veiled('row', shown, shown) : shown) as Row | null
        if (seen) texts[id] = textsOf(box.one('table', one.table), seen)
      }
      return json(texts, 200, fresh)
    })
    if (method === 'GET' && path.startsWith('/k/')) return ready(me.id, looking, path.slice(3) as Kind).then(() => {
      // A large page gives way: read in bites, and whoever saves goes between them. Who asks and what they may see is looked at again at every bite.
      const wide = keep.big && isBigKind(path.slice(3) as Kind) && url.searchParams.get('cursor'), many = Number(url.searchParams.get('limit'))
      if (!wide || !(many > 250 && many <= 2000 && Number.isInteger(many))) return inTurn(() => page())
      const read = widePage(wide, many)
      return givingWay(async () => {
        let whole: boolean | undefined
        await page((of) => { whole = read.bite(of); return whole !== undefined })
        return whole === true
      }).then(() => new Response(read.text(), { headers: json(null, 200, fresh).headers }))
    })
    async function page(bite?: (read: (cursor: string, many: number) => Part | undefined) => boolean): Promise<Response> {
      const me = still()
      const kind = path.slice(3) as Kind, params = url.searchParams
      const size = params.get('limit') ?? '100', limit = Number(size), cursor = params.get('cursor')
      if (!KINDS.includes(kind) || kind === 'past') throw gone()
      if (!/^[1-9]\d{0,3}$/.test(size) || limit > (cursor ? 2000 : 250) || params.getAll('limit').length > 1 || params.getAll('cursor').length > 1) throw new No(400, 'Invalid page')
      const shut = hushed(), as = looking(), asId = lookKey(as)
      // Only when the page asks: an older one would take a product without its text for one that has none.
      const light = <P extends { rows: unknown[] } | null | undefined>(part: P): P => (part && kind === 'row' && params.get('far') === '1' ? { ...part, rows: (part.rows as Row[]).map((one) => near(box.one('table', one.table), one)) } : part)
      let next = cursor
      if (keep.big && isBigKind(kind)) {
        const here = as ? lookHere(as) : box
        if (next === null) next = snapshots.token(snapshots.remember(me.id, session?.id, shut, at, {}, asId), kind)
        const parsed = snapshots.parse(kind, next)
        const snap = parsed && snapshots.find(parsed.key, me.id, session?.id, shut, asId)
        if (!parsed || !snap) throw new No(400, 'Invalid or expired cursor')
        const read = (next: string, limit: number) => {
          const at = snapshots.parse(kind, next)
          return !at ? undefined : light(snap.held[kind]
            ? snapshots.read(kind, next, limit, me.id, session?.id, shut, asId)
            : readBigPage({ big: keep.big!, box, here, me, as, shut, kind, snap, offset: at.start, limit, token: snapshots.token, key: at.key }))
        }
        if (bite) { if (!bite(read)) throw new No(400, 'Invalid or expired cursor'); return json(null) }
        const part = read(next, limit)
        if (!part) throw new No(400, 'Invalid or expired cursor')
        return json(part, 200, fresh)
      }
      if (next === null) {
        const here = as ? lookHere(as) : box, whoId = as ? as.id : me.id
        const items = here.all(kind).filter(one => (!as || one.id === AS_A_ROLE || sees(box, me.id, kind, one)) && sees(here, whoId, kind, one)).map(one => asSeen(here, whoId, kind, one))
          .flatMap(one => shut ? veiled(kind, one, one) ?? [] : one)
          .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        next = snapshots.token(snapshots.remember(me.id, session?.id, shut, at, { [kind]: items }, asId), kind)
      }
      const part = light(snapshots.read(kind, next, limit, me.id, session?.id, shut, asId))
      if (!part) throw new No(400, 'Invalid or expired cursor')
      return json(part, 200, fresh)
    }
    // Only pages from before the long lists were looked up still ask for this. All of a large business is not made for them while others wait.
    if (is('GET', '/all')) return inTurn(async () => {
      const as = looking()
      if (opensAgain((as ?? me).id) && opensAgain(me.id) && !isLittle()) throw new No(409, say('Load this page again.', 'Hãy tải lại trang này.'))
      for (const source of sources(as ?? me)) await source.refresh()
      return json({ held: as ? lookHeld(me, as, hushed()) : view(me.id, false, hushed()), at, installationId }, 200, fresh)
    })
    if (is('GET', '/find')) return inTurn(async () => {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120), tokens = fold(q).split(/\s+/).filter(Boolean)
      if (q.length < 2 || !tokens.length) return json({ hits: [] }, 200, fresh)
      const as = looking(), them = as ?? me, here = as ? lookHere(as) : box, whoId = them.id, shut = hushed()
      const openPages = pagesOf(box, them), closed = closedTo(box, them)
      const mayPage = (id: string) => (!openPages || openPages.has(id)) && !closed.has(id)
      const canSee = (kind: Kind, item: Kinds[Kind]) => (!as || item.id === AS_A_ROLE || sees(box, me.id, kind, item)) && sees(here, whoId, kind, item)
      const safe = <K extends Kind>(kind: K, item: Kinds[K]): Kinds[K] | null => {
        if (!canSee(kind, item)) return null
        const seen = asSeen(here, whoId, kind, item)
        return (shut ? veiled(kind, seen, seen) : seen) as Kinds[K] | null
      }
      const fits = (text: string) => { const f = fold(text); return tokens.every((tok) => f.includes(tok)) }
      const hits: import('../base/model.ts').SearchHit[] = [], PER = 5
      if (mayPage('orders')) {
        const indexed = keep.big ? findBigKind({ big: keep.big, kind: 'order', tokens, per: PER, safe, fits, say }) : null
        if (indexed) hits.push(...indexed)
        else {
          const found = here.all('order').slice().sort((a, z) => (z.at ?? 0) - (a.at ?? 0))
          let n = 0
          for (const raw of found) {
            if (n >= PER) break
            const one = safe('order', raw)
            if (!one) continue
            const text = `${one.who ?? ''} ${one.number ?? ''} ${(one.lines ?? []).map((l) => l.words).join(' ')}`
            if (!fits(text)) continue
            hits.push({ id: one.id, kind: 'order', title: one.who || one.number || one.id, line: one.number, href: `#/orders/${one.id}`, group: say('Orders', 'Đơn hàng') })
            n++
          }
        }
      }
      if (mayPage('money')) {
        const indexed = keep.big ? findBigKind({ big: keep.big, kind: 'bill', tokens, per: PER, safe, fits, say }) : null
        if (indexed) hits.push(...indexed)
        else {
          const found = here.all('bill').slice().sort((a, z) => (z.at ?? 0) - (a.at ?? 0))
          let n = 0
          for (const raw of found) {
            if (n >= PER) break
            const one = safe('bill', raw)
            if (!one) continue
            const text = `${one.who ?? ''} ${one.number ?? ''} ${(one.lines ?? []).map((l) => l.words).join(' ')}`
            if (!fits(text)) continue
            hits.push({ id: one.id, kind: 'bill', title: one.who || one.number || one.id, line: one.number, href: `#/money/${one.id}`, group: say('Bills', 'Hoá đơn') })
            n++
          }
        }
      }
      if (mayPage('tables') || mayPage('customers') || mayPage('goods')) {
        const tables = new Map(here.all('table').flatMap((t) => { const s = safe('table', t); return s ? [[s.id, s] as const] : [] }))
        const indexed = keep.big ? findBigKind({ big: keep.big, kind: 'row', tokens, per: PER, safe, fits, tables, say }) : null
        if (indexed) hits.push(...indexed)
        else {
          const rows = here.all('row').slice().sort((a, z) => (z.at ?? 0) - (a.at ?? 0))
          let n = 0
          for (const raw of rows) {
            if (n >= PER) break
            if (raw.bin) continue
            const table = tables.get(raw.table)
            if (!table) continue
            const one = safe('row', raw)
            if (!one) continue
            const visibleVals = table.fields.map((f) => one.values[f.id]).filter((v) => typeof v === 'string' || typeof v === 'number').map(String)
            if (!visibleVals.length || !fits(visibleVals.join(' '))) continue
            hits.push({ id: one.id, kind: 'row', title: visibleVals[0]!, line: table.name, href: `#/tables/${table.id}/${one.id}`, group: table.name })
            n++
          }
        }
      }
      if (mayPage('docs')) {
        const docs = here.all('doc').slice().sort((a, z) => (z.at ?? 0) - (a.at ?? 0))
        let n = 0
        for (const raw of docs) {
          if (n >= PER) break
          if (raw.bin) continue
          const one = safe('doc', raw)
          if (!one) continue
          const bodyWords = textOf(one.body)
          const extra = [one.capture?.fileName, one.capture?.sourceUrl, one.capture?.extracted].filter(Boolean).join(' ')
          if (!fits(`${one.title} ${bodyWords} ${extra}`)) continue
          const snippet = (one.capture?.extracted || bodyWords || one.capture?.fileName || one.capture?.sourceUrl || '').replace(/\s+/g, ' ').trim().slice(0, 100)
          hits.push({ id: one.id, kind: 'doc', title: one.title, line: snippet || undefined, href: `#/docs/${one.id}`, group: say('Knowledge', 'Kiến thức') })
          n++
        }
      }
      if (mayPage('people')) {
        let n = 0
        for (const raw of here.all('person')) {
          if (n >= PER) break
          if (raw.id === AS_A_ROLE || raw.left) continue
          const one = safe('person', raw)
          if (!one || !fits(`${one.name} ${one.role} ${one.email}`)) continue
          hits.push({ id: one.id, kind: 'person', title: one.name, line: one.role, href: `#/people/${one.id}`, group: say('People', 'Nhân sự') })
          n++
        }
      }
      if (mayPage('files')) {
        let n = 0
        for (const raw of here.all('file')) {
          if (n >= PER) break
          const one = safe('file', raw)
          if (!one || !fits(one.name)) continue
          hits.push({ id: one.id, kind: 'file', title: one.name, href: `#/files/${one.id}`, group: say('Files', 'Tệp') })
          n++
        }
      }
      return json({ hits: hits.slice(0, 25) }, 200, fresh)
    })
    if (is('POST', '/changes')) {
      const as = looking()
      if (as) throw lookOnly(as)
      const { changes, till, who } = proposal ?? await parsed(request, true)
      // Two people share a computer: a page of one of them is open still, and by now the other is signed in. What she wrote is hers, so it waits until she is back.
      if (who !== undefined && who !== me.id) throw new No(401, say('Somebody else is signed in here now.', 'Người khác đang đăng nhập ở đây.'))
      if (!Array.isArray(changes) || !changes.every(isChange)) throw new No(400, say('That change is not one.', 'Thay đổi không hợp lệ.'))
      if (changes.length > MOST_CHANGES + (changes[0]?.of === 'priceRun' ? 1 : 0) && !oneStatement(changes, MOST_CHANGES)) throw new No(413, say('That is more than 2,000 changes at once.', 'Nhiều hơn 2.000 thay đổi một lần.'))
      if (hushed() && touches(box, changes)) return unsure()
      // Whoever asks it of others has it themselves: nobody shuts themselves out, and a stolen password alone does not touch the rule.
      if (session && changes.some((one) => one.of === 'house' && !same((one.now as House | null)?.twoStep, box.one('house', 'house')?.twoStep)) && !(await ways.hasStep(me.id))) throw new No(403, say('Turn on your own second step first.', 'Hãy bật bước hai của chính bạn trước.'))
      const source = ownerOfChanges(changes)
      if (source) {
        if (!sources(me).includes(source) || till !== undefined || looks.as(session?.id ?? me.id)) return noPage('shut', 403)
        const verified = demo || (session ? !!sure!.until(session.id, me.id) : !!(await hostSure?.(request)))
        stands.get(request)!(true)
        const failure = await source.save(changes, me, verified)
        if (failure?.status === 428) return unsure()
        if (failure && failure.status !== 409) return json({ why: failure.why }, failure.status, fresh)
        return inTurn(async () => {
          await source.refresh()
          changed(me.id, failure ? undefined : changes[0]!.id)
          return failure ? json({ why: failure.why }, failure.status, fresh) : json({ at, posted: true }, 200, fresh)
        })
      }
      if (till !== undefined) {
        if (!isThing(till) || !isId(till.id) || !installationId || till.installationId !== installationId
          || till.house !== box.one('house', 'house')!.id || till.principal !== me.id || !changes.length || changes.some(c => c.by !== me.id))
          throw new No(403, say('Wrong till or operator.', 'Sai quầy hoặc người dùng.'))
        const envelope: { id: string; result?: TillReceipt } = { id: till.id }
        await write(me.id, changes, undefined, undefined, undefined, envelope, true)
        if (!envelope.result) throw new No(409, say('No receipt for this sale.', 'Không có biên nhận cho giao dịch này.'))
        return json(envelope.result, envelope.result.asked ? 202 : 200, fresh)
      }
      const waits = await write(me.id, changes, undefined, undefined, undefined, undefined, true)
      return json({ at, ...(waits ? { asked: { deed: waits.deed, words: waits.message } } : {}) }, waits ? 202 : 200, fresh)
    }
    if (is('GET', '/deeds/meter')) {
      if (hushed()) return unsure()
      const windowRaw = url.searchParams.get('window')
      if (windowRaw !== null && !isMeterWindow(windowRaw)) throw new No(400, say('Invalid window. Use 7d, 30d, 90d or all.', 'Khoảng thời gian không hợp lệ.'))
      const kindRaw = url.searchParams.get('kind')
      if (kindRaw !== null && kindRaw !== '' && !isApprovalKind(kindRaw)) throw new No(400, say('Invalid approval kind.', 'Loại duyệt không hợp lệ.'))
      const weeksRaw = url.searchParams.get('weeks')
      if (weeksRaw !== null && !/^[4-8]$/.test(weeksRaw)) throw new No(400, say('Weeks must be between 4 and 8.', 'Số tuần phải từ 4 đến 8.'))
      const window: MeterWindow = windowRaw ?? '30d'
      const kind: ApprovalKind | null = kindRaw ? kindRaw : null
      const weeks = weeksRaw ? Number(weeksRaw) : undefined
      return inTurn(async () => {
        const liveMe = still(), as = looking(), them = as ?? liveMe
        if (!them || them.left || them.agent || them.access === 'guest' || !isDeputyOrOwner(box, them)) {
          throw new No(403, say('Only owners and deputies can view the approval meter.', 'Chỉ chủ và phó mới xem được chỉ số duyệt.'))
        }
        const here = as ? lookHere(as) : box
        const visibleDeeds = here.all('deed').filter((one) => (!as || sees(box, liveMe.id, 'deed', one)) && sees(here, them.id, 'deed', one))
        return json(buildApprovalMeter(here, { window, kind, ...(weeks !== undefined ? { weeks } : {}), deeds: visibleDeeds }), 200, fresh)
      })
    }
    if (is('POST', '/deeds/approve')) {
      const as = looking()
      if (as) throw lookOnly(as)
      if (hushed()) return unsure()
      if (me.agent) throw refuse(whyWords(box, 'agent'))
      const body = await parsed(request)
      const deedId = typeof body.deed === 'string' && isId(body.deed) ? body.deed : ''
      const words = typeof body.words === 'string' && body.words.trim() ? body.words.trim().slice(0, 500) : undefined
      const seen = body.seen === true
      if (!deedId) throw new No(400, say('Say which approval card to approve.', 'Cần mã phiếu cần duyệt.'))
      const start = await inTurn(async () => {
        const live = box.one('deed', deedId)
        if (!live) throw gone()
        if (live.progress?.state === 'running') return { status: 202 as const, body: { deed: live.id, state: live.state, progress: live.progress } }
        if (live.state !== 'asks') return { status: 409 as const, body: { why: say('This card was already answered.', 'Phiếu này đã được xử lý.') } }
        if (!mayAnswer(box, me.id, live) || ownersPrice(box, me.id, live)) throw refuse(whyWords(box, 'owner'))
        if (toBeRead(live) && !seen) return { status: 409 as const, body: { read: true, why: say('Open and review the card first.', 'Hãy mở xem chi tiết trước khi duyệt.') } }
        if (live.gates && !isFresh(box, live)) return { status: 409 as const, body: { why: say('Somebody changed it since it was asked.', 'Có người đã sửa từ lúc được hỏi.') } }
        if (live.gates && live.yes?.some((one) => one.by === me.id)) return { status: 409 as const, body: { why: say('You already agreed to this card.', 'Bạn đã duyệt phiếu này rồi.') } }
        // What goes back is one step under every rule of the book (the drawer, the sale, the stock). This way in lays a card down part by part, so it is not for that: the page then sends it as one.
        if (live.gates?.includes(REVERSAL)) return { status: 405 as const, body: { why: say('Say yes to this on its own page.', 'Hãy duyệt việc này ở trang Duyệt.') } }
        const now = Date.now()
        // Multi-signature, undo, outbound message, or small cards finish synchronously.
        if ((live.gates && gateLeft(live) > 1) || live.undoes || writesTo(live) || live.changes.length <= 10) {
          if (live.gates && gateLeft(live) > 1) {
            const nextDeed: Deed = { ...live, yes: [...(live.yes ?? []), { by: me.id, at: now }] }
            await commit(me.id, [{ id: newId(), of: 'deed', item: live.id, by: me.id, at: now, ...slim(live, nextDeed), had: live, whole: nextDeed }], undefined, [])
            return { status: 200 as const, body: { deed: live.id, state: nextDeed.state } }
          }
          const applied: Step[] = []
          const laidChanges: Change[] = []
          const laid = new Map<string, Kinds[Kind] | null>(), here = over(box, laid)
          for (const ch of live.changes) {
            const was = here.one(ch.of, ch.item) ?? null
            if (was && !reaches(here, me.id, ch.of, was) && !reaches(here, live.by, ch.of, was)) continue
            if (!was && ch.was) continue
            const target = (!ch.was && ch.now && was ? was : onto(ch.was, ch.now, was)) as Kinds[Kind] | null
            if (same(was, target)) continue
            const edit: Edit = { of: ch.of, was, now: target, app: live.app?.id }
            if (mayCarry(here, me.id, live.by, edit) !== true) continue
            const sid = newId()
            laid.set(`${ch.of}/${ch.item}`, target)
            applied.push({ n: 0, id: sid, of: ch.of, item: ch.item, by: me.id, at: now, ...slim(was, target), had: was, whole: target })
            laidChanges.push({ ...ch, id: sid, by: me.id, at: now, was, now: target })
          }
          const finalState: Deed['state'] = laidChanges.length ? 'done' : 'no'
          const progress = { done: live.changes.length, total: live.changes.length, ...(live.changes.length - laidChanges.length > 0 ? { failed: live.changes.length - laidChanges.length } : {}), state: 'done' as const, at: now }
          const nextDeed: Deed = { ...live, state: finalState, changes: laidChanges.length ? laidChanges : live.changes, progress, said: { by: me.id, at: now, ...(words ? { words } : {}) } }
          const steps: Omit<Step, 'n'>[] = [...applied.map(({ n: _n, ...rest }) => rest), { id: newId(), of: 'deed', item: live.id, by: me.id, at: now, ...slim(live, nextDeed), had: live, whole: nextDeed }]
          await commit(me.id, steps, undefined, [])
          return { status: 200 as const, body: { deed: live.id, state: finalState, progress } }
        }
        // Large card (> 10 lines): persist running progress immediately and reply 202 well under 1.5 s.
        const progress = { done: 0, total: live.changes.length, failed: 0, state: 'running' as const, at: now }
        const runningDeed: Deed = { ...live, progress }
        await commit(me.id, [{ id: newId(), of: 'deed', item: live.id, by: me.id, at: now, ...slim(live, runningDeed), had: live, whole: runningDeed }], undefined, [])
        return { status: 202 as const, body: { deed: live.id, state: 'asks' as const, progress }, kick: true as const }
      })
      if ('kick' in start && start.kick) {
        if (!runningDeeds.has(deedId)) {
          runningDeeds.add(deedId)
          const CHUNK = 5
          const stepChunk = () => {
            void inTurn(async () => {
              const live = box.one('deed', deedId)
              if (!live || live.state !== 'asks' || live.progress?.state !== 'running') { runningDeeds.delete(deedId); return }
              const doneWas = live.progress.done, total = live.changes.length, failedWas = live.progress.failed ?? 0
              const end = Math.min(total, doneWas + CHUNK), now = Date.now()
              const laid = new Map<string, Kinds[Kind] | null>(), here = over(box, laid)
              const steps: Omit<Step, 'n'>[] = []
              const nextChanges = live.changes.slice()
              let chunkFailed = 0
              for (let i = doneWas; i < end; i++) {
                const ch = nextChanges[i]!
                const was = here.one(ch.of, ch.item) ?? null
                if ((was && !reaches(here, me.id, ch.of, was) && !reaches(here, live.by, ch.of, was)) || (!was && ch.was)) { chunkFailed += 1; continue }
                const target = (!ch.was && ch.now && was ? was : onto(ch.was, ch.now, was)) as Kinds[Kind] | null
                if (same(was, target)) continue
                const edit: Edit = { of: ch.of, was, now: target, app: live.app?.id }
                if (mayCarry(here, me.id, live.by, edit) !== true) { chunkFailed += 1; continue }
                const sid = newId()
                laid.set(`${ch.of}/${ch.item}`, target)
                steps.push({ id: sid, of: ch.of, item: ch.item, by: me.id, at: now, ...slim(was, target), had: was, whole: target })
                nextChanges[i] = { ...ch, id: sid, by: me.id, at: now, was, now: target }
              }
              const done = end, failed = failedWas + chunkFailed, finished = done >= total
              const appliedTotal = done - failed
              const progress = { done, total, ...(failed ? { failed } : {}), state: finished ? 'done' as const : 'running' as const, at: now }
              const nextDeed: Deed = {
                ...live,
                changes: nextChanges,
                progress,
                ...(finished ? { state: (appliedTotal > 0 ? 'done' : 'no') as Deed['state'], said: { by: me.id, at: now, ...(words ? { words } : {}) } } : {}),
              }
              steps.push({ id: newId(), of: 'deed', item: live.id, by: me.id, at: now, ...slim(live, nextDeed), had: live, whole: nextDeed })
              if (finished) {
                const job = box.one('job', live.job)
                if (job && job.state !== 'done' && job.state !== 'stopped') {
                  const nextJob = { ...job, state: (job.state === 'running' ? 'running' : 'waiting') as typeof job.state, at: now, lines: [...job.lines, { ...jobLine(me.id, words ?? ''), did: [{ words: live.told.split('\n')[0]!, ok: appliedTotal > 0 }] }] }
                  steps.push({ id: newId(), of: 'job', item: job.id, by: me.id, at: now, ...slim(job, nextJob), had: job, whole: nextJob })
                }
                const to = box.one('person', live.by)
                if (live.gates && to && !to.agent && to.id !== me.id) {
                  const vi = box.one('house', 'house')?.lang === 'vi'
                  const notice = { id: newId(), to: to.id, by: me.id, at: now, words: `${appliedTotal > 0 ? (vi ? 'đồng ý' : 'said yes') : vi ? 'không đồng ý' : 'said no'}: ${deedSays(box, nextDeed, vi ? 'vi' : 'en')}${words ? `. “${words}”` : ''}`, on: { of: 'deed' as const, id: live.id } }
                  steps.push({ id: newId(), of: 'notice', item: notice.id, by: me.id, at: now, ...slim(null, notice), had: null, whole: notice })
                }
              }
              await commit(me.id, steps, undefined, [])
              if (finished) runningDeeds.delete(deedId)
              else setImmediate(stepChunk)
            }).catch(() => {
              runningDeeds.delete(deedId)
              void inTurn(async () => {
                const live = box.one('deed', deedId)
                if (!live || live.progress?.state !== 'running') return
                const failedDeed: Deed = { ...live, progress: { ...live.progress, state: 'failed', at: Date.now() } }
                await commit(me.id, [{ id: newId(), of: 'deed', item: live.id, by: me.id, at: Date.now(), ...slim(live, failedDeed), had: live, whole: failedDeed }], undefined, [])
              }).catch(() => {})
            })
          }
          setImmediate(stepChunk)
        }
      }
      return json(start.body, start.status, fresh)
    }
    if (block) {
      const door = ownDoors?.[block]
      const as = looking(), them = as ?? me
      const shut = (why: No) => { if (whole && asksPage(request)) return noPage('shut', why.status); throw why }
      if (!door || !answers(box.one('house', 'house')!, block, door, rest, pagesOf(box, them), closedTo(box, them))) return shut(new No(404, say('That is switched off here.', 'Mục này đang tắt.')))
      if (as && method !== 'GET' && method !== 'HEAD') throw lookOnly(as)
      if (them.access === 'guest') return shut(new No(403, say('That is for the people who work here.', 'Mục này dành cho người trong công ty.')))
      // A whole app is asked and answers as it is: its pages are pages here (running.ts). It keeps who came in, so nobody comes in there as somebody else.
      if (whole) return as ? shut(new No(403, say(`This cannot be looked at as ${as.name}.`, `Không thể xem mục này như ${as.name}.`))) : goOn(whole, rest, whoIs(me, box))
      const body = method === 'GET' || method === 'HEAD' ? {} : { body: await bodyOf(request, MOST_FILE) }
      const theirs = as ? await lookBox(me, them, hushed()) : await seatWith(PAGED, them.id, hushed())
      if (as) theirs.still = () => { throw lookOnly(as) }
      stands.get(request)!(true)
      const handler = bridges.get(block!)?.open ?? door.open
      const said = await handler(new Request(url.origin + rest + url.search, { method, headers: request.headers, signal: request.signal, ...body }), whoIs(them, box), theirs, () => vault.get(`own-${block}`)), headers = new Headers(said.headers)
      if (wireOf(said)) return said
      // Its answers stand under this address, so a page among them runs nothing here.
      if (/html|svg|xml/.test(headers.get('content-type') ?? 'html')) headers.set('content-security-policy', 'sandbox')
      const stream = said.body && moved.until(me.id, said.body)
      return new Response(as && stream ? moved.until(lookKey(as), stream) : stream, { status: said.status, headers })
    }
    if (is('POST', '/here')) { const given = await parsed(request), place = readPlace(given);
      if (given.brew) return Response.json({ accepted: air.brew(me.id, given.brew) })
      // One more minute at it: their own, and nothing else is written down. An agent has no hours, and a guest does not work here.
      if (given.active === true && !me.agent && me.access !== 'guest') { const now = Date.now(); await days.beat(me.id, dayIn(now, me.zone || zoneOf(box) || 'UTC'), now) }
      if (typeof given.five === 'string' && isId(given.five) && typeof given.tab === 'string' && given.tab) {
        air.five(me.id, given.tab.slice(0,40), given.five, typeof given.reply === 'number' ? given.reply : undefined)
      }
      if (place && typeof given.tab === 'string' && given.tab) air.say(me.id, given.tab.slice(0, 40), place); return new Response(null, { status: 204 }) }
    if (is('POST', '/typing')) {
      const given = await parsed(request), thread = typeof given.thread === 'string' && isId(given.thread) ? given.thread : ''
      if (!thread) throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      air.type(me.id, thread, given.writes === true)
      return new Response(null, { status: 204 })
    }
    if (is('POST', '/word')) {
      // No peer line here (ZERO_EGRESS=1 or DISABLE_WEBRTC=1): what a browser would say to open one is carried to nobody.
      if (peers.disablePeer) throw new No(403, say('Calls between browsers are switched off on this install.', 'Cuộc gọi giữa các trình duyệt đã bị tắt trên bản cài đặt này.'))
      const bytes = await bodyOf(request, MOST_WORD)
      if (!bytes) throw new No(413, say('That is too much at once.', 'Quá nhiều một lần.'))
      let given: unknown
      try { given = JSON.parse(new TextDecoder().decode(bytes)) } catch { given = null }
      const { tab, to, room, data } = isThing(given) ? given : {}
      if (!isId(tab) || !isId(to) || !isId(room)) throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      return new Response(null, { status: air.pass(me.id, tab, to, room, data) ? 204 : 404 })
    }
    // An install that keeps a rule says it beside the list, so a browser opens no peer line where none may be (`voice/peer.ts`), and one
    // that opens none is given no ICE server. Any other answers exactly as it always has.
    if (is('GET', '/ice')) return json(ruled ? { ice: peers.disablePeer ? [] : ice, policy: peers } : { ice })
    if (is('POST', '/outways/review')) {
      if (!isOwner) throw notOwner()
      return stalls.review(me.id, await parsed(request))
    }
    if (is('GET', '/outways')) return json({ ways: outways().map(({ id, name }) => ({ id, name })) })
    if (is('GET', '/follow')) { const since = request.headers.get('last-event-id') ?? url.searchParams.get('from'); return follow(url.searchParams.has('scoped'), url.searchParams.has('paged'), me.id, session?.id, hushed, url.searchParams.get('tab')?.slice(0, 40) || undefined, since && /^\d{1,15}$/.test(since) ? Number(since) : Infinity, async () => { const now = host ? await host(request) : (await doors.session(request))?.person; return now === me.id && !(session && (await stepless(me.id, session.id))) && box.all('person').some((one) => one.id === me.id && !one.left) }) }
    if (is('GET', '/bin') || is('POST', '/bin')) {
      if (hushed()) return unsure()
      const command = request.method === 'POST' ? await parsed(request) : {}
      return json(await inTurn(() => bin.open(me.id, command)), 200, fresh)
    }
    if (is('GET', '/then')) { const was = await stretch(me.id, Number(url.searchParams.get('from')), Number(url.searchParams.get('until')), url.searchParams.get('window') === 'day', url.searchParams.get('kind')); return json(hushed() ? { ...was, held: veilHeld(was.held), steps: veilSteps(box, was.steps) } : was, 200, fresh) }
    if (is('GET', '/byhand')) { if (!isOwner) throw notOwner(); return json(await byHand(me.id), 200, fresh) }
    const past = method === 'GET' ? /^\/steps\/([^/]{1,200})$/.exec(path)?.[1] : undefined
    if (past) return json(await history(me.id, decodeURIComponent(past)))
    const file = /^\/files\/([\w-]{1,80})$/.exec(path)?.[1]
    if (file && method === 'PUT') {
      const as = looking()
      if (as) throw lookOnly(as)
      if (me.access === 'guest' && !me.talent) throw new No(403, whyWords(box, 'guest'))
      const there = await keep.file(file)
      if (there && there.by !== me.id) throw new No(403, whyWords(box, 'fixed'))
      const bytes = await bodyOf(request, MOST_FILE); stands.get(request)!(true)
      const type = (request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
      if (!bytes) throw new No(413, say('That file is over 25 MB. Put it somewhere else and link to it.', 'Tệp lớn hơn 25 MB. Hãy để nơi khác và dán liên kết.'))
      const { imagePixels, MAX_IMAGE_PIXELS } = await import('../buying-papers/local-ocr.ts')
      const dims = imagePixels(bytes)
      if (dims && (dims.pixels === 0 || dims.pixels > MAX_IMAGE_PIXELS)) throw new No(413, say('That picture is too large to store safely.', 'Ảnh có độ phân giải quá lớn để lưu an toàn.'))
      await keep.putFile(file, { bytes, type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream', by: me.id })
      return json({})
    }
    // A paper of the business as a file, drawn from what they may see and nothing else.
    if (is('GET', '/paper')) {
      const of = url.searchParams.get('of') as PaperOf, id = url.searchParams.get('id') ?? '', kind = url.searchParams.get('kind') as PaperKind | null, until = url.searchParams.get('until'), shown = url.searchParams.get('view')
      const { paperOf, kindsOf } = await import('../print/papers.ts')
      const theirs = await eyesOf(me.id, hushed())
      const sheet = await patiently(() => (['bill', 'order', 'doc', 'table', 'payrun', 'week'].includes(of) && (!kind || kindsOf(theirs, of, id).includes(kind)) ? paperOf(theirs, { of, id, ...(kind ? { kind } : {}), ...(until && /^\d{4}-\d{2}-\d{2}$/.test(until) ? { until } : {}), ...(shown ? { view: shown } : {}) }) : undefined))
      if (!sheet) throw gone()
      const { fileFor } = await import('../print/make.ts')
      const bytes = await fileFor(sheet, sheet.head?.name ?? '', Date.now(), pictureIn(keep))
      stands.get(request)!(true)
      return new Response(bytes, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileOf(sheet))}`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...fresh } })
    }
    if (file && method === 'GET') {
      const allowed = opens(box, me.id, file), one = await keep.file(file)
      // One that was just sent has no name in the workspace yet: whoever sent it may see it.
      if (!one || !(allowed || (one.by === me.id && !box.one('file', file)))) throw gone()
      const { imagePixels, MAX_IMAGE_PIXELS } = await import('../buying-papers/local-ocr.ts')
      const dims = imagePixels(one.bytes)
      const shown = SHOWN.test(one.type) && !!sniff(one.bytes) && (!dims || (dims.pixels > 0 && dims.pixels <= MAX_IMAGE_PIXELS))
      // A list asks for a small one (`base/picture.tsx`). Made when it is first asked for; whoever would wait for it gets the whole picture, and the next one the small.
      const mark = sha(one.bytes), small = url.searchParams.get('wide') === '320' && shown && thinned && dims && narrows({ type: one.type, wide: dims.width }, 320) ? await Promise.race([thinned(`${file} ${mark}`, 320), new Promise<undefined>((done) => { setTimeout(done, THIN_WAIT) })]) : undefined
      // Asked for again it is looked up again, who may see it included; what has not changed is not sent a second time.
      const etag = `"${mark}${small ? '-320' : ''}"`, same = request.headers.get('if-none-match') === etag, bytes = small ?? one.bytes
      return new Response(same ? null : bytes, { status: same ? 304 : 200, headers: { 'content-type': small ? 'image/jpeg' : shown ? one.type : 'application/octet-stream', 'content-disposition': shown ? 'inline' : 'attachment', 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', 'cache-control': 'private, no-cache', etag, 'cross-origin-resource-policy': 'same-origin' } })
    }
    const old = /^\/past\/([\w-]{1,80})$/.exec(path)?.[1]
    if (old && method === 'GET') { const doc = box.one('doc', old); if (!doc || !sees(box, me.id, 'doc', doc)) throw gone(); return json(inTime(box.all('past').filter((one) => one.doc === old && sees(box, me.id, 'past', one)).map((one) => asSeen(box, me.id, 'past', one)))) }
    if (is('POST', '/ask')) {
      const { question, found, before } = await parsed(request), words = new TextEncoder()
      if (typeof question !== 'string' || !Array.isArray(found)) throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      const docAt = <K extends Kind>(of: K, id: string | null | undefined) => box.one(of, id)
      const items = found.filter(isThing).flatMap((one) => {
        const href = String(one.href ?? '')
        let id: string | undefined
        if ((id = /#?\/docs\/([\w.-]+)/.exec(href)?.[1] ?? /^page\/([\w.-]+)$/.exec(href)?.[1])) {
          const doc = box.one('doc', id)
          if (!doc || doc.bin || noAiInChain(docAt, doc) || !sees(box, me.id, 'doc', doc)) return []
          const seen = asSeen(box, me.id, 'doc', doc)
          return [{
            title: seen.title,
            words: [textOf(seen.body), captureSearchText(seen)].filter(Boolean).join('\n').slice(0, 4_000),
            href: `#/docs/${doc.id}`,
          }]
        }
        if ((id = /\/api\/files\/([\w.-]+)/.exec(href)?.[1] ?? /^file\/([\w.-]+)$/.exec(href)?.[1])) {
          const f = box.one('file', id)
          if (!f || f.bin || !sees(box, me.id, 'file', f)) return []
          if (f.of?.startsWith('doc/') && noAiInChain(docAt, box.one('doc', f.of.slice(4)))) return []
          return [{ title: asSeen(box, me.id, 'file', f).name, words: '', href: `/api/files/${f.id}` }]
        }
        if ((id = /#?\/orders\/([\w.-]+)/.exec(href)?.[1] ?? /^order\/([\w.-]+)$/.exec(href)?.[1])) {
          const ord = box.one('order', id)
          if (!ord || !sees(box, me.id, 'order', ord)) return []
          const seen = asSeen(box, me.id, 'order', ord)
          return [{
            title: seen.who || seen.number,
            words: seen.lines.map((l) => l.words).join('\n').slice(0, 4_000),
            href: `#/orders/${ord.id}`,
          }]
        }
        if ((id = /#?\/money\/([\w.-]+)/.exec(href)?.[1] ?? /^bill\/([\w.-]+)$/.exec(href)?.[1])) {
          const bill = box.one('bill', id)
          if (!bill || !sees(box, me.id, 'bill', bill)) return []
          const seen = asSeen(box, me.id, 'bill', bill)
          return [{
            title: seen.who || seen.number,
            words: seen.amountHidden ? seen.state : seen.lines.map((l) => l.words).join('\n').slice(0, 4_000),
            href: `#/money/${bill.id}`,
          }]
        }
        if ((id = /^row\/([\w.-]+)$/.exec(href)?.[1])) {
          const r = box.one('row', id)
          if (!r || r.bin || !sees(box, me.id, 'row', r)) return []
          const seen = asSeen(box, me.id, 'row', r)
          return [{
            title: rowName(box, seen.id),
            words: seen.body ? textOf(seen.body).slice(0, 4_000) : '',
            href: `row/${r.id}`,
          }]
        }
        return []
      })
      if (atwork && await atwork.hasModel()) {
        // The last few of the same conversation, so "and last month?" is understood.
        const history = (Array.isArray(before) ? before : []).filter(isThing).slice(-4).flatMap((one) => (typeof one.asked === 'string' && typeof one.said === 'string' ? [{ role: 'user' as const, text: one.asked.slice(0, 2_000) }, { role: 'assistant' as const, text: one.said.slice(0, 4_000) }] : []))
        if ((request.headers.get('accept') ?? '').includes('application/x-ndjson')) {
          const halt = new AbortController(), quiet = hushed(); let last = 0
          return new Response(new ReadableStream({
            async start(to) {
              const tell = (one: object) => { if (!halt.signal.aborted) to.enqueue(words.encode(`${JSON.stringify(one)}\n`)) }
              try {
                const result = await atwork.askBusiness(me.id, question, items, { hushed: quiet, history, signal: halt.signal, tell: (one) => { const at = Date.now(); if ('say' in one && one.say && at - last < 50) return; last = at; tell(one) } })
                tell(result ? { done: result } : { broke: true })
              } catch (error) { console.error('ask:', safely(error instanceof Error ? error.message : String(error))); tell({ broke: true }) }
              if (!halt.signal.aborted) to.close()
            },
            // Whoever stops it, or leaves, is not answered any further, and nothing more is paid for.
            cancel() { halt.abort() },
          }), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
        }
        const result = await atwork.askBusiness(me.id, question, items, { hushed: hushed(), history })
        if (!result) throw gone()
        if ((request.headers.get('accept') ?? '').includes('application/json')) return json(result)
        return new Response(result.answer, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
      }
      if (!models.can) throw gone()
      const answer = models.ask({ who: 'asked', id: me.id }, question, items)[Symbol.asyncIterator]()
      return new Response(new ReadableStream({ async pull(to) { const { done, value } = await answer.next(); if (done) to.close(); else to.enqueue(words.encode(value)) }, async cancel() { await answer.return?.() } }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
    }
    if (!host && is('POST', '/invite')) {
      const { person } = await parsed(request), one = typeof person === 'string' ? box.one('person', person) : undefined
      if (provider && one?.access !== 'owner') throw new No(403, say('Sign in with the company app.', 'Hãy đăng nhập qua ứng dụng của công ty.'))
      // Your own is for your next device.
      if (!isOwner && one?.id !== me.id) throw notOwner()
      if (!one || one.agent) throw gone()
      const made = await link(one.id, me.id)
      if (one.id !== me.id) await inTurn(async () => { invited(box, one.id, { by: me.id, at: Date.now(), until: made.until }); await box.settled() })
      return json(made)
    }
    if (!host && method === 'DELETE' && path.startsWith('/invite/')) {
      const id = decodeURIComponent(path.slice(8))
      if (!isOwner) throw notOwner()
      await doors.unlink(id); await saw(id, 'off')
      return json({})
    }
    // Signed authenticity QR codes for serialized pieces: staff read token/stats, reprint sticker (bumps generation), or approve/reject owner transfers.
    if (!host && (is('POST', '/after/token') || is('POST', '/after/reprint') || is('POST', '/after/transfer'))) {
      const { piece: pieceId, request: reqId, yes } = await parsed(request), pid = isId(pieceId) ? pieceId : ''
      const piece = pid ? box.one('piece', pid) : undefined
      if (me.agent || me.access === 'guest' || !piece || !sees(box, me.id, 'piece', piece)) throw gone()
      const origin = address ?? new URL(request.url).origin
      if (is('POST', '/after/token')) {
        const info = await genuine.tokenFor(pid); if (!info) throw new No(503, say('Authenticity signing is unavailable.', 'Chưa ký được mã xác thực.'))
        return json({ ...info, url: `${origin}/v/${encodeURIComponent(info.token)}` })
      }
      if (is('POST', '/after/reprint')) {
        return await inTurn(async () => {
          await box.settled()
          const next = await genuine.reprint(pid); if (!next) throw new No(503, say('Authenticity signing is unavailable.', 'Chưa ký được mã xác thực.'))
          await box.settled()
          return json({ ...next, url: `${origin}/v/${encodeURIComponent(next.token)}` })
        })
      }
      const rid = isId(reqId) ? reqId : ''
      return await inTurn(async () => {
        await box.settled()
        const res = genuine.decideTransfer(pid, rid, yes === true, me.id)
        if (res === 'gone') throw gone()
        if (res === 'closed') throw new No(409, say('That transfer request is already settled.', 'Yêu cầu chuyển quyền này đã được xử lý.'))
        await box.settled()
        return json({ ok: true })
      })
    }
    if (is('GET', '/deliver/track-link')) {
      const pid = isId(url.searchParams.get('id')) ? url.searchParams.get('id')! : ''
      const parcel = pid ? box.one('parcel', pid) : undefined
      if (me.agent || me.access === 'guest' || !parcel || !sees(box, me.id, 'parcel', parcel)) throw gone()
      const origin = address ?? new URL(request.url).origin
      const token = await parcelTrack.tokenFor(pid)
      if (!token) throw new No(503, say('Tracking links are unavailable.', 'Chưa tạo được liên kết theo dõi.'))
      const pathOut = `/d/${encodeURIComponent(token)}`
      return json({ path: pathOut, url: `${origin}${pathOut}` })
    }
    // The till says what stands on the counter; the sums and the code to pay with are worked out here (`till/display-door.ts`).
    if (is('POST', '/display')) {
      const pages = pagesOf(box, me)
      if (me.agent || me.access === 'guest' || (pages && !pages.has('till'))) throw gone()
      const { till, said, renew } = await parsed(request)
      if (renew === true && !isOwner) throw notOwner()
      const path = renew === true ? await displays.renew(till) : undefined, done = renew === true ? path && { path } : await displays.show(till, said)
      if (!done) throw new No(400, say('That cannot be shown.', 'Không hiển thị được.'))
      return json({ ...done, url: `${address ?? new URL(request.url).origin}${done.path}` })
    }
    if (is('GET', '/after/site-check-link')) {
      const cid = isId(url.searchParams.get('id')) ? url.searchParams.get('id')! : ''
      const check = cid ? box.one('siteCheck', cid) : undefined
      if (me.agent || me.access === 'guest' || !check || !sees(box, me.id, 'siteCheck', check)) throw gone()
      const order = box.one('order', check.order)
      if (!order || order.state === 'cancelled') throw new No(409, say('This order is cancelled.', 'Đơn hàng này đã huỷ.'))
      const reissue = url.searchParams.get('reissue') === '1'
      const current = reissue ? await siteCheck.reissue(cid) : check
      if (!current) throw gone()
      if (!reissue && current.linkUntil <= Date.now()) throw new No(409, say('The upload link expired. Reissue a new link.', 'Liên kết đã hết hạn. Hãy cấp lại liên kết mới.'))
      const origin = address ?? new URL(request.url).origin
      const token = await siteCheck.tokenFor(current)
      if (!token) throw new No(503, say('Site-check links are unavailable.', 'Chưa tạo được liên kết kiểm tra.'))
      const pathOut = `${SITE_CHECK_AT}${encodeURIComponent(token)}`
      return json({ path: pathOut, url: `${origin}${pathOut}`, gen: current.gen, until: current.linkUntil })
    }
    if (is('GET', '/after/site-check-photo')) {
      const cid = isId(url.searchParams.get('id')) ? url.searchParams.get('id')! : ''
      const fid = isId(url.searchParams.get('file')) ? url.searchParams.get('file')! : ''
      const check = cid ? box.one('siteCheck', cid) : undefined
      if (me.agent || me.access === 'guest' || !check || !sees(box, me.id, 'siteCheck', check)) throw gone()
      const owned = check.items.some((item) => item.slots.some((slot) => slot.photo === fid))
      if (!owned) throw gone()
      const stored = await keep.file(fid)
      if (!stored) throw gone()
      return new Response(stored.bytes, { status: 200, headers: { 'content-type': stored.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } })
    }
    if (is('POST', '/customers/portal-link')) {
      const { row: rid } = await parsed(request)
      const row = isId(rid) ? box.one('row', rid) : undefined
      if (me.agent || me.access === 'guest' || !row || row.bin || !sees(box, me.id, 'row', row)) throw gone()
      await bigLists?.near(['order', 'bill'])
      if (!seesTheirPage(box, me.id, row.id)) throw notAll(say, No)
      const origin = address ?? new URL(request.url).origin
      const issued = await customerPortal.issueLink(row.id, me.id)
      return json({ path: issued.path, url: `${origin}${issued.path}`, until: issued.until })
    }
    if (is('POST', '/customers/portal-shut')) {
      const { row: rid } = await parsed(request)
      const row = isId(rid) ? box.one('row', rid) : undefined
      if (me.agent || me.access === 'guest' || !row || !sees(box, me.id, 'row', row)) throw gone()
      await customerPortal.shut(row.id)
      return json({ ok: true })
    }
    if (is('GET', '/after/returns')) {
      if (me.agent || me.access === 'guest') throw gone()
      await inTurn(async () => { if (endExchangeHolds(box)) await box.settled() })
      const list = box.all('returnRequest')
        .filter((one) => sees(box, me.id, 'returnRequest', one))
        .sort((a, z) => z.at - a.at)
        .map((one) => {
          const ord = box.one('order', one.order)
          const preview = ord && (one.state === 'asked' || one.state === 'approved')
            ? previewReturnMoney(box, ord, one.lines, { reason: one.reason, exchange: one.exchange, shippingPayer: one.shippingPayer, shippingFee: one.shippingFee })
            : null
          return { ...one, orderNumber: ord?.number ?? '', preview }
        })
      return json({ items: list })
    }
    if (is('GET', '/after/returns/photo')) {
      const rid = isId(url.searchParams.get('id')) ? url.searchParams.get('id')! : ''
      const fid = isId(url.searchParams.get('file')) ? url.searchParams.get('file')! : ''
      const req = rid ? box.one('returnRequest', rid) : undefined
      if (me.agent || me.access === 'guest' || !req || !sees(box, me.id, 'returnRequest', req) || !req.photos?.includes(fid)) throw gone()
      const stored = await keep.file(fid)
      if (!stored) throw gone()
      return new Response(stored.bytes, { status: 200, headers: { 'content-type': stored.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } })
    }
    const retMatch = method === 'POST' ? /^\/after\/returns\/([^/]+)\/(approve|refuse|edit|inspect)$/.exec(path) : null
    if (retMatch) {
      const rid = decodeURIComponent(retMatch[1]!), action = retMatch[2]!
      const req = isId(rid) ? box.one('returnRequest', rid) : undefined
      if (me.agent || me.access === 'guest' || !req || !sees(box, me.id, 'returnRequest', req)) throw gone()
      const input = await parsed(request)
      return inTurn(async () => {
        // It is written by the server, so here is asked what every other write asks: may this person change that sale, and give money back? Who the second person is, the request asks itself.
        const sale = box.one('order', req.order)
        const said = !sale ? true : mayWrite(box, me.id, { of: 'order', was: sale, now: { ...sale, note: `${sale.note ?? ''} ` } })
        if (said !== true) throw refuse(said)
        if (sale && action === 'inspect') {
          const back = judge(box, me.id, { of: 'payment', was: null, now: { id: newId(), order: sale.id, dir: 'back', way: 'transfer', for: 'part', amount: 1, currency: sale.currency, by: me.id, at: Date.now() } })
          if (back !== true) throw refuse(whyWords(box, back))
        }
        if (action === 'approve') {
          const res = approveReturnRequest(box, rid, me.id, {
            ...(typeof input.key === 'string' ? { key: input.key } : {}),
            ...(typeof input.note === 'string' ? { note: input.note } : {}),
          })
          if (!res.ok) throw new No(res.why === 'not_found' ? 404 : 409, res.why)
          await box.settled()
          return json({ request: res.request, duplicate: res.duplicate })
        }
        if (action === 'refuse') {
          const res = refuseReturnRequest(box, rid, me.id, typeof input.why === 'string' ? input.why : '')
          if (!res.ok) throw new No(res.why === 'bad_reason' ? 400 : 409, res.why)
          await box.settled()
          return json({ request: res.request })
        }
        if (action === 'edit') {
          const res = editReturnRequest(box, rid, me.id, {
            ...(Array.isArray(input.lines) ? { lines: input.lines as { line: string; count: number }[] } : {}),
            ...(input.exchange === null ? { exchange: null } : isThing(input.exchange) && typeof input.exchange.row === 'string' ? { exchange: { row: input.exchange.row, count: Number(input.exchange.count) || 1 } } : {}),
            ...(input.shippingPayer === 'shop' || input.shippingPayer === 'customer' ? { shippingPayer: input.shippingPayer } : {}),
            ...(typeof input.shippingFee === 'number' ? { shippingFee: input.shippingFee } : {}),
            ...(typeof input.note === 'string' ? { note: input.note } : {}),
          })
          if (!res.ok) throw new No(res.why === 'bad_lines' ? 422 : 409, res.why)
          await box.settled()
          return json({ request: res.request })
        }
        // inspect & settle (idempotent!)
        const res = inspectAndSettleReturn(box, rid, me.id, {
          key: typeof input.key === 'string' ? input.key : '',
          items: Array.isArray(input.items) ? (input.items as { line: string; count: number; condition: 'good' | 'damaged' | 'not_ours'; note?: string }[]) : [],
          ...(input.way === 'cash' || input.way === 'card' || input.way === 'transfer' || input.way === 'other' ? { way: input.way } : {}),
        })
        if (!res.ok) throw new No(res.why === 'bad_inspect' ? 400 : 409, res.why)
        await box.settled()
        return json({ request: res.request, duplicate: res.duplicate })
      })
    }
    if (is('GET', '/forget')) {
      if (!isOwner) throw notOwner()
      const of = url.searchParams.get('of'), id = url.searchParams.get('id')
      if ((of !== 'row' && of !== 'thread') || !isId(id)) throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      return json(await foresee(me.id, { of, id }))
    }
    if (is('POST', '/forget')) {
      if (!isOwner) throw notOwner()
      const as = looking()
      if (as) throw lookOnly(as)
      const { of, id, papers, is: shown, field } = await parsed(request)
      if ((of !== 'row' && of !== 'thread') || !isId(id)) throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      const done = await forget(me.id, { of, id }, typeof papers === 'number' ? papers : 0, shown, field)
      return done instanceof Asked ? json({ asked: { deed: done.deed, words: done.message } }, 202) : json(done)
    }
    if (is('GET', '/ground')) {
      if (!isOwner) throw notOwner()
      const report = await foundation.evidence(keep), cash = report.rows.find(row => row.id === 'horizontal-physics')
      if (machine) report.rows.push(machine())
      if (cash) cash.evidence = [...cash.evidence, ...paymentTrouble(box.all('payment'))]
      return json({ foundation: report, log: await keep.checkLog(), tried: await lastTried(keep), tries: !!keep.rehearse, build: runsHere(), room: keep.big ? { ...keep.big.room(), most: CARRIES } : roomOf(box) }) }
    const hookId = /^\/hooks\/([\w-]{1,80})\/secret$/.exec(path)?.[1]
    if (hookId && method === 'POST') {
      if (!isOwner) throw notOwner()
      const rule = box.one('rule', hookId)
      if (!rule) throw gone()
      const secret = await hooks.rotateSecret(rule.id)
      const url = rule.when.is === 'hook' ? `${(address ?? new URL(request.url).origin).replace(/\/$/, '')}/in/hook/${rule.when.key}` : ''
      return json({ secret, url })
    }
    const runId = /^\/rules\/runs\/([^/]{1,180})$/.exec(path)?.[1]
    if (runId && method === 'POST') {
      if (!isOwner) throw notOwner()
      const id = decodeURIComponent(runId), ran = box.one('ran', id)
      if (!ran) throw gone()
      const { does } = await parsed(request)
      if (does !== 'stop' && does !== 'retry') throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      await inTurn(async () => { if (does === 'stop') stopRun(box, id); else retryRun(box, id, worn?.lang ?? 'en', sends, ruleGate); await box.settled() })
      return json({ ran: box.one('ran', id) })
    }
    if (session && !me.agent && (path === '/way' || path.startsWith('/way/'))) { const done = await waysIn.mine(request, path.slice(4), me, session.id, () => parsed(request)); if (!done) throw gone(); return done }
    if (session && !me.agent && path === '/sure') {
      if (method === 'GET') return json(await sure!.stands(session.id, me.id))
      if (method !== 'POST') throw gone()
      const { word, code } = await parsed(request)
      if (!provider && !ways.guarded(me.id)) return unsure()
      if (typeof code !== 'string' && typeof word !== 'string') throw new No(400, say('That could not be read.', 'Không đọc được nội dung này.'))
      const login = provider?.login, name = doors.appName(session.id)
      if (login && !name) throw new No(409, say('Sign in with the company app to see this.', 'Hãy đăng nhập bằng ứng dụng của công ty để xem.'))
      const verify = login && name ? async () => {
        if (typeof word !== 'string') return false
        const proof = await login(name, word, '', '', from, request)
        if (proof === 503) throw new No(503, unavailable())
        if (typeof proof === 'number') return false
        // This session already completed MFA. A fresh challenge confirms its password.
        if ('challenge' in proof) return true
        proof.leave()
        return proof.username === name
      } : undefined
      await sure!.prove(session.id, me.id, typeof code === 'string' ? { code: code.slice(0, 40) } : { word: word as string }, verify)
      return json(await sure!.stands(session.id, me.id))
    }
    const screen = /^\/accounts\/screen\/([\w-]{36})$/.exec(path)?.[1]
    if (path === '/accounts' || screen) {
      if (me.agent || me.left || me.access === 'guest' || !accountOn()) throw gone()
      if (!screen && method === 'GET') {
        const view = await accountDesk.desk(me.id)
        return json({ ...view, online: !!session && view.online })
      }
      if (!session) throw gone()
      const who = { person: me.id, session: session.id }
      try {
        if (screen && (method === 'GET' || method === 'DELETE')) {
          const frame = await accountDesk.frame(screen, who, method === 'DELETE')
          return frame ? new Response(new Uint8Array(frame), { headers: { 'content-type': 'image/png', 'cache-control': 'private, no-store', 'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff' } }) : json({})
        }
        if (!screen && method === 'POST') {
          const { id, action, ticket, allow } = await parsed(request)
          if (typeof id !== 'string') throw gone()
          if (action === 'open') return json(await accountDesk.open(id, who))
          if (action === 'decide' && typeof ticket === 'string' && typeof allow === 'boolean') {
            await accountDesk.decide(id, ticket, who, allow)
            return json({})
          }
        }
      } catch { throw gone() }
      throw gone()
    }
    if (moving && (path === '/moving' || path.startsWith('/moving/'))) {
      if (!isOwner) throw notOwner()
      if (movingAsksProof(method, path) && (session ? !sure!.until(session.id, me.id) : !(await hostSure?.(request)))) return unsure()
      try { const said = await movingAnswer(moving, request, path, me.id); if (said) return said } catch (error) { if (error instanceof Cannot) throw new No(error.status, say(error.message, error.vi)); throw error }
      throw gone()
    }
    const login = /^\/logins\/([\w-]{1,80})$/.exec(path)?.[1]
    if (login) {
      // Asked before anything is said of it: one that is not theirs answers like one that is not there.
      const mine = (write = false) => { const one = box.one('login', login), now = box.one('person', me.id); if (!one || !now || !sees(box, me.id, 'login', one) || !(write ? keeps(one, now) : mayReveal(box, one, now))) throw gone(); return one }
      mine()
      if (method !== 'POST') throw gone()
      if (!logins.ready) throw new No(503, say('This server has no key of its own to seal with, so it takes no passwords in. Whoever runs it sets SEAL.', 'Máy chủ này chưa có khoá riêng để niêm phong nên chưa nhận mật khẩu nào. Người vận hành cần đặt SEAL.'))
      const { word, how } = await parsed(request)
      if (demo ? false : session ? !sure!.until(session.id, me.id) : !(await hostSure?.(request))) return unsure()
      if (word !== undefined) {
        if (typeof word !== 'string' || !word || word.length > LONGEST_WORD) throw new No(422, say('Type the new password first.', 'Hãy nhập mật khẩu mới trước.'))
        await inTurn(() => logins.put(mine(true), word, me.id)); return json({})
      }
      const shown = await inTurn(() => logins.look(mine(), how === 'copied' ? 'copied' : 'saw', me.id))
      if (shown === null) throw new No(410, say('There is no password here yet, or this server cannot open it any more. Put it in again.', 'Chưa có mật khẩu ở đây, hoặc máy chủ không mở được nữa. Hãy nhập lại.'))
      return json({ word: shown })
    }
    if (path === '/looks') {
      const from = session?.id ?? me.id
      if (method === 'GET') return json({ looks: looks.list(me.id, isOwner) })
      if (method === 'DELETE') { await looks.end(from); snapshots.revoke(who => who === me.id); return json({}) }
      if (!isOwner) throw notOwner()
      const { person, role, parts } = await parsed(request)
      /** All of a large business is not made in one go while others wait: the page then opens as that person in parts, like its own opening. */
      const inParts = (target: Person) => {
        if (!keep.big || isLittle() || !opensAgain(me.id) || sources(target).length) return false
        if (parts !== true) throw new No(409, say('Load this page again.', 'Hãy tải lại trang này.'))
        return true
      }
      if (role !== undefined) {
        if (person !== undefined || typeof role !== 'string') throw gone()
        const one = box.one('role', role)
        if (!one) throw gone()
        const large = inParts({ id: AS_A_ROLE, name: one.name, role: '', team: '', email: '', access: 'member', roles: [one.id] })
        const look = await looks.begin(me.id, one.id, from, true), target = looks.as(from)!
        snapshots.revoke(who => who === me.id)
        for (const source of sources(target)) await source.refresh()
        return json({ ...look, ...(large ? {} : { held: lookHeld(me, target, hushed()) }) })
      }
      const one = typeof person === 'string' ? box.one('person', person) : undefined
      if (!one || one.agent || one.left || one.id === me.id) throw gone()
      const large = inParts(one), look = await looks.begin(me.id, one.id, from, false)
      snapshots.revoke(who => who === me.id)
      for (const source of sources(one)) await source.refresh()
      return json({ ...look, ...(large ? {} : { held: lookHeld(me, one, hushed()) }) })
    }
    if (!host && is('GET', '/sessions')) return json(await doors.sessions(me.id, session?.id))
    // The time somebody spent in here is theirs. While an owner looks as them there is none to see, and one who does not share says no more than one who is not there.
    if (is('GET', '/me/days') || is('POST', '/me/days')) {
      if (me.agent || me.access === 'guest' || looking()) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
      if (method === 'POST') { const given = await parsed(request); if (typeof given.share !== 'boolean') throw new No(400, say('Say yes or no.', 'Hãy chọn có hoặc không.')); await days.share(me.id, given.share, Date.now()) }
      return json(await days.mine(me.id))
    }
    if (method === 'GET' && path.startsWith('/days/')) {
      const one = box.one('person', decodeURIComponent(path.slice(6))), all = one && !one.agent && !one.left && !me.agent && me.access !== 'guest' && !looking() ? await days.of(one.id) : null
      if (!all) throw new No(404, say('There is nothing here.', 'Không có gì ở đây.'))
      return json({ days: all })
    }
    if (!host && is('GET', '/lately')) { if (!isOwner) throw notOwner(); return json(await doors.lately()) }
    if (path === '/phone' || path.startsWith('/phone/')) return await phone(request, path.slice(6), me.id, session?.id, url)
    if (is('GET', '/reach')) {
      if (!isOwner) throw notOwner()
      if (!reach) throw gone()
      const { bytes, type, at: from } = await bring(me.id, url.searchParams.get('at') ?? '', say)
      // Somebody else's page, handed over as plain bytes: it is never opened as a page of ours.
      return new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'x-said-type': type.replace(/[^\x20-\x7e]/g, '').slice(0, 200), 'x-said-at': from } })
    }
    if (method === 'GET' && (path === '/look' || path === '/look/picture' || path === '/look/icon')) {
      const at = url.searchParams.get('at') ?? '', ask = (address: string) => bring(me.id, address, say); if (!reach || !/^https?:\/\/[^\s"'<>]{4,2000}$/i.test(at)) throw gone()
      const card = await linked(at, async (address) => { const { bytes, type, at: from } = await ask(address); return { blob: new Blob([bytes]), type, at: from } }); if (path === '/look') return json(handedOn(card), 200, { 'cache-control': 'private, max-age=3600' })
      const got = card[path === '/look/icon' ? 'icon' : 'picture'], picture = got && await ask(got); if (!picture || !/^image\//i.test(picture.type)) throw gone()
      return drawn(picture)
    }
    if (is('POST', '/icon')) {
      if (!isOwner) throw notOwner()
      const stamp = url.searchParams.get('stamp') ?? '', size = url.searchParams.get('size'), bytes = readIcon(size, await bodyOf(request, MOST_ICON)); stands.get(request)!(true)
      if (!bytes || !/^[a-z0-9]{1,24}$/.test(stamp)) throw new No(400, say('That is not an icon.', 'Đây không phải biểu tượng.'))
      await keep.putFile(iconFile(size!), { bytes: bytes as Uint8Array<ArrayBuffer>, type: 'image/png', by: me.id })
      // The last of them: from now on phones ask for this one.
      if (size === SIZES.at(-1)) await inTurn(async () => { box.quietly(() => { box.patch('house', 'house', { icon: stamp }) }); await box.settled() })
      return json({})
    }
    const signed_in = /^\/sessions\/([\w-]{1,40})$/.exec(path)?.[1]
    if (!host && signed_in && method === 'DELETE') { await doors.endSession(me.id, signed_in); return json({}) }
    if (is('GET', '/auto-jobs/status')) {
      if (!isOwner) throw notOwner()
      return json(await autoJobsStatus(), 200, fresh)
    }
    if (is('POST', '/auto-jobs/action')) {
      if (!isOwner) throw notOwner()
      const { kind, target } = await parsed(request)
      if ((kind !== 'enable' && kind !== 'run') || typeof target !== 'string' || !target.trim()) {
        throw new No(400, say('Invalid action.', 'Thao tác không hợp lệ.'))
      }
      const now = Date.now()
      const shopId = parseShopJobTarget(target)
      if (kind === 'enable' && target === 'supply_sheets') {
        await inTurn(async () => {
          const sheets = box.all('supply').filter((one) => one.way === 'link' && Boolean(one.sheetId?.trim()))
          const active = sheets.filter((one) => !one.off)
          const toEnable = active.length > 0 ? active.filter((one) => !comesAlone(one)) : sheets
          for (const one of toEnable) {
            const ask = Math.max(now, (one.reads.at(-1)?.at ?? 0) + 1)
            box.patch('supply', one.id, { off: false, daily: true, ask })
          }
          await box.settled()
        })
        await lists.look()
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target === 'supply_sheets') {
        await inTurn(async () => {
          const links = box.all('supply').filter((one) => one.way === 'link' && !one.off && comesAlone(one))
          for (const one of links) {
            const ask = Math.max(now, (one.reads.at(-1)?.at ?? 0) + 1)
            box.patch('supply', one.id, { ask })
          }
          await box.settled()
        })
        await lists.look()
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'enable' && target === 'haravan_orders') {
        if (!ownDoors?.haravan) throw gone()
        await inTurn(async () => {
          const house = box.one('house', 'house')
          if (!house) return
          const nextPlaces = named(house)
            ? (house.places.includes('haravan') ? house.places : [...house.places, 'haravan'])
            : (house.places.includes('+haravan') ? house.places : [...house.places.filter((p) => p !== '-haravan'), '+haravan'])
          if (house.shut && 'haravan' in house.shut) {
            const { haravan: _drop, ...restShut } = house.shut
            const { shut: _oldShut, ...restHouse } = house
            box.put('house', { ...restHouse, places: nextPlaces, ...(Object.keys(restShut).length ? { shut: restShut } : {}) })
          } else {
            box.patch('house', 'house', { places: nextPlaces })
          }
          await box.settled()
        })
        if (jobs.knows('own-haravan-fetch')) await jobs.now('own-haravan-fetch')
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target === 'haravan_orders') {
        if (!jobs.knows('own-haravan-fetch')) throw gone()
        await jobs.now('own-haravan-fetch')
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target === 'haravan_stalls') {
        await jobs.now('stalls')
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'enable' && shopId) {
        let shouldRun = false
        await inTurn(async () => {
          const house = box.one('house', 'house')
          if (!house) return
          const prev = house.shopJobs?.runs?.[shopId]
          const lastWork = prev?.lastWorkAt ?? (prev && prev.status !== 'error' ? prev.at : undefined)
          shouldRun = prev?.status === 'error' || (lastWork !== undefined && now - lastWork > 26 * 3_600_000)
          box.patch('house', 'house', { shopJobs: patchShopJob(house.shopJobs, shopId, { enabled: true }) })
          await box.settled()
        })
        if (shouldRun && shopId === 'product_facts') await jobs.now('product-facts')
        else if (shouldRun) {
          await inTurn(async () => {
            await runShopJobs(box, SHOP_JOB_HANDLERS, { now: Date.now(), ai: { hasKey: hasVaultModel }, force: [shopId] })
            await box.settled()
          })
        }
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && shopId === 'product_facts') {
        await jobs.now('product-facts')
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && shopId) {
        await inTurn(async () => {
          await runShopJobs(box, SHOP_JOB_HANDLERS, { now: Date.now(), ai: { hasKey: hasVaultModel }, force: [shopId] })
          await box.settled()
        })
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target === 'rival_fetch') {
        if (isZeroEgress(setting)) throw new No(422, say(...NOT_THERE.egress))
        if (box.one('house', 'house')?.rivalFetch?.on === true) {
          await runRivalFetch(box, { force: true, signal: rivalStop.signal, write: (fn) => inTurn(async () => { fn(); await box.settled() }) })
        }
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target === 'rival_search') {
        if (isZeroEgress(setting)) throw new No(422, say(...NOT_THERE.egress))
        const src = searchFromEnv(setting)
        if (!src) throw new No(422, say('No search backend is configured.', 'Máy chủ chưa kết nối công cụ tìm kiếm.'))
        if (box.one('house', 'house')?.rivalSearch?.on === true) {
          await runRivalSearch(box, { source: src, signal: rivalStop.signal, write: (fn) => inTurn(async () => { fn(); await box.settled() }) })
        }
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target === 'backup_copy') {
        if (!copies?.make) throw gone()
        await watch.makeCopy()
        return json(await autoJobsStatus(), 200, fresh)
      }
      if (kind === 'run' && target.startsWith('server_job:')) {
        const jobId = target.slice('server_job:'.length)
        if (!jobs.knows(jobId)) throw gone()
        await jobs.now(jobId)
        return json(await autoJobsStatus(), 200, fresh)
      }
      throw new No(400, say('Unknown automatic job.', 'Không tìm thấy tác vụ tự động này.'))
    }
    const ran = /^\/jobs\/([\w-]{1,160})$/.exec(path)?.[1]
    if (path === '/jobs' || ran) {
      if (!isOwner) throw notOwner()
      if (is('GET', '/jobs')) return json({ jobs: jobs.list() })
      if (!ran || !jobs.knows(ran)) throw gone()
      if (method === 'GET') return json({ lines: await jobs.lines(ran) })
      if (method === 'POST') return json(await jobs.now(ran))
      throw gone()
    }
    if (is('POST', '/reports/now')) {
      if (me.agent) throw gone()
      const { id } = await parsed(request), digest = typeof id === 'string' ? box.one('digest', id) : undefined
      if (!digest || !(isOwner || digest.by === me.id || digest.to.includes(me.id))) throw gone()
      if (!me.email) throw new No(409, say('Add your mail address to your page first.', 'Hãy thêm địa chỉ email vào trang của bạn trước.'))
      if ((await send.rules()).on.email !== true) throw new No(409, say('No mail is joined yet.', 'Chưa kết nối email nào.'))
      const now = Date.now(), built = await patiently(() => { const theirs = viewBox(me.id); return theirs && mailFor(theirs, digest, me.id, now, box) })
      if (!built) throw new No(409, say('There is no figure in it that you may see.', 'Trong đó không có số liệu nào bạn được xem.'))
      // Twice within a minute is one mail.
      await send.add({ once: `digest.${digest.id}.now.${Math.floor(now / 60_000)}.${me.id}`, way: 'email', to: me.email, head: built.head, words: built.words, files: built.files, kind: 'report', about: digest.id, by: me.id, alone: false })
      void jobs.now('send')
      return json({ sent: me.email })
    }
    const parcel = /^\/send\/([\w-]{1,60})$/.exec(path)?.[1]
    if (path === '/send' || parcel) {
      if (!isOwner) throw notOwner()
      const shown = async () => send.list((await post.wires.list()).some((one) => one.wire === 'whatsapp' && one.on))
      if (is('GET', '/send')) return json(await shown())
      if (is('POST', '/send')) { await send.setRules(rulesOf((await parsed(request)).rules ?? {})); await jobs.now('send'); return json(await shown()) }
      const { does } = parcel && method === 'POST' ? await parsed(request) : {}
      if (parcel && does === 'resume') {
        if (me.agent || !await send.resume(parcel)) throw new No(409, say('Review the current queue first.', 'Hãy kiểm tra lại hàng chờ hiện tại.'))
        return json(await shown())
      }
      if (parcel && does === 'try') {
        const to = parcel === 'email' ? me.email : parcel === 'sms' ? (sureOf(box, me.phone ?? '') && `+${sureOf(box, me.phone!)}`) : 'team'
        if (parcel !== 'email' && parcel !== 'sms' && parcel !== 'telegram') throw gone()
        const made = await send.add({ once: `try.${newId()}`, way: parcel, to: to || '', words: say(`This came from ${box.one('house', 'house')!.name}. Sending works.`, `Tin này từ ${box.one('house', 'house')!.name}. Đã gửi được.`), kind: 'try', by: me.id, alone: false, until: Date.now() + 600_000 })
        if ('not' in made) throw new No(422, made.not === 'stopped' ? say('Your own address asked for no more of these.', 'Địa chỉ của bạn đã chọn không nhận nữa.') : say('There is no address of yours to send it to. Put it on your own page first.', 'Chưa có địa chỉ của bạn để gửi. Hãy thêm vào trang của bạn trước.'))
        await jobs.now('send')
        return json(await shown())
      }
      if (!parcel || (does !== 'again' && does !== 'drop') || !(await send.decide(parcel, does))) throw gone()
      await jobs.now('send')
      return json(await shown())
    }
    const thing = /^\/watch\/things\/([\w-]{1,60})$/.exec(path)?.[1]
    if (path === '/watch' || path.startsWith('/watch/')) {
      if (!isOwner) throw notOwner()
      const stand = async () => json(await watch.shown())
      if (is('GET', '/watch')) return stand()
      if (is('POST', '/watch/outside')) {
        const { address: given } = await parsed(request), to = typeof given === 'string' ? given.trim() : '', looked = typedOf(SERVICES.find((one) => one.id === OUTSIDE)!.fields, { address: to }, () => false)
        if (!('typed' in looked)) throw new No(422, say('That is not an address. It begins with https://', 'Đây không phải địa chỉ. Địa chỉ bắt đầu bằng https://'))
        if (isZeroEgress(setting)) throw new No(422, say(...NOT_THERE.egress))
        if (!vault.ready) throw new No(503, say('This server has no key of its own to seal with, so it takes no keys in. Whoever runs it sets SEAL.', 'Máy chủ này chưa có khoá riêng để niêm phong nên chưa nhận khoá nào. Người vận hành cần đặt SEAL.'))
        const said = await watch.answers(to)
        if (said !== true) throw new No(422, say(...NOT_THERE[said]))
        const kept = await vault.put(OUTSIDE, { address: to }, me.id)
        if (!('id' in kept)) throw new No(422, say('That does not look right.', 'Mục này chưa đúng.'))
        await watch.call(Date.now(), true); return stand()
      }
      if (is('DELETE', '/watch/outside')) { await vault.end(OUTSIDE); await watch.forgetOutside(); return stand() }
      if (is('POST', '/watch/try')) {
        // A watcher kept from before, or set in the surroundings, is not called once nothing may leave.
        if (isZeroEgress(setting)) throw new No(422, say(...NOT_THERE.egress))
        if (!(await watch.call(Date.now(), true))) throw gone()
        return stand()
      }
      if (is('POST', '/watch/copy')) { if (!copies?.make) throw gone(); await watch.makeCopy(); return stand() }
      if (is('POST', '/watch/seen')) { const { ids } = await parsed(request); await seenBy(me.id, Array.isArray(ids) ? ids.filter((one): one is string => typeof one === 'string').slice(0, 40) : []); return stand() }
      if (is('POST', '/watch/things')) {
        const { name, every } = await parsed(request), made = await watch.add(typeof name === 'string' ? name : '', Number(every), me.id)
        if (made === 'wrong') throw new No(422, say('Give it a name, and say how often it reports.', 'Hãy đặt tên và chọn bao lâu báo một lần.'))
        if (made === 'much') throw new No(422, say('That is as many as can be watched.', 'Đã đủ số nơi có thể theo dõi.'))
        return stand()
      }
      if (thing && method === 'DELETE') { if (!(await watch.end(thing))) throw gone(); return stand() }
      throw gone()
    }
    if (is('GET', '/services/openrouter/models')) {
      if (!isOwner) throw notOwner()
      if (isZeroEgress(setting)) throw new No(422, say(...NOT_THERE.egress))
      const list = await fetchOpenRouterModels({ fetch: way }).catch(() => [])
      return json({ models: list })
    }
    const service = /^\/services\/([\w-]{1,60})$/.exec(path)?.[1]
    if (path === '/services' || service) {
      if (!isOwner) throw notOwner()
      if (is('GET', '/services')) return json({ ready: vault.ready, all: await vault.list() })
      const called = service && vault.knows(service)
      if (!service || !called) throw gone()
      const told = (words: string) => inTurn(async () => { for (const one of box.all('person')) if (one.access === 'owner' && !one.agent && !one.left && one.id !== me.id) box.put('notice', { id: newId(), to: one.id, by: me.id, at: Date.now(), words }); await box.settled() })
      if (method === 'DELETE') { await vault.end(service); await refreshVaultModel(); await told(say(`${called} is not connected any more.`, `Đã ngắt kết nối ${called}.`)); return json({}) }
      if (method !== 'POST') throw gone()
      // Nothing leaves this install: no key is tried or kept for anything outside it, only its own model's (`ownModelAt`).
      if (isZeroEgress(setting) && service !== OWN_MODEL) throw new No(422, say(...NOT_THERE.egress))
      if (!vault.ready) throw new No(503, say('This server has no key of its own to seal with, so it takes no keys in. Whoever runs it sets SEAL.', 'Máy chủ này chưa có khoá riêng để niêm phong nên chưa nhận khoá nào. Người vận hành cần đặt SEAL.'))
      const { fields } = await parsed(request)
      const there = service === OUTSIDE && isThing(fields) && typeof fields.address === 'string' && fields.address.trim()
        ? await watch.answers(fields.address.trim())
        : service === OWN_MODEL && isThing(fields) ? await ownModelAt(fields.address) : true
      if (there !== true) throw new No(422, say(...NOT_THERE[there]))
      const kept = isThing(fields) ? await vault.put(service, fields, me.id) : { wrong: { field: '', why: 'unknown' as const } }
      if ('wrong' in kept) return json({ why: kept.wrong.why === 'needs' ? say('Something is still missing.', 'Còn thiếu một mục.') : say('That does not look right.', 'Mục này chưa đúng.'), ...kept.wrong.field ? { field: kept.wrong.field } : {} }, 422)
      if ('no' in kept) throw new No(422, say(`${called} does not know this key. Copy it again, all of it.`, `${called} không nhận khoá này. Hãy chép lại đầy đủ.`))
      if ('quiet' in kept) throw new No(502, say(`${called} does not answer just now. Nothing was changed. Try again in a minute.`, `${called} chưa trả lời. Chưa có gì thay đổi. Hãy thử lại sau một phút.`))
      await refreshVaultModel(); await told(say(`${me.name} connected ${called}.`, `${me.name} đã kết nối ${called}.`)); return json(kept)
    }
    if (is('POST', '/inbox/draft')) {
      if (me.agent || me.access === 'guest') throw gone()
      const { threadId } = await parsed(request)
      const thread = typeof threadId === 'string' ? box.one('thread', threadId) : undefined
      if (!thread || !sees(box, me.id, 'thread', thread)) throw gone()
      const house = box.one('house', 'house')
      const canAi = !!atwork && isOutsideAiAllowed(house) && (await atwork.hasModel())
      const complete = canAi
        ? async ({ system, user }: { system: string; user: string }) => {
          const out = await atwork!.answerCustomer(`${system}\n\n${user}`, [], request.signal, true)
          if (!out) throw new Error('no-ai')
          return out
        }
        : undefined
      const draft = await prepareReplyDraft(box, thread, turnsOf(box.all('turn'), thread.id), complete ? { complete } : {})
      // Never return internal audit field over the API.
      const { maskedInput: _masked, ...publicDraft } = draft
      return json(publicDraft)
    }
    if (is('POST', '/inbox/route')) {
      if (me.agent || me.access === 'guest') throw gone()
      const { threadId } = await parsed(request)
      const thread = typeof threadId === 'string' ? box.one('thread', threadId) : undefined
      if (!thread || !sees(box, me.id, 'thread', thread)) throw gone()
      return json({ threadId: thread.id, route: routeThread(turnsOf(box.all('turn'), thread.id)) })
    }
    const wire = /^\/wires\/(whatsapp|web|email|messenger|instagram)$/.exec(path)?.[1] as 'whatsapp' | 'web' | 'email' | 'messenger' | 'instagram' | undefined
    if (path === '/gcal' || path.startsWith('/gcal/')) {
      if (me.agent || me.access === 'guest') throw gone()
      const origin = address?.replace(/\/$/, '') ?? url.origin
      if (is('GET', '/gcal')) return json(await gcal.status(me.id, origin))
      if (is('POST', '/gcal/begin')) { const started = await gcal.begin(me.id, origin); if (!started) throw gone(); return json(started) }
      if (is('POST', '/gcal/sync')) return json(await gcal.syncPerson(me.id, origin))
      if (is('DELETE', '/gcal')) { await gcal.disconnect(me.id, origin); return json({}) }
      throw gone()
    }
    if (path === '/wires' || path === '/wires/ready' || wire) {
      if (!isOwner) throw notOwner()
      if (is('GET', '/wires')) return json(await post.wires.list())
      if (is('POST', '/wires/ready')) return json({ many: await post.wires.fetch(me.id) })
      if (wire && method === 'POST') return json(await post.wires.join(wire, await parsed(request)))
      if (wire && method === 'DELETE') { await post.wires.end(wire); return json({}) }
    }
    if (path === '/marketing/wires' || path === '/marketing/publish' || path === '/marketing/insights') {
      const readMetaKeys = async (channel: 'messenger' | 'instagram') => {
        const raw = await keep.secrets.get(`wire/${channel}`)
        if (!raw) return null
        try {
          const obj = JSON.parse(raw) as Record<string, unknown>
          if (typeof obj?.pageId === 'string' && typeof obj?.key === 'string' && obj.pageId && obj.key) {
            return { pageId: obj.pageId, key: obj.key, secret: String(obj.secret ?? ''), check: String(obj.check ?? '') }
          }
        } catch { /* unreadable secret treated as unconnected */ }
        return null
      }
      if (is('GET', '/marketing/wires')) {
        if (me.access === 'guest') throw gone()
        return json({ facebook: Boolean(await readMetaKeys('messenger')), instagram: Boolean(await readMetaKeys('instagram')) })
      }
      const { publishPitchToOutlet, refreshPitchInsights } = await import('../marketing/publish.ts')
      const body = (await parsed(request).catch(() => ({}))) as Record<string, unknown>
      const pitchId = typeof body.pitchId === 'string' ? body.pitchId : ''
      const outletId = typeof body.outletId === 'string' ? body.outletId : ''
      if (is('POST', '/marketing/publish')) {
        const out = await inTurn(async () => {
          const res = await publishPitchToOutlet({ box, me, pitchId, outletId, getKeys: readMetaKeys, publicBase: address, fetch: way })
          await box.settled()
          return res
        })
        return json(out, out.status)
      }
      if (is('POST', '/marketing/insights')) {
        const out = await inTurn(async () => {
          const res = await refreshPitchInsights({ box, me, pitchId, outletId, getKeys: readMetaKeys, fetch: way })
          await box.settled()
          return res
        })
        return json(out, out.status)
      }
      throw gone()
    }
    const bank = /^\/bank-feeds\/([\w-]{22,40})(\/try)?$/.exec(path)
    if (path === '/bank-feeds' || bank) {
      if (!isOwner) throw notOwner()
      if (is('GET', '/bank-feeds')) return json(banks.list())
      if (hushed()) return unsure()
      if (is('POST', '/bank-feeds')) {
        const { account, kind, key } = await parsed(request), made = await banks.make(String(account ?? ''), kind === 'sepay' ? 'sepay' : 'plain', me.id, typeof key === 'string' ? key : undefined)
        if (made === 'sealed') throw new No(503, say('This server has no key of its own to seal with, so it cannot keep the key of a bank. Set one first.', 'Máy chủ chưa có khóa riêng để niêm phong nên chưa giữ được khóa của ngân hàng. Hãy đặt khóa trước.'))
        if (typeof made === 'string') throw new No(400, made === 'none' ? say('That account is not here.', 'Không có tài khoản này.') : say('That key is too short. It has at least 24 letters and figures.', 'Khóa quá ngắn. Cần ít nhất 24 chữ và số.'))
        return json(made)
      }
      if (bank?.[2] && method === 'POST') { const did = await banks.try(bank[1]!); if (!did) throw gone(); return json(did) }
      if (bank && !bank[2] && method === 'DELETE') { await banks.end(bank[1]!); return json({}) }
    }
    const linked_ = /^\/apps\/([\w-]{1,40})$/.exec(path)?.[1], letIn = /^\/apps\/ask\/([\w-]{43})$/.exec(path)?.[1]
    if (path === '/apps' || linked_ || letIn) {
      if (method !== 'DELETE' && !doors.allows(me.id)) return ownerKeys()
      if (me.agent || me.access === 'guest') throw gone()
      const notHere = () => new No(403, say('Your role does not let you connect an app. An owner can change that.', 'Vai trò của bạn không cho phép kết nối ứng dụng. Chủ có thể thay đổi.'))
      if (letIn) {
        const late = () => new No(410, say('This question is over. Begin again in your app.', 'Yêu cầu này đã hết hạn. Hãy bắt đầu lại trong ứng dụng của bạn.'))
        if (method === 'GET') { const one = apps.ask(letIn, me.id); if (!one) throw late(); if (!apps.may(me.id)) throw notHere(); return json(one, 200, fresh) }
        if (method !== 'POST') throw gone()
        const { yes, reads: only } = await parsed(request), to = await apps.answer(letIn, me.id, yes === true, only !== false)
        if (!to) throw apps.may(me.id) ? late() : notHere()
        return json({ to })
      }
      if (is('GET', '/apps')) return json({ all: apps.list(me.id, isOwner), at: apps.at(request) })
      if (is('POST', '/apps')) {
        const { what, name } = await parsed(request)
        if (!['read', 'lists', 'goods', 'write_specs', 'pages', 'all'].includes(what as string)) throw new No(400, say('Say what the key is for.', 'Hãy cho biết khoá dùng để làm gì.'))
        const made = await apps.make(me.id, what as Exclude<AppFor, 'app'>, typeof name === 'string' ? name : '')
        if (made === 'no') throw notHere()
        if (made === 'many') throw new No(409, say('You have two keys already. End one first.', 'Bạn đã có hai khoá. Hãy huỷ một khoá trước.'))
        return json(made)
      }
      // One person's, or everybody's: only an owner ends what is not their own.
      if (is('DELETE', '/apps')) { const whose = url.searchParams.get('of'), all = whose === 'all' || whose === 'others' ? null : (whose ?? me.id); if (all !== me.id && !isOwner) throw notOwner(); await apps.endAll(all, whose === 'others' ? me.id : undefined); await endApps([]); return json({}) }
      if (linked_ && method === 'DELETE') { if (!(await apps.end(linked_, isOwner ? null : me.id))) throw gone(); await endApps([linked_]); return json({}) }
    }
    const chat = CHAT_WAYS.find((one) => path === `/chats/${one}`)
    if (path === '/chats' || chat) {
      if (me.agent || me.access === 'guest') throw gone()
      if (is('GET', '/chats')) return json(await chats!.list(me.id))
      if (chat && method === 'DELETE') { await chats!.leave(me.id, chat); return json({}) }
      if (chat && method === 'POST') {
        const { id, yes } = await parsed(request), how = await chats!.says(me.id, chat, typeof id === 'string' ? id : '', yes === true)
        if (how === 'done') return json({})
        throw new No(how === 'taken' ? 409 : 410, how === 'taken' ? say('That chat is connected to somebody else.', 'Đoạn chat đó đang được kết nối với người khác.') : say('That took too long. Connect it once more.', 'Đã quá thời gian. Hãy kết nối lại.'))
      }
      if (!is('POST', '/chats')) throw gone()
      const { way: which } = await parsed(request), made = CHAT_WAYS.includes(which as (typeof CHAT_WAYS)[number]) ? await chats!.connect(me.id, which as (typeof CHAT_WAYS)[number]) : { no: 'may' as const }
      if ('to' in made) return json(made)
      throw made.no === 'may' ? new No(403, say('An owner has not switched this on.', 'Chủ chưa bật tính năng này.')) : made.no === 'often' ? new No(429, say('That was often. Try again in an hour.', 'Bạn đã thử nhiều lần. Hãy thử lại sau một giờ.'))
        : made.no === 'other' ? new No(409, say('This bot answers another program already. Make one of its own for here.', 'Bot này đang trả lời một chương trình khác. Hãy tạo bot riêng cho nơi này.')) : new No(422, say('That chat does not answer us. An owner can look under “Outside services”.', 'Dịch vụ chat không trả lời. Chủ có thể xem trong “Dịch vụ bên ngoài”.'))
    }
    if (path === '/masks') {
      if (!isOwner) throw notOwner()
      if (method === 'GET') return json(models.said())
      if (method === 'POST') return json(await models.set(await parsed(request)))
    }
    const key = /^\/keys\/([\w-]{1,40})$/.exec(path)?.[1]
    if (path === '/keys' || key) {
      if (!isOwner) throw notOwner()
      if (is('GET', '/keys')) return json(await doors.keys.list())
      if (key && method === 'DELETE') { await doors.keys.end(key); return json({}) }
      if (is('POST', '/keys')) {
        const { agent, name } = await parsed(request)
        if (typeof agent !== 'string' || !box.one('person', agent)?.agent) throw new No(400, say('A key is for an agent, never for a person.', 'Khoá chỉ dành cho trợ lý, không dành cho người.'))
        return json(await doors.keys.make(agent, typeof name === 'string' ? name.slice(0, 80) : '', me.id))
      }
    }
    const theirs = path.startsWith('/own/') ? undefined : plainly(ownDoors ?? {}, `/api${path}`) ?? behind
    if (theirs) return api(request, `/own/${theirs}/api${path}`, from)
    throw gone()
  }

  /** The shop whose own address was asked. */
  const shopHere = (request: Request) => atHost(box, request.headers.get('host') ?? new URL(request.url).host, address && hostOf(address))
  /** A small drawing that only this house gives, for this shop: whoever sees it at another address knows that it leads here. Never at the
   *  address somebody works at, so that one can not be given away to a shop by mistake. */
  async function stamp(request: Request, name: string): Promise<Response> {
    const none = new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } }), host = request.headers.get('host') ?? new URL(request.url).host
    if (!['GET', 'HEAD'].includes(request.method) || (address && hostOf(address) === host) || (await insider(request))) return none
    return shopsOf(box).some((one) => `${one.id}.svg` === name) ? new Response('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>', { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'cross-origin' } }) : none
  }

  // A cold save may hold the only SQLite writer for a full commit. Let a burst of
  // first screens already at the door finish authentication before starting it
  // or their full snapshots. Never wait inside a turn, or indefinitely.
  let previews = 0
  const afterPreviews = async () => {
    const until = performance.now() + 100
    while (previews && performance.now() < until) await new Promise<void>(done => setTimeout(done, 1))
  }
  // The book of the money takes longest in a large business: begun now, not when the first person opens.
  afterOpening()
  return {
    box, write, ...(clientBrand ? { clientBrand } : {}), shopHere: (request) => !!shopHere(request), used: () => doors.anybody(),
    link: async (person) => (await link(person)).link,
    hasValidOwnerLink: async () => { const owner = ownerOf(box); return !!owner && doors.hasLink(owner.id) },
    async fetch(request, from = '') {
      const { pathname, search } = new URL(request.url)
      try {
        const own = shopHere(request)
        // At an address of its own there is the shop, and what a customer is sent to. Whoever works here has no door there.
        if (own && !BESIDE.test(pathname)) {
          const inner = shopAt(box, pathname); if (inner?.site?.id === own.id && request.method === 'GET') return new Response(null, { status: 302, headers: { location: `${inner.path || '/'}${search}`, 'cache-control': 'no-store' } })
          await bigLists?.near(shopLists(pathname, request.method))
          const said = await shop(request, { site: own, base: '', path: pathname }, from), was = said.status === 404 ? old.open(request, from) : undefined, to = was?.headers.get('location'), at = to ? shopAt(box, to) : undefined
          // Where an old page went to is written for the address of the house.
          if (was && at?.site?.id === own.id) was.headers.set('location', to!.slice(at.base.length) || '/')
          return await remember(request, was ?? said, remembers(box, own), Date.now(), true)
        }
        if (pathname.startsWith('/in/shop/')) return await stamp(request, pathname.slice(9))
        if (pathname === '/goods/specs' && request.method === 'POST') {
          const access = ours(request,false) && await apps.of(request)
          if (access && !doors.allows(access.person)) return ownerKeys()
          if (!access || !access.app.write_specs || !apps.may(access.person) || await stepless(access.person)) return json({why:say('A product suggestion key is required.', 'Cần khoá đề xuất thông số.')},403)
          if (working(access.person)) return json({why:'Try again later.'},429)
          const their = await seatWith(['row'], access.person, true, access.grant); their.me = access.person
          return await postSpecs(their,access.grant,await parsed(request))
        }
        if (pathname === '/api/v1/mcp' || pathname.startsWith('/api/v1/mcp/')) {
          let reqId: string | number | null = null
          if (request.method === 'POST') {
            const raw = await bodyOf(request, 16_000)
            if (raw) {
              try {
                const parsedBody = JSON.parse(new TextDecoder().decode(raw)) as { id?: unknown }
                if (typeof parsedBody?.id === 'string' || typeof parsedBody?.id === 'number' || parsedBody?.id === null) reqId = parsedBody.id
              } catch { /* ignore malformed body */ }
            }
          }
          const msg = say(
            'The old connection address (/api/v1/mcp) was retired after moving to the new app. Open Settings → Connected apps to get the /mcp address and create a new key.',
            'Địa chỉ kết nối cũ (/api/v1/mcp) đã ngưng sau khi chuyển sang bản mới. Mở Cài đặt → Ứng dụng đã kết nối để lấy địa chỉ /mcp và tạo khoá mới.',
          )
          return json({ jsonrpc: '2.0', id: reqId, error: { code: -32001, message: msg }, message: msg, why: msg }, 410, { 'cache-control': 'no-store' })
        }
        if (pathname === '/mcp') return await agents(request, from)
        if (pathname.startsWith('/letin/') || pathname.startsWith('/.well-known/oauth-')) return (await apps.open(request, pathname, from))!
        if (pathname.startsWith('/app/')) { const file = request.method === 'GET' || request.method === 'HEAD' ? await appFile(pathname.slice(5), box, keep, behind) : null; if (file) return file; throw gone() }
        if (pathname === '/h' || pathname.startsWith('/h/')) return await helps.open(request, from)
        if (letters && isAt(news, pathname)) return await letters.open(request, from)
        if (openings && isAt(hiring, pathname)) return await openings(request, from)
        if (pathname.startsWith('/p/')) return await web(request, box, keep, pictures, fonts)
        if (pathname.startsWith('/o/no/')) return await stopPage(request, send, pathname.slice(6), box.one('house', 'house')!, async () => { const said = await bodyOf(request, 4_000); return said ? new TextDecoder().decode(said) : '' })
        if (pathname.startsWith('/o/')) return await remember(request, await outside(request, pathname.slice(3), from), remembers(box))
        if (pathname.startsWith('/t/') || pathname === '/t') return await trade(request, pathname.slice(2), from)
        await bigLists?.near(longLists(pathname))
        if (pathname.startsWith('/v/')) return await genuine.handle(request, pathname.slice(3), from)
        if (pathname.startsWith('/check/')) return await siteCheck.handle(request, pathname.slice(SITE_CHECK_AT.length), from)
        if (pathname === '/k' || pathname.startsWith('/k/')) return await customerPortal.handle(request, pathname.slice(2), from)
        if (pathname.startsWith('/d/')) return await parcelTrack.handle(request, pathname.slice(3), from)
        if (pathname.startsWith('/display/')) return await displays.handle(request, pathname.slice(9), from)
        const there = shopAt(box, pathname)
        if (there) { await bigLists?.near(shopLists(pathname, request.method)); const said = await shop(request, there, from); return await remember(request, (said.status === 404 && old.open(request, from)) || said, remembers(box, there.site)) }
        if (pathname.startsWith('/r/')) return await routes.open(request, pathname.slice(3), from)
        if (pathname.startsWith('/out/')) return await stalls.feed(request, pathname.slice(4), from)
        if (pathname.startsWith('/in/beat/')) { const wait = beating(from); return new Response(null, { status: wait ? 429 : request.method === 'GET' || request.method === 'POST' || request.method === 'HEAD' ? await watch.heard(pathname.slice(9)) ? 204 : 404 : 405, headers: { 'cache-control': 'no-store' } }) }
        if (pathname.startsWith('/in/bank/')) return await banks.door(request, pathname.slice(9), from)
        if (pathname.startsWith('/in/sheet/')) return new Response(null, { status: beating(from) ? 429 : await lists.drop(request, pathname.slice(10), bodyOf), headers: { 'cache-control': 'no-store' } })
        if (pathname.startsWith('/in/hook/')) return beating(from) ? new Response(null, { status: 429, headers: { 'retry-after': '60', 'cache-control': 'no-store' } }) : await hooks.receive(request, pathname.slice(9), bodyOf, sends)
        // What broke in a customer's browser. The answer is always the same: nobody learns here what we made of it.
        if (pathname === '/in/trouble') {
          if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
          if (!ours(request)) return new Response(null, { status: 403 })
          if (troubled(houseAt(from))) return new Response(null, { status: 429, headers: { 'retry-after': '60' } })
          const bytes = await bodyOf(request, 60_000); let said: ReturnType<typeof readTrouble> = null
          try { said = bytes && readTrouble(JSON.parse(new TextDecoder().decode(bytes))) } catch { /* nothing that can be read */ }
          if (said?.all.length) { const { page, all } = said; if (all.some(isOurs)) await foundation.notify(keep, 'trouble', { source: 'visitor' }); await inTurn(async () => { for (const one of all) if (isOurs(one)) noticed(box, 'outside', page, one, undefined, '', Date.now(), { who: houseAt(from), ...(one.times ? { times: one.times, sent: true } : {}) }); await box.settled() }) }
          return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
        }
        // Whether we are awake, for anybody who asks from elsewhere, and nothing else: no name, no reason, no number of ours.
        if (pathname === '/api/gcal/callback') {
          const url = new URL(request.url), code = url.searchParams.get('code') ?? '', state = url.searchParams.get('state') ?? ''
          try { await gcal.comeBack(code, state, address?.replace(/\/$/, '') ?? url.origin, (await insider(request)) ?? '') } catch { return new Response(null, { status: 303, headers: { location: '/#/outside/when?gcal=error' } }) }
          return new Response(null, { status: 303, headers: { location: '/#/outside/when' } })
        }
        if (pathname === '/api/alive') { if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } }); if (asking(from)) return new Response(null, { status: 429, headers: { 'retry-after': '60' } }); const ok = await watch.alive(); return json({ ok }, ok ? 200 : 503, { 'cache-control': 'no-store' }) }
        if (pathname === '/in/telegram') return await chats!.door(request, from, bodyOf)
        if (pathname === '/in/zalo') return await chats!.zalo(request, from, bodyOf)
        if (pathname === '/in/stores') return await stores.report(request, from)
        if (pathname === '/in/stripe') return await stripe.door(request)
        if (pathname.startsWith('/in/')) return await post.mail(request, pathname.slice(4), from)
        if (pathname.startsWith('/api/')) {
          const path = pathname.slice(4)
          if (keep.big && path === '/newest' && request.method === 'GET' && new URLSearchParams(search).get('first') === '1') {
            previews++
            try { return await api(request, path, from) } finally { previews-- }
          }
          if (previews && (path === '/changes' || path === '/boot')) await afterPreviews()
          return await api(request, path, from)
        }
        const on = old.open(request, from); if (on) return await remember(request, on, remembers(box))
        return json({ why: say('There is nothing here.', 'Không có gì ở đây.') }, 404)
      } catch (error) {
        if (error instanceof Shut) return json({ why: error.message }, error.status, error.wait ? { 'retry-after': String(Math.ceil(error.wait / 1000)) } : {})
        if (error instanceof No) return json({ why: error.message }, error.status)
        if (error instanceof EgressBlockedError) return json({ why: say(...NOT_THERE.egress) }, 422)
        if (error instanceof Twice) return json({ why: error.message, again: error.first }, 409)
        if (error instanceof Taken) return json({ why: error.message, taken: error.free }, 409)
        // Whoever asked has gone on to another page: nothing broke, and nobody reads this.
        if (request.signal.aborted) return new Response(null, { status: 499 })
        console.error(error)
        await foundation.notify(keep, 'trouble', { source: 'server' }).catch(() => undefined)
        // The owner hears of it, and never the address: that may be somebody's own link.
        const visitor = /^\/(o|p|r|s|in)\//.test(pathname)
        void inTurn(async () => { noticed(box, visitor ? 'outside' : 'broke', pathname.split('/').slice(0, visitor ? 2 : 3).join('/'), error, visitor ? undefined : say('The server', 'Máy chủ'), '', Date.now(), visitor ? { who: houseAt(from), sent: request.method === 'POST' } : {}); await box.settled() }).catch(() => {})
        return json({ why: say('That went wrong here. It will be tried again.', 'Máy chủ gặp lỗi. Sẽ thử lại.') }, 500)
      }
    },
    // An opening can also have asked for its own figures, including the stock on its shelves.
    get overviewReady() { return figuring.size ? Promise.all([warming, ...figuring.values()]).then(() => {}) : warming },
    async close() { closing = true; rivalStop.abort(); clearTimeout(sendPing); clearTimeout(shortSoon); clearInterval(listsTimer); clearInterval(rivalTimer); clearInterval(rivalSearchTimer); displays.close(); air.stop(); await doors.disposeTickets(); clearInterval(clock); box.dispose(); await accountDesk.close(); for (const one of bridges.values()) await one.stop?.(); await jobs.stop(); await adoption.stop().catch((error) => { console.error('adoption:', error) }); await atwork?.stop(); await routes.stop(); await old.stop(); await helps.stop(); await letters?.stop(); await looking; phones?.stop(); chats?.stop(); await chats?.quiet(); rules.stop(); past.stop(); post.stop(); for (const ear of ears) ear.shut(); await idle(); if (keep.big) forgetSmall(keep.big); await keep.close() },
  }
}
