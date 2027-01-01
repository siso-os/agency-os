// origin: siso build. What a chat shows when a client's walk is sent: their name and words in the head of the page, where whoever makes that card looks.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const make = join(import.meta.dirname, '../../showroom/client-site.mjs') // stays with us: the kit goes out without the showroom
it.skipIf(!existsSync(make))('a client’s link has a card of its own, on the front page and on the walk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'link-')), built = join(dir, 'built'), card = join(dir, 'lotus'), site = join(dir, 'site')
  try {
    mkdirSync(built); mkdirSync(card); writeFileSync(join(built, 'workspace.html'), '<!doctype html><html lang="en"><head><title>Example</title></head></html>'); writeFileSync(join(built, 'app.webmanifest'), '{}')
    writeFileSync(join(card, 'card.json'), JSON.stringify({ house: { name: 'Sen & "Gốm"', lang: 'vi' } }))
    const run = spawnSync(process.execPath, [make, built, card, site, '--at=https://lotus.example/'], { encoding: 'utf8' }); expect(run.stderr).toBe('')
    for (const page of ['index.html', 'workspace.html']) {
      const text = readFileSync(join(site, page), 'utf8')
      expect(text).toContain('<meta property="og:title" content="Sen &#38; &#34;Gốm&#34; · Đi một vòng bản mới">'); expect(text).toContain('<meta property="og:url" content="https://lotus.example/">')
      // No picture of theirs, so none is promised; and nothing of the example is left in it.
      expect(text).not.toContain('og:image'); expect(text).not.toContain('Example'); expect(text).toContain('noindex')
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
