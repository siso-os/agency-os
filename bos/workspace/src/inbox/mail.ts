// origin: siso build. What a wire read, put into the workspace: whose talk it belongs to, how far a message got, who has another number
// now. The same knock twice changes nothing, and it does not matter which of two comes first.
import { codeIn, touchOf } from '../came/route.ts'
import { cameAgain } from '../came/touch.ts'
import type { Box } from '../base/box.ts'
import { wake } from '../cover/agent.ts'
import { talkFor, whoseNew, type Clue } from '../cover/whose.ts'
import { hearSigns } from '../care/acts.ts'
import { newId, type Kept, type Lang, type Thread, type Turn, type Wire } from '../base/model.ts'
import { samePhone, shown } from '../base/phones.ts'
import { answeredEarly } from './later.ts'
import { rowFor } from './threads.ts'
import { normalizeSubject } from '../wires/email.ts'
import type { Attached, Mail, Sender } from '../wires/wire.ts'

const RUNGS = ['sending', 'sent', 'delivered', 'read']
/** Only ever forward. What was delivered has not failed, and what has failed stays so until it is sent again. */
export function forward(was: Turn['state'], next: string): boolean {
  if (!was || was === 'failed') return false
  return next === 'failed' ? was === 'sending' || was === 'sent' : RUNGS.includes(next) && RUNGS.indexOf(next) > RUNGS.indexOf(was)
}
/** Our name for something of theirs: always the same one, and short enough for the address of a file. */
export async function named(wire: Wire, id: string): Promise<string> { return `${wire[0]}${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].slice(0, 16).map((one) => one.toString(16).padStart(2, '0')).join('')}` }

/** Every talk of theirs on this wire, the one they wrote in last first. */
export function talksWith(box: Pick<Box, 'all'>, wire: Wire, who: Sender): Thread[] {
  const all = box.all('thread').filter((one) => one.wire === wire).sort((a, z) => (z.heard ?? z.at) - (a.heard ?? a.at)), named = all.filter((one) => !!who.user && one.who.user === who.user)
  if (wire === 'email') {
    const addr = who.handle?.trim().toLowerCase()
    return addr ? all.filter((one) => one.who.handle?.trim().toLowerCase() === addr) : []
  }
  // On our website anybody types any number: it opens nothing that others said.
  return wire === 'web' ? named : all.filter((one) => named.includes(one) || (!(named.length && one.who.user) && !!who.phone && !!one.who.phone && samePhone(one.who.phone, who.phone)))
}
export const threadOf = (box: Pick<Box, 'all'>, wire: Wire, who: Sender): Thread | undefined => talksWith(box, wire, who)[0]
const bare = (words: string) => words.trim().toLowerCase().normalize('NFC').replace(/[.!\s]+$/, '')
const STOP = new Set(['stop', 'unsubscribe', 'huỷ', 'hủy', 'huy', 'dừng', 'ngừng']), AGAIN = new Set(['start', 'bắt đầu'])

/** They wrote: it is our turn, whatever heap it was in. */
export function heardFrom(box: Box, thread: Thread, turn: Turn) {
  // Somebody who was put away is heard and wakes nobody. Since when they wait is kept, for the day they are let back.
  if (thread.unwanted) { box.put('thread', { ...thread, since: thread.since ?? turn.at, heard: Math.max(thread.heard ?? 0, turn.at), at: Math.max(thread.at, turn.at), ...(STOP.has(bare(turn.words)) ? { stop: turn.at } : {}) }); return }
  const { until, putAsideBy: _by, returnedByReply: _back, stop, ...rest } = thread, said = bare(turn.words), end = STOP.has(said) ? turn.at : AGAIN.has(said) ? undefined : stop
  hearSigns(box, thread, turn)
  answeredEarly(box, thread, turn.at)
  box.put('thread', { ...rest, ...(thread.state === 'later' && until && until > turn.at ? { returnedByReply: turn.at } : {}), state: 'open', since: thread.since ?? turn.at, heard: Math.max(thread.heard ?? 0, turn.at), at: Math.max(thread.at, turn.at), ...(end ? { stop: end } : {}) })
}
const ENDS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'video/mp4': 'mp4', 'application/pdf': 'pdf' }
const KINDS: Record<string, [string, string]> = { image: ['Picture', 'Ảnh'], audio: ['Voice note', 'Tin nhắn thoại'], video: ['Film', 'Phim'] }
export const HEAP = 'from-customers'

export interface Wanted { id: string; file: Attached }
/** Gives the files that still have to be fetched. Everything of one knock is one step. */
export async function arrive(box: Box, wire: Wire, mail: Omit<Mail, 'answer'>, lang: Lang): Promise<Wanted[]> {
  const wanted: Wanted[] = [], names = new Map(await Promise.all((mail.came ?? []).map(async (one) => [one.id, await named(wire, one.id)] as const))), now = Date.now(), vi = lang === 'vi'
  const byWire = (id: string | undefined) => (id ? box.all('turn').find((one) => one.from === id) : undefined)
  box.quietly(() => {
    for (const { was, now: next } of mail.moved ?? []) {
      const theirs = talksWith(box, wire, was), other = talksWith(box, wire, next).some((one) => !theirs.some((each) => each.id === one.id))
      for (const thread of other ? [] : theirs) box.patch('thread', thread.id, { who: { ...thread.who, ...next, name: thread.who.name === shown(thread.who.phone) ? shown(next.phone) || thread.who.name : thread.who.name } })
    }
    for (const one of [...(mail.came ?? [])].sort((a, z) => a.at - z.at)) {
      const id = names.get(one.id)!, at = Math.min(one.at, now)
      if (box.one('turn', id)) continue
      const { name, ...who } = one.who, known = one.unsure ? undefined : rowFor(box, { phone: who.phone, email: who.handle?.includes('@') ? who.handle : undefined }), clue: Clue = { wire, to: one.link, line: one.number, words: one.words }
      const isUnsureThread = (thId: string) => box.all('turn').some((t) => t.thread === thId && t.unsure)
      // Email threads match strictly by In-Reply-To -> References -> normalized subject with the same sender.
      // When DMARC failed (`unsure`), never join the thread of a known customer; keep it in a thread of its own.
      let matchedEmail: Thread | undefined
      if (wire === 'email' && !one.unsure) {
        const refIds = [...(one.to ? [one.to] : []), ...(one.refs ?? [])]
        for (const ref of refIds) {
          const hitTurn = byWire(ref)
          if (hitTurn) { const th = box.one('thread', hitTurn.thread); if (th?.wire === 'email' && !isUnsureThread(th.id)) { matchedEmail = th; break } }
          const hitThread = box.all('thread').find((th) => th.wire === 'email' && th.refs?.includes(ref) && !isUnsureThread(th.id))
          if (hitThread) { matchedEmail = hitThread; break }
        }
        if (!matchedEmail && one.subject) {
          const norm = normalizeSubject(one.subject)
          if (norm) matchedEmail = talksWith(box, 'email', one.who).find((th) => th.subject && normalizeSubject(th.subject) === norm && !isUnsureThread(th.id))
        }
      }
      // At the wire each number of ours is a talk of its own for them.
      const candidates = wire === 'email' ? (matchedEmail ? [matchedEmail] : []) : talksWith(box, wire, one.who).filter((each) => each.line === one.line)
      const { had, desk } = talkFor(box, candidates, clue)
      const nextRefs = wire === 'email' ? [...new Set([...(had?.refs ?? []), ...(one.refs ?? []), one.id])].slice(-20) : undefined
      // From now on both of their names lead here, and a name they chose takes the place of a bare number or generic placeholder.
      const nextName = name || (had && who.phone && !had.who.phone ? shown(who.phone) : '')
      const canReplaceName = !!had && (had.who.name === shown(had.who.phone) || had.who.name === had.who.handle || had.who.name === 'Khách' || had.who.name === 'Visitor')
      const thread: Thread = had ? { ...had, ...(desk ? { desk } : {}), ...(one.subject && !had.subject ? { subject: one.subject } : {}), ...(nextRefs ? { refs: nextRefs } : {}), who: { ...who, ...had.who, ...(who.phone && !had.who.phone ? { phone: who.phone } : {}), ...(who.user && had.who.user !== who.user ? { user: who.user } : {}), ...(nextName && canReplaceName ? { name: nextName } : {}) } }
        : { id: newId(), wire, who: { ...who, name: name || (who.handle ? (wire === 'email' ? who.handle : `@${who.handle}`) : shown(who.phone)) || (vi ? 'Khách' : 'Visitor') }, state: 'open' as const, read: {}, at, made: now, ...((id) => (id ? { desk: id } : {}))(desk ?? whoseNew(box, clue, { row: known?.id, phone: who.phone })), ...(one.line ? { line: one.line } : {}), ...(known ? { row: known.id } : {}), ...(one.subject ? { subject: one.subject } : {}), ...(nextRefs ? { refs: nextRefs } : {}) }
      // Whoever was put away stays so when they begin another talk.
      const no = had || known ? undefined : talksWith(box, wire, one.who).find((each) => each.unwanted)?.unwanted
      const link = had ? undefined : codeIn(one.words, box.all('route')), touch = link ? touchOf(link, at) : one.touch
      const files = (one.files ?? []).map((file, n): string => {
        const own = `${id}-${n}`, kind = KINDS[file.type.split('/')[0]!]
        if (!box.one('folder', HEAP)) box.put('folder', { id: HEAP, name: vi ? 'Khách gửi' : 'From customers', parent: null, tone: 'info' })
        const kept: Kept = { id: own, name: file.name ?? `${kind ? kind[vi ? 1 : 0] : vi ? 'Tệp' : 'File'} ${thread.who.name}${ENDS[file.type] ? `.${ENDS[file.type]}` : ''}`, folder: HEAP, type: file.type, size: 0, by: '', at }
        box.put('file', kept); wanted.push({ id: own, file })
        return own
      }), to = byWire(one.to)?.id
      const safeHtml = one.html && one.html.length <= 24_000 ? one.html : undefined
      const turn: Turn = { id, thread: thread.id, way: 'in', by: '', at, words: one.words.slice(0, 8_000), from: one.id, ...(files.length ? { files } : {}), ...(to ? { to } : {}), ...(one.place ? { place: one.place } : {}), ...(one.card ? { card: one.card } : {}), ...(one.quoted ? { quoted: one.quoted.slice(0, 8_000) } : {}), ...(safeHtml ? { html: safeHtml, ...(one.remoteImages ? { remoteImages: one.remoteImages } : {}) } : {}), ...(one.auto ? { auto: true } : {}), ...(one.unsure ? { unsure: true } : {}) }
      const quiet: Thread = no ? { ...thread, unwanted: no, state: 'done' } : thread, tagged = touch ? { ...quiet, came: cameAgain(quiet.came, touch)! } : quiet
      // Auto-replies and bounces are kept in the thread for visibility, never reopening a closed thread or waking agents.
      if (one.auto && had) { box.put('thread', { ...tagged, at: Math.max(tagged.at, turn.at) }); box.put('turn', turn) }
      else { heardFrom(box, tagged, turn); box.put('turn', turn) }
    }
    for (const one of mail.marks ?? []) { const turn = byWire(one.on); if (turn && (turn.mark ?? '') !== one.mark) box.patch('turn', turn.id, { mark: one.mark || undefined }) }
    for (const one of mail.became ?? []) {
      const turn = box.one('turn', one.key) ?? byWire(one.id)
      if (turn?.way === 'out' && forward(turn.state, one.state)) box.patch('turn', turn.id, { state: one.state, from: one.id, ...(one.state === 'failed' ? { error: one.error || '131000' } : {}) })
    }
  })
  // Whoever wrote to an account an agent has now does not wait for a minute to pass (never wake on auto-replies, bounces, or unverified DMARC-fail mail).
  if (mail.came?.some((one) => !one.auto && !one.unsure)) wake(box, now)
  return wanted
}
