// origin: siso build. What a chat shows when a client's walk is sent: their name and words in the head of the page, where whoever makes that card looks.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const make = join(import.meta.dirname, '../../showroom/client-site.mjs') // stays with us: the kit goes out without the showroom
const PAGE = '<!doctype html><html lang="en"><head><title>Example</title><script type="module" crossorigin src="./assets/app-1.js"></script><link rel="stylesheet" crossorigin href="./assets/app-1.css"></head><body><div id="root"></div></body></html>'
it.skipIf(!existsSync(make))('a client’s link has a card of its own, on the front page and on the walk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'link-')), built = join(dir, 'built'), card = join(dir, 'lotus'), site = join(dir, 'site')
  try {
    mkdirSync(built); mkdirSync(card); writeFileSync(join(built, 'workspace.html'), PAGE); writeFileSync(join(built, 'app.webmanifest'), '{}')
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

it.skipIf(!existsSync(make))('a first visitor sees whose page it is at once, before a program or a stylesheet has come', () => {
  const dir = mkdtempSync(join(tmpdir(), 'opens-')), built = join(dir, 'built'), card = join(dir, 'lotus'), site = join(dir, 'site'), run = (to = site) => spawnSync(process.execPath, [make, built, card, to], { encoding: 'utf8' })
  try {
    mkdirSync(built); mkdirSync(card); writeFileSync(join(built, 'workspace.html'), PAGE); writeFileSync(join(built, 'app.webmanifest'), '{}'); writeFileSync(join(card, 'card.json'), JSON.stringify({ house: { name: 'Sen', lang: 'vi' } }))
    expect(run().status).toBe(0); const text = readFileSync(join(site, 'workspace.html'), 'utf8'), body = text.slice(text.indexOf('<body>'))
    expect(body).toMatch(/^<body><div id="opens"[^>]*>.*<b>Sen<\/b><p>Đang mở…<\/p>/s)
    // Nothing in the page holds its first picture back, and all of it is asked for together.
    expect(text).not.toMatch(/<link rel="stylesheet"|<script[^>]* src=/); expect(text).toContain('<link rel="modulepreload" crossorigin href="./assets/app-1.js">'); expect(text).toContain('<link rel="preload" as="style" crossorigin href="./assets/app-1.css">')
    // Only a folder of this very build keeps for a year: what was not there yet must not stay away as long.
    const kept = (to: string) => readFileSync(join(to, '_headers'), 'utf8').split('\n').filter((one, n, all) => /immutable/.test(all[n + 1] ?? '')); expect(kept(site)).toEqual([])
    writeFileSync(join(built, 'workspace.html'), PAGE.replaceAll('./assets/', './assets/m1/')); expect(run(join(dir, 'own')).status).toBe(0); expect(kept(join(dir, 'own'))).toEqual(['/assets/m1/*'])
    expect(readFileSync(join(site, '_redirects'), 'utf8')).toBe('/ /workspace.html?for=lotus&walk 302\n')
    // A page that could never start is not handed over.
    writeFileSync(join(built, 'workspace.html'), '<html><head><title>x</title></head><body></body></html>'); expect(run(join(dir, 'never')).status).toBe(1)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

it.skipIf(!existsSync(make))('a walk that speaks has more recordings than there are addresses for films, and its one film still goes out in parts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'said-')), built = join(dir, 'built'), card = join(dir, 'lotus'), site = join(dir, 'site')
  try {
    for (const one of [built, join(card, 'voice'), join(card, 'help')]) mkdirSync(one, { recursive: true })
    writeFileSync(join(built, 'workspace.html'), PAGE); writeFileSync(join(built, 'app.webmanifest'), '{}')
    writeFileSync(join(card, 'card.json'), JSON.stringify({ house: { name: 'Sen', lang: 'vi' }, voice: 'voice' })); writeFileSync(join(card, 'help/home.mp4'), 'film')
    for (let n = 0; n < 120; n++) writeFileSync(join(card, `voice/${n}.m4a`), 'said')
    const run = spawnSync(process.execPath, [make, built, card, site], { encoding: 'utf8' }); expect(run.stderr).toBe('')
    expect(JSON.parse(readFileSync(join(site, '_routes.json'), 'utf8')).include).toEqual(['/for/lotus/help/home.mp4']); expect(existsSync(join(site, 'for/lotus/voice/119.m4a'))).toBe(true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
