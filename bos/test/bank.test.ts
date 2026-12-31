// The bank's contract: every component in docs/bank.json is exported, marked `// uihub: siso:bos-<id>`, ships a demo
// for EVERY edge case (bos/src/core/types.ts EDGE_CASES), and draws each one in Vietnamese and English with no
// missing word (no raw key, no {placeholder}), and the two languages really differ. Drawing them all: bank-1 to bank-3.
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { placeholders } from '@siso-blocks/ui'
import * as bos from '../src/index.ts'
import { BANK, DEMOS } from '../src/bank.ts'
import { BOS_MESSAGES } from '../src/core/i18n.ts'
import { BANK_JOBS } from '../src/core/types.ts'

const REPO = `${resolve(__dirname, '../..')}/`
const KEYS = Object.keys(BOS_MESSAGES.vi)
describe('the bank', () => {
  it('has at least 30 components across every job', () => {
    expect(BANK.length).toBeGreaterThanOrEqual(30)
    for (const job of BANK_JOBS) expect(BANK.some((entry) => entry.job === job), job).toBe(true)
    expect(new Set(BANK.map((entry) => entry.id)).size).toBe(BANK.length)
  })

  it('brings only the words of what is on the page', () => {
    const whole = (readdirSync(`${REPO}bos/src`, { recursive: true }) as string[]).filter((one) => /\.tsx?$/.test(one) && one !== 'index.ts' && !one.startsWith('core/i18n') && readFileSync(`${REPO}bos/src/${one}`, 'utf8').split('\n').some((line) => /^import (?!type ).*i18n\.ts'/.test(line)))
    expect(whole).toEqual([])
  })

  it('pairs every entry with an export, a demo and a uihub mark', () => {
    for (const entry of BANK) {
      expect(typeof (bos as Record<string, unknown>)[entry.name], entry.name).toBe('function')
      expect(DEMOS[entry.id], entry.id).toBeDefined()
      expect(DEMOS[entry.id]!.Component).toBe((bos as Record<string, unknown>)[entry.name])
      const main = entry.files.find((file) => file.endsWith('.tsx'))!
      expect(readFileSync(`${REPO}${main}`, 'utf8').split('\n')[0], main).toMatch(new RegExp(`^// uihub: \\w+:bos-${entry.id}$`))
    }
    expect(Object.keys(DEMOS).sort()).toEqual(BANK.map((entry) => entry.id).sort())
  })

  it('has the same words and placeholders in Vietnamese and English', () => {
    expect(Object.keys(BOS_MESSAGES.en).sort()).toEqual([...KEYS].sort())
    for (const key of KEYS) {
      const viMessage = BOS_MESSAGES.vi[key as keyof typeof BOS_MESSAGES.vi]
      const enMessage = BOS_MESSAGES.en[key as keyof typeof BOS_MESSAGES.en]
      expect(placeholders(enMessage), key).toEqual(placeholders(viMessage))
    }
  })
})
