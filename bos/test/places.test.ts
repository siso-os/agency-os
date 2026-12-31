// The installer and the list of parts read the pages from the source; what they read has to be the menu itself, however a module is kept.
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { placesIn } from '../bin/places.mjs'
import { modulesFor } from '../workspace/src/all.tsx'
import { ownBlocks } from '../workspace/src/own/find.ts'

const SRC = fileURLToPath(new URL('../workspace/src', import.meta.url)), read: { id: string; en: string; vi: string; aside: boolean }[] = placesIn(SRC)

describe('the pages, read from the source', () => {
  it('are the menu: every one, in its order, with its words in both languages', () => {
    for (const [lang, word] of [['en', 'en'], ['vi', 'vi']] as const) {
      const own = new Set(ownBlocks(lang).map((one) => one.id)), menu = modulesFor(lang).filter((one) => !own.has(one.id))
      expect(read.map((one) => [one.id, one[word], one.aside])).toEqual(menu.map((one) => [one.id, one.label, one.aside === true]))
    }
  })
})
