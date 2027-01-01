// A private quick-note draft owns one id for its entire life, including a refused first write.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { paper } from './capture-core.ts'
import { makeDoc } from './pages.ts'

export { paper }

export function draft(box: Box) {
  const id = newId(), owner = box.me
  let cleared: string | undefined
  let sent: string | undefined, expected: ReturnType<typeof paper> | undefined
  return {
    id,
    get started() { return sent !== undefined },
    save(text: string) {
      if (sent === undefined && !text.trim()) return
      if (box.me !== owner || box.still) throw new Error('Access changed')
      const doc = box.one('doc', id)
      if (doc && (doc.only?.length !== 1 || doc.only[0] !== owner || doc.bin)) throw new Error('Access changed')
      if (doc && sent === text && expected && doc.title === expected.title && doc.body === expected.body) return
      const next = paper(text)
      if (doc) box.patch('doc', id, { ...next, at: Date.now() })
      else makeDoc(box, { id, only: [owner], icon: 'FileText:action', capture: { kind: 'type', status: 'done' }, ...next })
      if (!text.trim() && sent?.trim()) cleared = sent
      if (text.trim()) cleared = undefined
      expected = next
      sent = text
    },
    get canRestore() { return cleared !== undefined },
    restore() {
      if (cleared === undefined || sent === undefined || box.me !== owner || box.still || !this.matches(sent)) return
      this.save(cleared)
    },
    matches(text: string) {
      const doc = box.one('doc', id)
      if (!doc || doc.bin || doc.only?.length !== 1 || doc.only[0] !== owner) return false
      return text === sent && !!expected && doc.title === expected.title &&
        (doc.body === expected.body || JSON.stringify(doc.body) === JSON.stringify(expected.body))
    },
  }
}
