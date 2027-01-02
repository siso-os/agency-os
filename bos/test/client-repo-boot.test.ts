// @vitest-environment node
// origin: siso build. Layer-3 client repository boot loader (`CLIENT_REPO`): live HTTP route & brand metadata,
// plus fail-closed planted faults (tampered digest/contract/import, corrupt manifests, symlinks, traversal).
import { createHash, generateKeyPairSync } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildExtension } from '../../packs/build.mjs'
import { ClientRepoError, loadClientRepo } from '../workspace/src/server/client-repo.ts'
import { openServer } from '../workspace/src/server/start.ts'

const undo: (() => Promise<void> | void)[] = []
afterEach(async () => {
  delete process.env.CLIENT_REPO
  delete process.env.OWN_BUNDLES
  for (const fn of undo.splice(0).reverse()) await fn()
})

const KEY = `ed25519:${generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64')}`

function scratch(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  undo.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function makeClientRepo(overrides: {
  slug?: string
  timezone?: string
  locale?: string
  theme?: Record<string, unknown>
  copy?: Record<string, Record<string, string>>
  agency?: Record<string, unknown>
  ownSource?: string
} = {}) {
  const root = scratch('client-repo-boot-')
  const slug = overrides.slug ?? 'north-atelier'
  mkdirSync(join(root, 'brand'), { recursive: true })
  mkdirSync(join(root, 'own'), { recursive: true })

  const agency = {
    schema: 'harbour.agency/1',
    version: '2.4.0',
    ring: 2,
    channel: 'stable',
    packs: ['chat', 'orders'],
    release_url: 'https://releases.example.com/agency-os',
    public_key: KEY,
    ...overrides.agency,
  }
  const brand = {
    $schema: './brand.schema.json',
    slug,
    timezone: overrides.timezone ?? 'Europe/London',
    locale: overrides.locale ?? 'en-GB',
    theme: overrides.theme ?? { style: 'paper', look: '#0a7d5a', second: '#f2b705', corners: 'round' },
    copy: overrides.copy ?? { 'home.welcome': { en: 'Welcome to North Atelier', vi: 'Chào mừng tới North Atelier' } },
  }
  writeFileSync(join(root, 'agency.json'), `${JSON.stringify(agency, null, 2)}\n`)
  writeFileSync(join(root, 'brand', 'brand.json'), `${JSON.stringify(brand, null, 2)}\n`)
  writeFileSync(
    join(root, 'own', 'index.ts'),
    overrides.ownSource ?? `import { defineExtension } from '@agency-os/sdk'

export default defineExtension({
  contract: 1,
  id: '${slug}',
  version: '0.2.0',
  name: { en: 'North Atelier' },
  routes: [{
    method: 'GET',
    path: '/catalog/ping',
    handle: (_request, { house, caller }) => Response.json({ ok: true, slug: '${slug}', house: house.name, caller: caller.id }),
  }],
  tools: [{
    name: 'client_note',
    about: 'Returns the client greeting note for agents.',
    input: { properties: { topic: { type: 'string' } }, required: ['topic'] },
    run: ({ topic }) => ({ slug: '${slug}', topic }),
  }],
})
`,
  )
  return { root, slug, agency, brand }
}

async function listen(open: Awaited<ReturnType<typeof openServer>>) {
  const server = createServer(open.node)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  undo.push(() => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections() }))
  const { port } = server.address() as AddressInfo
  return `http://127.0.0.1:${port}`
}

describe('Layer-3 client repository boot loader (CLIENT_REPO)', () => {
  it('boots from CLIENT_REPO, serves the compiled SDK route over real HTTP, and exposes live brand metadata', async () => {
    const { root, slug } = makeClientRepo()
    await buildExtension(join(root, 'own', 'index.ts'), join(root, 'bundles'))
    const data = scratch('client-repo-data-')

    const open = await openServer({ data, clientRepo: root, demo: true })
    undo.push(() => open.os.close())

    expect(open.clientBrand).toEqual({
      slug,
      timezone: 'Europe/London',
      locale: 'en-GB',
      theme: { style: 'paper', look: '#0a7d5a', second: '#f2b705', corners: 'round' },
      copy: { 'home.welcome': { en: 'Welcome to North Atelier', vi: 'Chào mừng tới North Atelier' } },
    })
    expect(open.os.clientBrand).toEqual(open.clientBrand)
    expect(open.os.box.one('house', 'house')).toMatchObject({
      zone: 'Europe/London',
      lang: 'en',
      look: '#0a7d5a',
      second: '#f2b705',
      corners: 'round',
    })

    const baseUrl = await listen(open)
    const helloRes = await fetch(`${baseUrl}/api/hello`)
    expect(helloRes.status).toBe(200)
    const hello = await helloRes.json() as { clientBrand?: typeof open.clientBrand; house: { look: string; lang: string } }
    expect(hello.clientBrand).toEqual(open.clientBrand)
    expect(hello.house.look).toBe('#0a7d5a')

    const extRes = await fetch(`${baseUrl}/api/ext/${slug}/catalog/ping`)
    expect(extRes.status).toBe(200)
    expect(await extRes.json()).toMatchObject({ ok: true, slug, caller: 'me' })
  })

  it('reads CLIENT_REPO from environment variable and leaves default unset boot unchanged', async () => {
    const dataPlain = scratch('plain-data-')
    const plain = await openServer({ data: dataPlain, demo: true })
    undo.push(() => plain.os.close())
    expect(plain.clientBrand).toBeUndefined()
    const plainHello = await (await plain.os.fetch(new Request('http://127.0.0.1/api/hello'))).json() as Record<string, unknown>
    expect(plainHello.clientBrand).toBeUndefined()

    const { root, slug } = makeClientRepo({ slug: 'cedar-goods', timezone: 'Asia/Ho_Chi_Minh', locale: 'vi-VN' })
    await buildExtension(join(root, 'own', 'index.ts'), join(root, 'bundles'))
    process.env.CLIENT_REPO = root
    const dataClient = scratch('env-client-data-')
    const booted = await openServer({ data: dataClient, demo: true })
    undo.push(() => booted.os.close())
    expect(booted.clientBrand?.slug).toBe('cedar-goods')
    expect(booted.os.box.one('house', 'house')).toMatchObject({ zone: 'Asia/Ho_Chi_Minh', lang: 'vi' })
    const ping = await booted.os.fetch(new Request(`http://127.0.0.1/api/ext/${slug}/catalog/ping`))
    expect(ping.status).toBe(200)
  })

  it('planted fault: refuses tampered bundle byte after build fail-closed (DIGEST)', async () => {
    const { root, slug } = makeClientRepo()
    await buildExtension(join(root, 'own', 'index.ts'), join(root, 'bundles'))
    appendFileSync(join(root, 'bundles', slug, 'extension.mjs'), '\n// tampered\n')

    const data = scratch('tampered-digest-data-')
    await expect(openServer({ data, clientRepo: root, demo: true })).rejects.toMatchObject({
      name: 'ClientRepoError',
      code: 'BUNDLE',
      bundleCode: 'DIGEST',
    })
  })

  it('planted fault: refuses tampered contract and external non-node import fail-closed (CONTRACT / IMPORT)', async () => {
    const { root, slug } = makeClientRepo()
    await buildExtension(join(root, 'own', 'index.ts'), join(root, 'bundles'))

    // CONTRACT mismatch
    const manifestPath = join(root, 'bundles', slug, 'extension.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, contract: 99 }))
    await expect(openServer({ data: scratch('bad-contract-'), clientRepo: root, demo: true })).rejects.toMatchObject({
      code: 'BUNDLE',
      bundleCode: 'CONTRACT',
    })

    // IMPORT injection with recomputed valid SHA-256
    const entryPath = join(root, 'bundles', slug, 'extension.mjs')
    const evilCode = `import bad from 'left-pad'\nexport default { contract: 1, id: '${slug}', version: '0.2.0', name: { en: String(bad) } }\n`
    writeFileSync(entryPath, evilCode)
    writeFileSync(manifestPath, JSON.stringify({
      ...manifest,
      contract: 1,
      sha256: createHash('sha256').update(evilCode).digest('hex'),
    }))
    await expect(openServer({ data: scratch('bad-import-'), clientRepo: root, demo: true })).rejects.toMatchObject({
      code: 'BUNDLE',
      bundleCode: 'IMPORT',
    })
  })

  it('planted fault: refuses invalid/corrupt brand.json, agency.json, symlinks, and path traversal fail-closed', async () => {
    // Missing dir & empty path
    await expect(openServer({ data: scratch('missing-'), clientRepo: join(scratch('empty-'), 'nope') })).rejects.toThrow(ClientRepoError)
    await expect(openServer({ data: scratch('blank-'), clientRepo: '' })).rejects.toThrow(ClientRepoError)

    // Corrupt brand.json (syntax error, duplicate key, bad timezone, markup in copy, traversal in logo)
    const badBrands = [
      '{not-json',
      '{"slug":"north-atelier","slug":"other","timezone":"UTC","locale":"en-GB"}',
      JSON.stringify({ slug: 'north-atelier', timezone: 'Mars/Base', locale: 'en-GB' }),
      JSON.stringify({ slug: 'north-atelier', timezone: 'UTC', locale: 'en_GB' }),
      JSON.stringify({ slug: 'north-atelier', timezone: 'UTC', locale: 'en-GB', copy: { 'home.hi': { en: '<script>x</script>' } } }),
      JSON.stringify({ slug: 'north-atelier', timezone: 'UTC', locale: 'en-GB', theme: { logo: '../agency.json' } }),
      JSON.stringify({ slug: 'north-atelier', timezone: 'UTC', locale: 'en-GB', extra: true }),
    ]
    for (const raw of badBrands) {
      const { root } = makeClientRepo()
      writeFileSync(join(root, 'brand', 'brand.json'), raw)
      expect(() => loadClientRepo(root), raw).toThrow(ClientRepoError)
    }

    // Corrupt agency.json (duplicate key, float ring, bad schema version, missing public_key)
    const { root: agencyRoot } = makeClientRepo()
    const goodAgency = readFileSync(join(agencyRoot, 'agency.json'), 'utf8')
    for (const raw of [
      '{',
      goodAgency.replace('"ring": 2', '"ring": 0, "ring": 2'),
      goodAgency.replace('"ring": 2', '"ring": 2.0'),
      goodAgency.replace('harbour.agency/1', 'harbour.agency/2'),
      JSON.stringify({ version: '2.4.0', ring: 2, release_url: 'https://releases.example.com/os' }),
    ]) {
      writeFileSync(join(agencyRoot, 'agency.json'), raw)
      await expect(openServer({ data: scratch('bad-agency-'), clientRepo: agencyRoot })).rejects.toThrow(ClientRepoError)
    }

    // Symlinked brand/brand.json and symlinked bundles/
    const { root: symRoot } = makeClientRepo()
    const decoy = scratch('decoy-')
    writeFileSync(join(decoy, 'brand.json'), readFileSync(join(symRoot, 'brand', 'brand.json')))
    rmSync(join(symRoot, 'brand', 'brand.json'))
    symlinkSync(join(decoy, 'brand.json'), join(symRoot, 'brand', 'brand.json'))
    expect(() => loadClientRepo(symRoot)).toThrow(/symbolic link/)

    const { root: symBundlesRoot } = makeClientRepo()
    symlinkSync(decoy, join(symBundlesRoot, 'bundles'))
    expect(() => loadClientRepo(symBundlesRoot)).toThrow(/symbolic link/)
  })
})
