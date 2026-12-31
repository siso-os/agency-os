// origin: siso build. The business as an app of its own on this device: whether it can be put on the home screen and how, and what this
// device is told while the page is shut. It never asks out of the blue: a browser that was told no is not asked again.
import { useEffect, useSyncExternalStore } from 'react'
import { drawIcon, iconStamp, pictureOf, useNow } from '@siso-blocks/bos'
import { bringAsks } from '../asks-late.ts'
import type { Box } from './box.ts'
import { called } from './called.ts'
import { glyphPicture } from './glyph.tsx'
import { noticeUnread, type House, type Phone } from './model.ts'
import { tabTitle } from './title.ts'
import { keepTyped } from './typed.ts'

/** What its icon is drawn from. */
export const iconOf = (house: House) => ({ ...house, lines: glyphPicture })

interface Offer extends Event { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }
export interface OnDevice {
  /** It runs by itself, from its own icon. */
  app: boolean
  /** The browser offers to put it there with one press. */
  offers: boolean
  kind: 'iphone' | 'android' | 'computer'
  /** It can be told things: `yes` it may be, `ask` it was not asked yet, `no` it was refused, `app` only from the home screen, `never`. */
  told: 'yes' | 'ask' | 'no' | 'app' | 'never'
  /** This device among yours, once it is told things. */
  phone: Phone | null
}
const words = typeof navigator === 'undefined' ? '' : navigator.userAgent, iphone = /iPhone|iPad|iPod/.test(words) || (/Macintosh/.test(words) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)
const alone = () => typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
const may = (): OnDevice['told'] => (typeof Notification === 'undefined' || !('serviceWorker' in navigator) ? (iphone && !alone() ? 'app' : 'never') : Notification.permission === 'granted' ? 'yes' : Notification.permission === 'denied' ? 'no' : 'ask')
let offer: Offer | null = null, now: OnDevice = { app: alone(), offers: false, kind: iphone ? 'iphone' : /Android/.test(words) ? 'android' : 'computer', told: may(), phone: null }
const ears = new Set<() => void>(), set = (part: Partial<OnDevice>) => { now = { ...now, ...part }; for (const one of ears) one() }
if (typeof window !== 'undefined') {
  // Kept for our own button, which stands where you look for it.
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); offer = event as Offer; set({ offers: true }) })
  window.addEventListener('appinstalled', () => { offer = null; set({ offers: false }) })
}
export const useDevice = () => useSyncExternalStore((told) => { ears.add(told); return () => { ears.delete(told) } }, () => now)
/** Puts it on this device's home screen, or among its programs. */
export async function putHere(): Promise<boolean> { const one = offer; if (!one) return false; offer = null; set({ offers: false }); return (await one.prompt()).outcome === 'accepted' }

/** The script that stays awake: the server's, or the file that lies beside a page without one. */
const awake = (box: Box) => navigator.serviceWorker.register(box.source.phones ? '/app/sw.js' : 'sw.js', box.source.phones ? { scope: '/' } : undefined).then(() => navigator.serviceWorker.ready)
/** Registers the offline app-shell service worker unconditionally and asks the browser to keep offline storage durable. */
export async function bootApp(): Promise<void> {
  const tasks: Promise<unknown>[] = []
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof navigator.serviceWorker?.register === 'function') {
    tasks.push(navigator.serviceWorker.register('/app/sw.js', { scope: '/' }).catch(() => undefined))
  }
  if (typeof navigator !== 'undefined' && typeof navigator.storage?.persist === 'function') {
    tasks.push(navigator.storage.persist().catch(() => false))
  }
  await Promise.all(tasks)
}
const same = (a: ArrayBuffer | null, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((one, n) => one === b[n])
async function join(box: Box, made: ServiceWorkerRegistration) {
  const { phones } = box.source, key = Uint8Array.from(atob((await phones!.key()).replaceAll('-', '+').replaceAll('_', '/')), (one) => one.charCodeAt(0))
  let line = await made.pushManager.getSubscription()
  if (line && !same(line.options.applicationServerKey, key)) { await line.unsubscribe(); line = null }
  line ??= await made.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  set({ phone: await phones!.join(line.toJSON()) })
}
/** From now on this device is told what waits. Asked for by a press, never by the page itself. */
export async function tellHere(box: Box): Promise<OnDevice['told']> {
  if (may() === 'ask') await Notification.requestPermission()
  set({ told: may() })
  if (now.told !== 'yes') return now.told
  const made = await awake(box)
  if (box.source.phones) await join(box, made)
  return now.told
}
export async function untellHere(box: Box) { const line = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription(), { phone } = now; set({ phone: null }); await line?.unsubscribe(); if (phone) await box.source.phones?.leave(phone.id) }
export const wantHere = async (box: Box, wants: Partial<Phone['wants']>) => { if (now.phone) set({ phone: await box.source.phones!.want(now.phone.id, wants) }) }
/** One notice, so you see what it is like: from the server, or from this page when it has none. */
export async function showOne(box: Box) {
  if (box.source.phones) { await box.source.phones.try(); return }
  const { lang } = box.one('house', 'house')!, all = (await bringAsks()).asksOf(box, lang), one = all.find((each) => each.yes && !each.yes.opens && each.no && each.by) ?? all[0]
  if (!one) return
  const by = called(box.one('person', one.by)), picture = (await drawIcon(iconOf(box.one('house', 'house')!), 192)).toDataURL()
  await (await awake(box)).showNotification(by ? `${by}: ${one.title}` : one.title, { body: one.line, tag: one.id, icon: picture, data: { id: one.id, href: one.href, here: true }, actions: [{ action: 'yes', title: one.yes?.label ?? '' }, { action: 'no', title: one.no?.label ?? '' }].filter((each) => each.title) } as NotificationOptions)
}

const LINKS: [tag: 'link' | 'meta', by: string, value: string][] = [['link', 'rel', 'manifest'], ['link', 'rel', 'apple-touch-icon'], ['meta', 'name', 'theme-color'], ['meta', 'name', 'apple-mobile-web-app-title'], ['meta', 'name', 'apple-mobile-web-app-capable'], ['meta', 'name', 'apple-mobile-web-app-status-bar-style']]
/** What the head says to a phone, kept as the house is dressed. `ground` is the colour of the frame. */
export function dressApp(house: House, ground: string, served: boolean) {
  const values = [served ? '/app/manifest.webmanifest' : null, served && house.icon ? `/app/icon/180.png?v=${house.icon}` : null, ground, house.name, 'yes', house.frame === 'pale' || house.frame === 'side' ? 'default' : 'black-translucent']
  for (const [n, [tag, by, value]] of LINKS.entries()) {
    const said = values[n], one = document.head.querySelector(`${tag}[${by}="${value}"]`)
    if (!said) continue
    const at = one ?? document.head.appendChild(Object.assign(document.createElement(tag), { [by]: value })), name = tag === 'link' ? 'href' : 'content'
    if (at.getAttribute(name) !== said) at.setAttribute(name, said)
  }
  const viewport = document.head.querySelector('meta[name="viewport"]')
  if (viewport) {
    const content = viewport.getAttribute('content') ?? ''
    if (!/\bviewport-fit\s*=\s*cover\b/i.test(content)) {
      viewport.setAttribute('content', content ? `${content}, viewport-fit=cover` : 'width=device-width, initial-scale=1, viewport-fit=cover')
    }
  } else {
    document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' }))
  }
}
let drawing = ''
/** An owner's page draws the icon again when the logo, the colour or the letter changed, and hands it in. */
export async function keepIcon(box: Box) {
  const house = iconOf(box.one('house', 'house')!), stamp = iconStamp(house)
  if (!box.source.icon || house.icon === stamp || drawing === stamp || house.logo?.rough || box.one('person', box.me)?.access !== 'owner') return
  drawing = stamp
  try {
    await new Promise((done) => { setTimeout(done, 1_500) })
    if (iconStamp(iconOf(box.one('house', 'house')!)) !== stamp) return
    const drawn = []
    for (const size of ['180', '192', '512', 'badge'] as const) drawn.push({ size, picture: await pictureOf(await drawIcon(house, size === 'badge' ? 96 : Number(size), size === 'badge' ? 'badge' : 'icon')) })
    await box.source.icon(stamp, drawn)
  } catch { /* the next page that opens tries again */ } finally { drawing = '' }
}

/** For as long as the workspace stands open: what is pressed on a notice comes in here, and the figure on the icon
 *  is `waits`, what needs this person. */
export function useApp(box: Box, page: string, waits: number) {
  useEffect(keepTyped, [])
  useEffect(() => { void bootApp() }, [])
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const heard = async ({ data }: MessageEvent<{ go?: string; answer?: string; yes?: boolean }>) => {
      if (data?.go) location.hash = data.go
      const one = data?.answer ? (await bringAsks()).asksOf(box, box.one('house', 'house')!.lang).find((each) => each.id === data.answer) : undefined
      if (one) void (data.yes ? one.yes : one.no)?.run()
    }
    navigator.serviceWorker.addEventListener('message', heard)
    // Told before: the server may have forgotten it, or somebody else signed in here since.
    if (may() === 'yes' && box.source.phones) void navigator.serviceWorker.getRegistration('/').then(async (made) => { if (made && await made.pushManager.getSubscription()) await join(box, made) }).catch(() => {})
    return () => navigator.serviceWorker.removeEventListener('message', heard)
  }, [box])
  useEffect(() => { const on = navigator as { setAppBadge?: (many: number) => Promise<void>; clearAppBadge?: () => Promise<void> }; if (now.app || now.phone) void (waits ? on.setAppBadge?.(waits) : on.clearAppBadge?.())?.catch(() => {}) }, [waits])
  const house = box.one('house', 'house'), notes = box.all('notice'), clock = useNow(60_000, notes.some(one => !!one.remindAt)), unread = notes.filter(one => one.to === box.me && noticeUnread(one, clock)).length
  useEffect(() => { document.title = tabTitle(page, house?.name ?? '', unread) }, [page, house, unread])
  // Whoever has it open sees what the notices said.
  useEffect(() => {
    const clear = () => { if (!document.hidden && 'serviceWorker' in navigator) void navigator.serviceWorker.getRegistration('/').then(async (made) => { for (const one of await made?.getNotifications() ?? []) if (one.tag !== 'try') one.close() }).catch(() => {}) }
    clear(); document.addEventListener('visibilitychange', clear)
    return () => document.removeEventListener('visibilitychange', clear)
  }, [])
}
