// @vitest-environment node
// Unified search across pages, synonym-ranked tools, and server-verified live records — showing only what the person may see.
import { afterEach, describe, expect, it } from 'vitest'
import type { Held, Person, Role, SearchHit } from '../workspace/src/base/model.ts'
import { scoreTools, toolsFor } from '../workspace/src/tools-index.ts'
import { came, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)

const role = (id: string, opens: string[], parts: Role['parts'] = {}): Role => ({ id, name: id, icon: 'Store', order: 1, by: 'ann', at: 1, opens, parts, tables: {} })

describe('unified search across tools and live records (Item 7)', () => {
  it('ranks bilingual accent-folded tool synonyms and hides restricted or owner-only tools', () => {
    const owner: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: '', email: '', access: 'owner' }
    const clerk: Person = { id: 'bob', name: 'Bob', role: 'Clerk', team: '', email: '', access: 'member', roles: ['desk'] }

    const ownerTools = toolsFor(new Set(['settings', 'goods', 'orders', 'bank']), owner)
    expect(scoreTools(ownerTools, 'phan quyen', 'vi')[0]?.id).toBe('tool-roles')
    expect(scoreTools(ownerTools, 'in tem', 'vi')[0]?.id).toBe('tool-goods-tags')
    expect(scoreTools(ownerTools, 'bank reconcile', 'en')[0]?.id).toBe('tool-money-bank')

    // Clerk with only 'goods' cannot see owner-only 'tool-roles' or restricted 'tool-money-bank'.
    const clerkTools = toolsFor(new Set(['settings', 'goods']), clerk)
    expect(clerkTools.some((t) => t.id === 'tool-roles')).toBe(false)
    expect(clerkTools.some((t) => t.id === 'tool-money-bank')).toBe(false)
    expect(scoreTools(clerkTools, 'shelf tags', 'en')[0]?.id).toBe('tool-goods-tags')
  })

  it('searches live records on the server strictly within what the signed-in person (or View-As target) may see', async () => {
    const warehouseRole = role('warehouse', ['orders'], { orders: { sees: 'all' } })
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        role: [warehouseRole],
        person: held.person!.map((p) => (p.id === 'bob' ? { ...p, roles: ['warehouse'] } : p)),
        order: [{ id: 'ord-1', number: 'ORD-7741', who: 'Amber Bakery', lines: [{ id: 'l1', words: 'Flour', count: 5, price: 1000, tax: '0' }], currency: 'USD', state: 'confirmed', steps: [], by: 'ann', at: 20 }],
        bill: [{ id: 'bill-1', way: 'in', number: 'INV-7741', who: 'Amber Bakery', lines: [{ id: 'b1', words: 'Flour invoice', count: 1, price: 5000, tax: '0' }], tax: '0', currency: 'USD', sent: '2026-01-01', due: '2026-01-10', state: 'sent', by: 'ann', at: 20 }],
        doc: [{ id: 'doc-1', title: 'Amber Bakery secret contract', icon: 'FileText', parent: null, order: 0, made: 20, body: [], by: 'ann', at: 20 }],
      }
    }

    const os = await open(undefined, { first }), ann = await came(os, 'ann'), bob = await came(os, 'bob')

    // Short query (<2 chars) returns empty.
    expect((await ann.say<{ hits: SearchHit[] }>('GET', '/api/find?q=a')).hits).toEqual([])

    // Owner sees order, bill, and doc for "amber".
    const annHits = (await ann.say<{ hits: SearchHit[] }>('GET', '/api/find?q=amber')).hits
    expect(annHits.map((h) => h.kind).sort()).toEqual(['bill', 'doc', 'order'])

    // Warehouse staff (bob) only opens orders — sees ONLY the order, zero bills and zero docs.
    const bobHits = (await bob.say<{ hits: SearchHit[] }>('GET', '/api/find?q=amber')).hits
    expect(bobHits.map((h) => h.kind)).toEqual(['order'])
    expect(bobHits.some((h) => h.id === 'bill-1' || h.id === 'doc-1')).toBe(false)

    // When owner views as bob (or warehouse role), live search also shows ONLY what bob may see.
    expect((await ann.say('POST', '/api/looks', { role: 'warehouse' })).status).toBe(200)
    const asRoleHits = (await ann.say<{ hits: SearchHit[] }>('GET', '/api/find?q=amber')).hits
    expect(asRoleHits.map((h) => h.kind)).toEqual(['order'])

    // Back to owner restores full search results.
    expect((await ann.say('DELETE', '/api/looks')).status).toBe(200)
    expect((await ann.say<{ hits: SearchHit[] }>('GET', '/api/find?q=amber')).hits.map((h) => h.kind).sort()).toEqual(['bill', 'doc', 'order'])
  })
})
