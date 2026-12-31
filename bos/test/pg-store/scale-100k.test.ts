import { gzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import type { ItemPage } from '../../workspace/src/server/sql.ts'
import { cluster, probe, writer, type Cluster } from './cluster.ts'

const volumes = { invoice: 100_000, sku: 50_000 }
const width = 50
const id = (n: number) => String(n).padStart(7, '0')
function stats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b)
  const quantile = (p: number) => Number(sorted[Math.ceil(p * sorted.length) - 1]!.toFixed(3))
  return { samples: sorted.length, p50: quantile(.50), p95: quantile(.95) }
}

async function seed(pg: Cluster) {
  for (const [kind, count] of Object.entries(volumes)) {
    // Ten ties per sort key exercise the id half of the composite index.
    await pg.admin.query(`INSERT INTO agency_os.items(tenant_id,scope,kind,id,sort_key,value,amount_vnd)
      SELECT $1,$2,$3::text,lpad(n::text,7,'0'),lpad(((n-1)/10)::text,7,'0'),
        CASE WHEN $3='invoice' THEN json_build_object('number',n,'currency','VND','state','paid')::text
          ELSE json_build_object('code','sku-'||n,'stock',n%20)::text END,
        CASE WHEN $3='invoice' THEN (10000000000+n)::text END
      FROM generate_series(1,$4::integer) n`, [writer.tenantId, writer.scope, kind, count])
    await pg.admin.query(`INSERT INTO agency_os.collections(tenant_id,scope,kind,history_generation,revision,total)
      VALUES ($1,$2,$3,'initial',1,$4)`, [writer.tenantId, writer.scope, kind, count])
  }
  await pg.store.transaction({ ...writer, scope: 'private' }, tx => tx.items.put({
    id: 'hidden', kind: 'invoice', sortKey: '0', value: { restricted: true },
  }))
  await pg.admin.query('ANALYZE agency_os.items; ANALYZE agency_os.collections')
}

it('walks all authorized invoices and SKUs and measures first reads after PG restart plus warm reads', async () => {
  const pg = await cluster()
  try {
    await seed(pg)
    const boot = await pg.store.transaction(probe, tx => tx.items.bootSummary())
    expect(boot).toEqual({ counts: volumes })
    const gzip = gzipSync(JSON.stringify(boot)).byteLength
    expect(gzip).toBeLessThan(16_384)
    console.log('scoped boot gzip bytes', gzip)
    for (const [kind, total] of Object.entries(volumes)) {
      const page = (cursor?: string) => pg.store.transaction(probe, tx => tx.items.page({ kind, cursor, limit: width }))
      const points = new Map<number, string | undefined>()
      const walk: number[] = [], seen = new Set<string>()
      let cursor: string | undefined, n = 0
      do {
        if (n === 0 || n === total / 2 || n === total - width) points.set(n, cursor)
        const started = performance.now()
        const part: ItemPage = await page(cursor)
        walk.push(performance.now() - started)
        expect(part.total).toBe(total)
        expect(part.rows).toHaveLength(width)
        for (const row of part.rows) {
          if (row.id !== id(++n) || seen.has(row.id)) throw new Error('Missing or duplicate ' + kind + ' at ' + n)
          if (kind === 'invoice' && row.money?.amount !== 10_000_000_000n + BigInt(n)) throw new Error('Amount drift')
          seen.add(row.id)
        }
        cursor = part.nextCursor ?? undefined
      } while (cursor)
      expect(seen.size).toBe(total)
      expect(points.size).toBe(3)
      expect(stats(walk).p95).toBeLessThan(100)
      const plan = await pg.admin.query(`EXPLAIN (ANALYZE, FORMAT JSON) SELECT id,value FROM agency_os.items
        WHERE tenant_id=$1 AND scope=$2 AND kind=$3 AND (sort_key,id)>($4,$5) ORDER BY sort_key,id LIMIT 51`,
        [probe.tenantId, probe.scope, kind, id(total / 20), id(total / 2)])
      expect(JSON.stringify(plan.rows)).toContain('items_page')

      const cold: number[] = [], warm: number[] = []
      for (const [offset, token] of points) {
        // A fresh postmaster, shared buffers and pool for each cold point. OS filesystem cache is left alone.
        for (let sample = 0; sample < 7; sample++) {
          await pg.restart()
          for (let i = 0; i <= 10; i++) {
            const start = performance.now()
            const part = await page(token)
            const elapsed = performance.now() - start
            if (i === 0) cold.push(elapsed)
            else warm.push(elapsed)
            expect(part.rows).toHaveLength(width)
            expect(part.rows[0]!.id).toBe(id(offset + 1))
            expect(part.rows.at(-1)!.id).toBe(id(offset + width))
          }
        }
      }
      console.log(JSON.stringify({ kind, total, gzip, missing: total - seen.size, duplicates: n - seen.size,
        walk: stats(walk), cold: stats(cold), warm: stats(warm) }))
      expect(stats(cold).p95).toBeLessThan(100)
      expect(stats(warm).p95).toBeLessThan(100)

      // A writer commits in the middle of an open read-only snapshot. The old cursor
      // remains usable there and must be rejected by a fresh reader after commit.
      const prior = await pg.store.transaction(probe, async tx => {
        const first = await tx.items.page({ kind, limit: width })
        await pg.store.transaction(writer, writerTx => writerTx.items.put({
          kind, id: 'added', sortKey: '0000000', value: { synthetic: true },
          ...(kind === 'invoice' ? { money: { amount: 0, currency: 'VND' as const } } : {}),
        }))
        const second = await tx.items.page({ kind, cursor: first.nextCursor!, limit: width })
        expect(second.total).toBe(total)
        expect(second.rows[0]!.id).toBe(id(51))
        return first.nextCursor!
      })
      await expect(page(prior)).rejects.toThrow('STALE_CURSOR')
      expect((await page()).total).toBe(total + 1)
    }
  } finally { await pg.close() }
}, 180_000)
