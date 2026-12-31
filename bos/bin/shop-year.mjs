#!/usr/bin/env node
// origin: siso build. The made-up home shop's year as one file of plain data, for a test, a spreadsheet or a server to try things on.
//   node bos/bin/shop-year.mjs year.json                          900 orders up to now, in dollars
//   node bos/bin/shop-year.mjs year.json --orders 5000 --seed 3 --day 2027-03-01 --currency VND --lang vi
// The same seed and day give the same year.
import { readFileSync, writeFileSync } from 'node:fs'
import { aroundOf } from '../workspace/src/sample/shop/around.ts'
import { banked } from '../workspace/src/sample/shop/bank.ts'
import { yearOf } from '../workspace/src/sample/shop/year.ts'

const asked = { orders: '900', seed: '7', day: '', currency: 'USD', lang: 'en' }, files = [], words = process.argv.slice(2)
for (let n = 0; n < words.length; n += 1) { const key = words[n].replace(/^--/, ''); if (key === words[n]) files.push(key); else if (key in asked && words[n + 1]) asked[key] = words[++n]; else { console.error(`shop-year: no such option, or nothing after it: ${words[n]}`); process.exit(1) } }
const now = asked.day ? new Date(`${asked.day}T15:00`).getTime() : Date.now(), orders = Number(asked.orders), seed = Number(asked.seed)
if (files.length !== 1 || !Number.isFinite(now) || !(orders > 0) || !Number.isFinite(seed) || !['en', 'vi'].includes(asked.lang)) { console.error('shop-year: name one file to write, e.g. shop-year.mjs year.json --orders 900 --seed 7 --day 2027-03-01'); process.exit(1) }
const goods = JSON.parse(readFileSync(new URL('../workspace/src/sample/shop/goods.json', import.meta.url), 'utf8')), said = { currency: asked.currency, lang: asked.lang }, year = yearOf({ now, seed, orders, goods, ...said }), around = aroundOf(year, said)
writeFileSync(files[0], JSON.stringify({ now, items: year.items.map(({ family, ...one }) => ({ ...one, family: family.id })), buyers: year.buyers, levels: Object.fromEntries(year.levels), ways: Object.fromEntries(year.ways), ...year.held, ...banked(year.held, { now, currency: asked.currency, t: (en, vi) => (asked.lang === 'vi' ? vi : en) }), around }))
console.log(`${files[0]}: ${year.items.length} products, ${year.held.order.length} orders, ${year.held.trip.length} trips, ${year.held.payment.length} payments`)
