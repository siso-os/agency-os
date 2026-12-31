// Use the existing recipient-only inbox so an unanswered question reaches an owner across devices.
// Store only the submitted question, never a document id, candidate, count or surrounding record.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { isOwner, works } from '../base/line.ts'
import { newId } from '../base/model.ts'

const PREFIX = 'handbook-'
export function rememberMiss(box: Box, question: string) {
  const me = box.one('person', box.me)
  const words = question.trim().replace(/\s+/g, ' ').slice(0, 180)
  if (!words || !me || !works(me) || box.still) return
  box.quietly(() => {
    for (const owner of box.all('person').filter(isOwner)) {
      box.put('notice', { id: PREFIX + newId(), by: me.id, to: owner.id, words, at: Date.now() })
    }
  })
}

export function missingQuestions(box: Box) {
  if (!isOwner(box.one('person', box.me))) return []
  const unique = new Set<string>()
  return box.all('notice').filter(one => one.to === box.me && one.id.startsWith(PREFIX))
    .sort((a, b) => b.at - a.at).filter(one => {
      const key = fold(one.words)
      if (unique.has(key)) return false
      unique.add(key)
      return true
    }).slice(0, 10)
}
