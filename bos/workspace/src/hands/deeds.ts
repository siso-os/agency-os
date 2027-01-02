// origin: siso build. What becomes of what an agent asks for. The tool runs on a copy of the box; what it changed there is weighed
// (may.ts), and is then laid on the real one, kept until somebody says yes, or refused. Whoever looks later sees before and after, and
// one press takes it all back.
import { dayIn, fromWall, HOUR, MINUTE, wallOf, zoneOf } from '../calendar/times.ts'
import { isHeld, mayGoOn } from '../agents/hold.ts'
import { sha256 } from '../print/letters.ts'
import { missingApprover, needsYes } from '../yes/gate.ts'
import { Box } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { newId, type Amend, type Bill, type Change, type Deed, type Doc, type Duty, type Job, type Kept, type Kind, type Message, type Past, type Person, type Remark, type Room, type Screen } from '../base/model.ts'
import { carriesNoAi, changeTouchesNoAi, noAiInChain, seenBy } from '../base/seen.ts'
import { seesDraft } from '../rota/who.ts'
import { firstSays, likeOne, named } from '../proof/twice.ts'
import { takeBack } from './answer.ts'
import { forThem } from './speaks.ts'
import { MANY, leashOf, weigh } from './may.ts'
import { fitsHour, reverseChanges, HOURLY, inHour, isBlown, refused } from './fuse.ts'
import { figures, forPeople, onlyGoods, parted } from './goods.ts'
import { addressOf, saysNo, Wrong } from './names.ts'
import { readFor } from '../agents/proof.ts'
import { overSum } from '../agents/trust.ts'
import { worthOf } from '../chat/worth.ts'
import { REACH, TOOLS, settingsInput, type Tool } from './tools.ts'
import { trial, type Sight } from './trial.ts'
import type { App } from '../apps/names.ts'
import { catalogueRead } from '../masks/products.ts'
import { accountsIn, without } from '../masks/accounts.ts'
import { DEPUTY_ASSISTANT_TOOLS, isDeputyAssistant, isDeputyUndoPrincipal } from './deputy-ops.ts'
import { DEPUTY_AI_UNDO_MS } from './own-ai-policy.ts'

export type { Sight } from './trial.ts'

/** What somebody may see. A room of two is theirs, a page for some is theirs, news is for its reader, and an agent reads its own deeds. A server gives its own. */
const inRoom = (box: Box, me: string, id: string) => { const room = box.one('room', id); return !!room && ((room.kind === 'room' && !room.closed) || room.people.includes(me)) }
export const usually: Sight = (box, me, of, item) => { const one = item as { id: string; room?: string; to?: string; by?: string }, houseMay = box.one('house', 'house')?.agentMay; return of === 'room' ? inRoom(box, me, one.id) : of === 'message' ? inRoom(box, me, one.room!) : of === 'notice' ? one.to === me : of === 'deed' ? one.by === me : of === 'bill' ? leashOf(box.one('person', me), 'money', houseMay) !== 'never' : of === 'thread' || of === 'turn' ? leashOf(box.one('person', me), 'customers', houseMay) !== 'never' : of === 'wage' ? false : of === 'duty' ? !!(item as Duty).told || seesDraft(box, me, item as Duty) : seenBy((kind, id) => box.one(kind, id), me, of, item) }
/** Closed at every AI door (both agents and /mcp app tokens): pages marked "không cho AI đọc", their child chain, versions, proposals, remarks, deeds, messages carrying them, and attached files. */
const aiSights = new WeakMap<Sight, Sight>()
const aiSight = (sees: Sight): Sight => {
  let wrapped = aiSights.get(sees)
  if (!wrapped) {
    wrapped = (box, me, of, item) => {
      const one = <K extends Kind>(kind: K, id: string | null | undefined) => box.one(kind, id)
      if (of === 'doc' && noAiInChain(one, item as Doc)) return false
      if (of === 'past' && noAiInChain(one, box.one('doc', (item as Past).doc))) return false
      if (of === 'amend' && noAiInChain(one, box.one('doc', (item as Amend).doc))) return false
      if (of === 'remark' && (item as Remark).on.of === 'doc' && noAiInChain(one, box.one('doc', (item as Remark).on.id))) return false
      if (of === 'file') {
        const ref = (item as Kept).of
        if (ref?.startsWith('doc/') && noAiInChain(one, box.one('doc', ref.slice(4)))) return false
      }
      if (of === 'message' && carriesNoAi(one, (item as Message).carries)) return false
      if (of === 'deed' && (item as Deed).changes.some((ch) => changeTouchesNoAi(one, ch))) return false
      return sees(box, me, of, item)
    }
    aiSights.set(sees, wrapped)
  }
  return wrapped
}
const aiBlocked = (box: Box, changes: Change[]) => {
  const one = <K extends Kind>(kind: K, id: string | null | undefined) => box.one(kind, id)
  return changes.some((ch) => {
    // Allow creating a fresh page marked noAi (matching writes.doc), unless it sits under an existing noAi ancestor.
    if (ch.of === 'doc' && !ch.was && (ch.now as Doc | null)?.noAi) {
      return noAiInChain(one, one('doc', (ch.now as Doc).parent))
    }
    return changeTouchesNoAi(one, ch)
  })
}

/** Checked by its own shape, so a wrong word is answered and never lost. */
type Shape = Tool['takes']
const near = (word: string, names: string[]) => names.find((one) => one.startsWith(word.slice(0, 3))) ?? names.find((one) => one.includes(word) || word.includes(one))
export function amiss(shape: Shape, given: unknown, at = ''): string | null {
  const types = shape.type === undefined ? [] : [shape.type].flat(), is = Array.isArray(given) ? 'array' : given === null ? 'null' : typeof given, name = at || 'What was sent'
  if (types.length && !types.includes(is)) return `${name} should be ${types.join(' or ')}, not ${is}.`
  if (shape.enum && !shape.enum.includes(given)) return `${name} is one of ${shape.enum.join(', ')}.`
  if (is === 'array' && shape.items) for (const [n, one] of (given as unknown[]).entries()) { const wrong = amiss(shape.items, one, `${at}[${n + 1}]`); if (wrong) return wrong }
  if (is === 'object' && shape.properties) {
    const names = Object.keys(shape.properties), said = Object.keys(given as object), stray = shape.additionalProperties === false ? said.find((one) => !names.includes(one)) : undefined, short = shape.required?.find((one) => (given as Record<string, unknown>)[one] === undefined)
    if (stray) { const meant = near(stray, names); return `${at ? `${at} has` : 'There is'} no “${stray}”.${meant ? ` Did you mean “${meant}”?` : ''} It takes ${names.join(', ')}.` }
    if (short) return `${at ? `${at} needs` : 'Say'} “${short}”${shape.properties[short]?.description ? `: ${shape.properties[short].description}` : '.'}`
    for (const key of said) { const wrong = shape.properties[key] && (given as Record<string, unknown>)[key] !== undefined ? amiss(shape.properties[key], (given as Record<string, unknown>)[key], at ? `${at}.${key}` : key) : null; if (wrong) return wrong }
  }
  return null
}

export interface Told { text: string; wrong?: boolean; deed?: string }
/** The tools as an agent sees them. `undo` is about its own deeds, so it is not in a trial. */
export const UNDO: Tool = { name: 'undo', about: 'Take back what you did: one deed, or all since a time today. What people changed since stays. Money, stock and what they agreed to wait for a yes.', writes: true, takes: { type: 'object', additionalProperties: false, properties: { deed: { type: 'string', description: 'deed/…, as you were told.' }, since: { type: 'string', description: '14:00' } } }, run: () => '' }
export const ALL: Tool[] = [...TOOLS, UNDO]
const KEPT = 60 * 86_400_000
type Attribution = Pick<Deed, 'job' | 'run' | 'step' | 'lease'>
/** Accept the worker's lease only for a current job of this agent. Workflow coordinates
 * come from the job created by the rule, never from the tool's arguments. */
function workingOn(box: Box, who: string, work: unknown): Job | undefined | false {
  let job: Job | undefined, lease: unknown
  if (work !== undefined) {
    if (!work || typeof work !== 'object' || !('job' in work) || typeof work.job !== 'string') return false
    job = box.one('job', work.job)
    if (!job || job.agent !== who || job.state !== 'running') return false
    if (('run' in work && work.run !== job.workflow?.run) || ('step' in work && work.step !== job.workflow?.step)) return false
    lease = 'lease' in work ? work.lease : undefined
  } else {
    const running = box.all('job').filter(one => one.agent === who && one.state === 'running')
    if (running.length > 1) return false
    job = running[0]
    if (!job) return
  }
  if (job.held && !isHeld(job, Date.now())) return false
  return lease === job.held?.turn ? job : false
}

function opened(box: Box, job: Job, what: unknown) {
  const [of, id] = typeof what === 'string' ? addressOf(what) ?? [] : []
  if (of && id && !(of === 'job' && id === job.id)) readFor(box, job, `${of}/${id}`)
}

const hourStop = (box: Box): Told => ({ wrong: true, text: box.one('house', 'house')?.lang === 'vi'
  ? 'Đã vượt giới hạn trong một giờ cho loại việc này. Hãy chờ hoặc nhờ người xử lý.'
  : 'That exceeds the hourly limit for this kind of work. Wait or ask a person.' })
export function act(box: Box, who: string, name: string, input: unknown, sees: Sight = usually, /** Somebody's own app: it works as them, and may do no more than was said for it. */ app?: App, work?: unknown): Told {
  const person = box.one('person', who), agent = app && person ? { ...person, may: app.may, off: undefined } : person, tool = ALL.find((one) => one.name === name), given = Object.fromEntries(Object.entries((input ?? {}) as Record<string, unknown>).filter(([, one]) => one !== null))
  const no = (text: string): Told => ({ text, wrong: true })
  if (!agent || (!agent.agent && !app)) return no('Only an agent of this business may come in here.')
  if (agent.off || box.one('house', 'house')?.still) return no(agent.off ? `${agent.name} is switched off. A person can switch it on again.` : 'Every agent has been told to stand still. A person can let them go on.')
  if (!tool) return no(`There is no “${name}”. There are ${ALL.map((one) => one.name).join(', ')}.`)
  // Refused again and again, it is on the wrong way: it stops, and says so, before it asks for more.
  if (tool.writes && isBlown(box, agent, app?.id)) return no(app ? `${refused(box, agent, app.id)} things you asked for were refused one after the other, so you have stopped. Tell ${agent.name}, and try again in an hour.` : `${refused(box, agent)} things you asked for were refused one after the other, so you have stopped. An owner can let you go on. Until then you can read, and finish nothing.`)
  if (name === 'remove' && (!Array.isArray(given.what) || !given.what.length || given.what.some(one => typeof one !== 'string' || !/^[^/\s]+\/\S+/.test(one)))) {
    return no(box.one('house', 'house')?.lang === 'vi' ? 'Chọn rõ từng mục cần xoá.' : 'Choose each item to remove.')
  }
  const wrong = amiss(tool.takes, given)
  if (wrong) return no(wrong)
  if (app?.reads && tool.writes) return no(`${app.name} was let in to read only. ${agent.name} can let it in again and allow changes.`)
  if (app?.goods && tool.writes && name !== 'put_rows' && name !== 'undo') return no('This key changes product rows only.')
  if (name === 'account') {
    const id = String(given.job).replace(/^job\//, ''), job = box.one('job', id)
    if (app || !box.source.accountReport || !job || job.agent !== who || !agent.agent || agent.left ||
      typeof given.account !== 'string' || mayGoOn(job, typeof given.turn === 'string' ? given.turn : undefined, Date.now()) ||
      Object.keys(given).some(key => !['account', 'job', 'turn', 'dry_run'].includes(key))) return no('Unavailable')
    if (given.dry_run === true) return { text: 'The keeper must approve one unread count.' }
    const text = box.source.accountReport(id, given.account)
    return text === 'Unavailable' ? no(text) : { text }
  }
  const job = app || name === 'report' || (!tool.writes && name !== 'open') ? undefined : workingOn(box, who, work)
  if (job === false) return no('Supply the running job and its current lease in work.')
  const deputyDirectTool = !app && DEPUTY_ASSISTANT_TOOLS.has(name)
  if (deputyDirectTool && !isDeputyAssistant(box, who, job)) return no(box.one('house', 'house')?.lang === 'vi' ? 'Chỉ trợ lý của phó giám đốc mới dùng được công cụ này.' : 'Only the deputy assistant may use this tool.')
  const attribution: Attribution = job ? {
    job: job.id,
    ...(job.workflow ? { run: job.workflow.run, step: job.workflow.step } : {}),
    ...(job.held?.id ? { lease: job.held.id } : {}),
  } : {}
  /** Its own deeds: those of its person, or of another app of theirs, are not. */
  const mine = (one: Deed) => one.by === who && one.app?.id === app?.id
  if (tool === UNDO) return undo(box, agent, given, mine, attribution, app)
  const once = typeof given.once === 'string' && given.once ? given.once : undefined, had = once ? box.all('deed').find((one) => mine(one) && one.once === once) : undefined
  const { once: _once, why: _why, ...rest } = given, raw = once ? JSON.stringify([name, Object.entries(rest).sort(([a], [z]) => (a < z ? -1 : 1))]) : undefined
  const asked = name === 'set_up' && raw ? sha256(raw) : raw
  if (had && had.job !== job?.id) return no('That action belongs to another job.')
  if (had?.asked && had.asked !== asked && had.asked !== raw) return no(`“${once}” is the name of something else you did: ${had.told} (deed/${had.id}). Nothing was done now. Give this one a name of its own.`)
  if (had) return { text: `Done before, under that name: ${had.told}`, deed: had.id }
  // A business it has set up waits for a yes: it goes on with it meanwhile.
  const proposal = name === 'set_up' && given.settings !== undefined
  if (proposal && (app || leashOf(agent, 'setup', box.one('house', 'house')?.agentMay) === 'never')) return no('This helper cannot propose business settings.')
  if (proposal) {
    // A server seat has only a filtered copy. Submit the input, never a plan
    // inferred from that copy. The owner gets the private review on the deed.
    let file
    try { file = settingsInput(given) } catch (error) { if (error instanceof Wrong) return no(error.message); throw error }
    if (given.dry_run === true) return { text: 'The settings file is valid. Only an owner can review changes.' }
    const at = Date.now()
    if (inHour(box, who, undefined, at) >= (agent.hourly ?? HOURLY)) return hourStop(box)
    const deed: Deed = { id: newId(), by: who, at, tool: name, state: 'asks', to: 'owner', changes: [], told: 'Business settings', settingsRequest: { file }, ...attribution, ...(once ? { once, asked } : {}) }
    if (!box.source.rules) {
      const { on, step } = trial(box, who)
      try { deed.settingsRequest!.report = tool.run(on, given); deed.changes = step() }
      catch (error) { if (!(error instanceof Wrong)) throw error; deed.settingsRequest!.report = error.message }
    }
    box.quietly(() => box.put('deed', deed))
    return { text: 'The settings request waits for the owner.', ...(!box.source.rules ? { deed: deed.id } : {}) }
  }
  const aiSees = aiSight(sees)
  const waits = name === 'report' ? undefined : box.all('deed').findLast((one) => mine(one) && one.job === job?.id && one.lease === job?.held?.id && one.state === 'asks' && one.tool === 'set_up' && one.to !== 'owner'), joined = waits && tool.writes ? join(box, agent, waits, tool, given, aiSees) : undefined
  if (joined && 'text' in joined) return joined
  // An app looks through things without any account number in them, so what it finds tells it nothing of one.
  const hidden = app && !tool.writes ? accountsIn(box) : undefined, { on, step } = trial(box, who, aiSees, app && agent, hidden && ((of, item) => without(of, item, hidden)))
  if (app?.goods && !tool.writes) return catalogueRead(on, name, given)
  let told: string
  try { told = joined?.told ?? on.together(() => tool.run(on, given)) } catch (error) { if (!saysNo(error)) throw error; return (waits && !tool.writes && ahead(box, who, waits, tool, given, aiSees)) || no(joined?.not ?? error.message) }
  if (app && name === 'look') told += `\n\nYou work as ${agent.name}, who let ${app.name} in. What you write stands under their name, with yours beside it, and what has to wait waits for their yes.`
  const wrote = joined?.changes ?? step(), kept = app?.goods && tool.writes ? onlyGoods(box, wrote) : undefined, all = kept?.changes ?? wrote
  if (kept?.no) return no(kept.no)
  if (aiBlocked(box, all)) return no(box.one('house', 'house')?.lang === 'vi' ? 'Trang này không cho AI đọc.' : 'This page is closed to AI.')
  if (kept?.left.length) told += `\nLeft as a person typed it: ${kept.left.join('; ')}.`
  if (given.dry_run === true) return { text: `Nothing was done, this only says what it would be. ${all.length} changes.\n${told}` }
  const made = app ? all.map((one) => ((one.of === 'message' || one.of === 'remark') && !one.was && one.now ? { ...one, now: { ...(one.now as Message), app: app.name } } : one)) : all, changes = once ? named(box, made, `${who}${app ? `/${app.id}` : ''}/${once}`) : made
  if (!tool.writes || !changes.length) { if (job && name === 'open') opened(box, job, given.what); return { text: told } }
  const blocked = missingApprover(box, who, changes)
  if (blocked) return no(blocked)
  const first = once ? undefined : likeOne(box, changes)
  if (first) return no(`${firstSays(box, first, 'en')} Nothing was done now. If it is another one, ask again and give it a name of its own in “once”.`)
  const now = Date.now(), houseMay = app ? undefined : box.one('house', 'house')?.agentMay, { leash: free, reaches, many } = weigh(agent, changes, houseMay), sums = free === 'alone' ? figures(box, changes) : [], held = free === 'alone' && !!needsYes(box, who, changes), theirs = free === 'alone' && !!app && forThem(name, changes, who), large = free === 'asks' && overSum(agent, reaches, worthOf(box, changes)), postLinkDirectTool = (name === 'record_post_links' || name === 'undo_post_link') && free !== 'never', leash = deputyDirectTool || postLinkDirectTool ? 'alone' : held || sums.length || theirs ? 'asks' : large ? 'owner' : free, what = reaches.map((one) => REACH[one]).join(', nor ')
  if (leash === 'never') return no(`You may not ${what}. Nothing was done. Ask a person to do it, or to let you.`)
  // A screen nobody asked to see first is not put before everybody: whoever runs the place opens it. What waits for a yes has been looked at by then.
  const shut = leash === 'alone' ? changes.flatMap((one) => (one.of === 'screen' && !one.was && one.now ? [(one.now = { ...(one.now as Screen), draft: true }) as Screen] : [])) : []
  if (shut.length) told += `\nOnly the owners see ${shut.map((one) => one.name).join(', ')} until one of them opens it to the others. They are asked on their first page.`
  // Lost in a loop, an agent is stopped by its own numbers long before anybody looks.
  if (inHour(box, who, app?.id, now) >= (agent.hourly ?? HOURLY)) return no('That is more than one agent does in an hour. Wait, or ask a person.')
  if (!postLinkDirectTool && !fitsHour(box, agent, changes, app?.id, now)) return hourStop(box)
  // How a job goes is written in the job itself, and is nothing to take back.
  if (name === 'report' && !app) { box.take(changes); return { text: told } }
  const deed: Deed = { id: newId(), by: who, at: now, tool: name, state: leash === 'alone' ? 'done' : 'asks', changes, told, ...(leash === 'owner' ? { to: 'owner' as const } : {}), ...(app ? { app: { id: app.id, name: app.name } } : {}), ...(typeof given.why === 'string' && given.why ? { why: given.why } : {}), ...attribution, ...(once ? { once, asked: asked! } : {}), ...(name === 'set_up' && typeof given.called === 'string' && given.called.trim() ? { called: given.called.trim().slice(0, 60) } : {}) }
  const keep = () => { for (const old of box.all('deed')) if (mine(old) && old.at < now - KEPT && !(old.gates && old.state === 'asks')) box.drop('deed', old.id); box.put('deed', deed) }
  if (leash === 'alone') box.take(changes, (laid) => { deed.changes = laid; keep() }); else box.quietly(keep)
  return leash !== 'alone' ? { text: `This waits for somebody to say yes (deed/${deed.id}), because ${held ? 'the owners have written down that this needs a yes first' : sums.length ? `${sums.join(', ')} of a product is never changed without a person` : theirs ? `it says something in the name of ${agent.name}, and nobody does that for them` : many ? `it is ${changes.length} things in one go, more than ${MANY}` : `you may not ${what} on your own${leash === 'owner' ? ', and only an owner says yes to it' : ''}`}. It is not done yet. They have it before them with a yes and a no, so do not ask for that again: ${name === 'set_up' ? 'go on with it (what you make with its tables, rows or screens joins it, under the same yes)' : 'go on with something else'}, and look again later.\nIt will be:\n${told}`, deed: deed.id } : { text: `${told}\n(deed/${deed.id})`, deed: deed.id }
}

/** What waits for a yes, laid down in a copy, and what is done there after it. */
function after(box: Box, who: string, waits: Deed, sees: Sight) { const { on, step } = trial(box, who, sees); on.take(waits.changes); return { on, step, base: new Map(step().map((one) => [`${one.of}/${one.item}`, one])) } }
/** Something that is asked about what waits: it reads as it will be. */
function ahead(box: Box, who: string, waits: Deed, tool: Tool, given: Record<string, unknown>, sees: Sight): Told | undefined {
  try { return { text: `As it will be, once deed/${waits.id} has its yes:\n${tool.run(after(box, who, waits, sees).on, given)}` } } catch (error) { if (saysNo(error)) return undefined; throw error }
}
/** What it does with something of the business that waits joins that business, under the same yes. Whatever else it does goes its own way. */
function join(box: Box, agent: Person, waits: Deed, tool: Tool, given: Record<string, unknown>, sees: Sight): Told | { told?: string; changes?: Change[]; /** Why it could not, with what waits in place. */ not?: string } | undefined {
  const { on, step, base } = after(box, agent.id, waits, sees), made = new Set([...base.values()].flatMap((one) => (one.was ? [] : [one.item]))); let told: string
  try { told = on.together(() => tool.run(on, given)) } catch (error) { if (saysNo(error)) return { not: error.message }; throw error }
  const all = step(), left = new Set(all.map((one) => `${one.of}/${one.item}`)), more = all.filter((one) => { const had = base.get(`${one.of}/${one.item}`); return !had || JSON.stringify(had.now) !== JSON.stringify(one.now) }), names = (some: unknown) => (JSON.stringify(some)?.match(/[\w-]{8,}/g) ?? []).some((id) => made.has(id)), touches = names(given) || [...base.keys()].some((key) => !left.has(key)) || more.some((one) => base.has(`${one.of}/${one.item}`) || names(one.now))
  if (!touches) return undefined
  // Words about it are said at once, where people are already, with all that waits under them to look through and answer.
  const spoken = tool.name === 'say' ? before(box, on, waits, more, base) : undefined; if (spoken) return { told, changes: spoken }
  if (!fitsHour(box, agent, all, waits.app?.id, Date.now(), { replacing: waits.id })) return hourStop(box)
  // Money and days are settled when it stands, not before.
  const { leash } = weigh(agent, more, box.one('house', 'house')?.agentMay); if (leash === 'never' || more.some((one) => !JOINS.has(one.of))) return { text: `That is about something that waits for a yes (deed/${waits.id}). Do it when that has been said. Until then you can change the tables, rows, pages, checklists and screens in it, and say in a room or to a person how it goes.`, wrong: true }
  box.quietly(() => { box.put('deed', { ...waits, changes: all, told: `${waits.told}\n${told}` }) })
  return { text: `${told}\nIt joined what waits for a yes (deed/${waits.id}), and will be there with the rest of it.`, deed: waits.id }
}
/** What is said while it waits: in a room that is there, what is not there yet by its name only, and with the deed under it. */
function before(box: Box, on: Box, waits: Deed, more: Change[], base: Map<string, Change>): Change[] | undefined {
  const there = (of: Kind, id: string) => !!box.one(of, id), plainly = (words: string) => words.replace(/@\[(\w+):([^\]]+)\]/g, (all, of: Kind, id: string) => (there(of, id) ? all : nameOf(on)(of, id)))
  // A talk of two that begins with these words is new, and so not one of the rooms that wait.
  if (more.some(({ of, item, now }) => (of === 'message' ? base.has(`room/${(now as Message).room}`) : of === 'room' ? base.has(`room/${item}`) || (now as Room).kind === 'room' : of !== 'notice'))) return undefined
  return more.map((one) => { if (one.of !== 'message') return one; const now = one.now as Message; return { ...one, now: { ...now, words: plainly(now.words), carries: now.carries && there(now.carries.of as Kind, now.carries.id) ? now.carries : { of: 'deed', id: waits.id } } } })
}
const JOINS = new Set<Kind>(['house', 'table', 'row', 'room', 'list', 'doc', 'folder', 'board', 'panel', 'card', 'goal', 'digest', 'alarm', 'screen', 'part', 'site', 'offer', 'rule'])

/** A time of today on the clock of the business, wherever the machine stands. */
const today = (box: Box, hours: number, minutes: number) => { const zone = zoneOf(box) || Intl.DateTimeFormat().resolvedOptions().timeZone; return fromWall(wallOf(dayIn(Date.now(), zone)) + hours * HOUR + minutes * MINUTE, zone) }
function undo(box: Box, agent: Person, given: Record<string, unknown>, mine: (one: Deed) => boolean, attribution: Attribution, app?: App): Told {
  const clock = /^(\d{1,2}):(\d{2})$/.exec(String(given.since ?? '')), from = clock ? today(box, Number(clock[1]), Number(clock[2])) : null, id = String(given.deed ?? '').replace(/^deed\//, ''), now = Date.now()
  if (!clock && !id) return { text: 'Say which deed, or since when, as 14:00.', wrong: true }
  const some = box.all('deed').filter((one) => mine(one) && one.state === 'done' && !one.undoes && (from === null ? one.id === id : one.at >= from)).reverse().sort((a, z) => z.at - a.at)
  if (!some.length) return { text: from === null ? `There is no deed/${id} of yours that still stands.` : 'You have done nothing since then.', wrong: true }
  // Taking back is work like any other, and is counted like it.
  const room = (agent.hourly ?? HOURLY) - inHour(box, agent.id, app?.id, now)
  if (room <= 0) return { text: 'That is more than one agent does in an hour. Wait, or ask a person.', wrong: true }
  const asked = new Set(box.all('deed').flatMap((one) => (one.state === 'asks' ? one.undoes ?? [] : []))), theirs: Deed[] = []
  const reversing = some.slice(0, room).filter(one => !asked.has(one.id)).flatMap(one => reverseChanges(one.changes))
  if (!fitsHour(box, agent, reversing, app?.id, now)) return hourStop(box)
  const lines = some.slice(0, room).map((one) => {
    if (asked.has(one.id)) return `deed/${one.id}: asked for already, and it waits for a yes`
    const deputyUndo = isDeputyUndoPrincipal(box, agent.id, one)
    if (deputyUndo && now - one.at > DEPUTY_AI_UNDO_MS) return `deed/${one.id}: ${box.one('house', 'house')?.lang === 'vi' ? 'đã quá thời hạn 7 ngày để hoàn tác' : 'the 7-day undo window has passed'}`
    if (forPeople(box, one) && !deputyUndo) { theirs.push(one); return `deed/${one.id}: not taken back yet` }
    return `deed/${one.id}: ${{ back: 'taken back', some: 'taken back, except what somebody has changed or added since', moved: 'left: somebody has changed it or added to it since' }[takeBack(box, one, agent.id, app?.id)]}`
  })
  if (some.length > room) lines.push(`${some.length - room} older ones were left: that is more than one agent does in an hour.`)
  const deeds = theirs.filter((one) => parted(box, one).free.length), deed: Deed | null = deeds.length ? { id: newId(), by: agent.id, at: now, tool: 'undo', state: 'asks', ...attribution, changes: once(deeds.flatMap((one) => parted(box, one).free.map((each) => ({ ...each, id: newId(), was: each.now, now: each.was }) as Change).reverse())), told: `Take back: ${deeds.map((one) => one.told.split('\n')[0]).join('; ')}`, undoes: deeds.map((one) => one.id), ...(app ? { app: { id: app.id, name: app.name } } : {}), ...(typeof given.why === 'string' && given.why ? { why: given.why } : {}) } : null
  if (deed) { box.quietly(() => { box.put('deed', deed) }); lines.push(`What a person said yes to, and what has a price, a cost or stock in it, is theirs to take back. That waits for somebody to say yes (deed/${deed.id}): it is not done yet, and they have it before them, so do not ask for it again.`) }
  return { text: lines.join('\n'), ...(deed ? { deed: deed.id } : {}) }
}
/** A thing that two deeds changed is one change here: from how it is to how it was before the older one. */
const once = (some: Change[]) => [...some.reduce((heap, one) => { const key = `${one.of}/${one.item}`, had = heap.get(key); heap.set(key, had ? { ...had, now: one.now } : one); return heap }, new Map<string, Change>()).values()]
