// origin: siso build. One board, two sides: what is kept (each thing drawn under its own key) and the scene on the screen. `keep` says
// what this person did, `take` shows what others did. Neither answers the other: a thing both sides have in the same version is
// left alone, so nothing goes round and round.
import type { Box } from '../base/box.ts'
import { inOrder, type Thing } from './shapes.ts'

export interface Scene {
  /** Everything on the screen, thrown away or not. */
  things: () => readonly Thing[]
  /** What this person has in hand right now: it is not changed under them. */
  held: () => Set<string>
  /** Two versions of the same things made one (Excalidraw's `reconcileElements`). */
  mix: (here: readonly Thing[], came: Thing[]) => Thing[]
  show: (things: Thing[]) => void
}
const mark = (one: Pick<Thing, 'version' | 'versionNonce'>) => `${one.version} ${one.versionNonce}`
/** Pressed and not drawn yet, or words not written yet. */
const nothing = (one: Thing) => (one.points ? one.points.length < 2 : one.type === 'text' ? !one.text : !one.width && !one.height)

export class Sync {
  /** Every thing in the version both sides last agreed on. */
  private agreed = new Map<string, string>()
  private read: unknown = null
  /** Something came for what this person has in hand; it waits until they let go. */
  waits = false
  private box: Box
  private id: string
  private scene: Scene
  constructor(box: Box, id: string, scene: Scene) {
    this.box = box; this.id = id; this.scene = scene
    for (const one of this.kept()) this.agreed.set(one.id, mark(one))
  }
  private kept() { return inOrder(this.box.one('board', this.id)?.drawn ?? {}) }

  /** Shows what others did. */
  take(): boolean {
    const drawn = this.box.one('board', this.id)?.drawn
    if (!drawn || (drawn === this.read && !this.waits)) return false
    const here = this.scene.things(), mine = new Map(here.map((one) => [one.id, one])), held = this.scene.held(), came: Thing[] = []
    let news = false; this.waits = false
    const later = (one: Thing) => { this.waits = true; came.push(one) }
    for (const one of this.kept()) {
      const own = mine.get(one.id)
      if (own && mark(own) === mark(one)) { came.push(own); this.agreed.set(one.id, mark(one)) }
      else if (own && held.has(one.id)) later(own)
      // Thrown away here while somebody else went on with it: it stays, in a version above both.
      else if (own?.isDeleted && this.agreed.get(one.id) !== mark(one)) { came.push({ ...structuredClone(one), version: Math.max(own.version, one.version) + 1 }); this.agreed.set(one.id, mark(one)); news = true }
      // The engine changes its things in place, so it is given its own.
      else { came.push(structuredClone(one)); this.agreed.set(one.id, mark(one)); news = true }
    }
    for (const [id, was] of this.agreed) {
      if (id in drawn) continue
      const own = mine.get(id)
      if (own && !own.isDeleted && held.has(id)) { later(own); continue }
      this.agreed.delete(id)
      // Thrown away by somebody else, unless this person has changed it since: then it stays, and is kept again.
      if (own && !own.isDeleted && mark(own) === was) { came.push({ ...own, isDeleted: true, version: own.version + 1 }); news = true }
    }
    this.read = drawn
    if (news) this.scene.show(this.scene.mix(here, came))
    return news
  }

  /** Keeps what this person did. What was thrown away has no key any more. */
  keep(): boolean {
    const board = this.box.one('board', this.id)
    if (!board) return false
    const drawn = { ...board.drawn }; let many = 0
    for (const one of this.scene.things()) {
      const at = drawn[one.id] as unknown as Thing | undefined
      if (one.isDeleted) { if (at) { delete drawn[one.id]; this.agreed.delete(one.id); many++ } continue }
      const now = mark(one)
      if (this.agreed.get(one.id) === now || (at && mark(at) === now) || nothing(one)) continue
      drawn[one.id] = structuredClone(one) as unknown as Record<string, unknown>; this.agreed.set(one.id, now); many++
    }
    if (!many) return false
    const at = Date.now(), me = this.box.me
    this.read = drawn
    // The board has its own undo, so none of this is the step that the workspace takes back.
    this.box.quietly(() => this.box.patch('board', this.id, { drawn, at, by: me, hands: { ...board.hands, [me]: at } }))
    return true
  }
}
