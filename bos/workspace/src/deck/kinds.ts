// origin: own build. The kinds of data Friday cards keeps (`deck`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

export interface DeckRecord {
  id: string
  title: string
  helper?: string
  rule?: string
  by: string
  at: number
}

export const deck = defineModuleKinds({
  id: 'deck',
  page: { group: 'team' },
  kinds: {
    deck: kind<DeckRecord>(null, { href: (item) => to('deck', item), name: (one) => one.title }),
  },
})
