import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { completeOf, dayString, gameOf, helpOf, roundSums, spentOf } from '../workspace/src/shop/game.ts'
import { gameLive } from '../workspace/src/shop/game-live.ts'
import { roomOf } from '../workspace/src/shop/room.ts'
import type { Scene } from '../workspace/src/shop/settings.ts'
import { shopHeld } from './shop-goods.ts'

const makeBox = (currency = 'USD', scale = 1, cents = 100) => {
  const held = shopHeld({ currency }, scale, cents)
  for (const row of held.row ?? []) if (row.values.left !== undefined) row.values.photo = `pic-${row.id}`
  return new Box(memorySource(), held)
}

const FOUR_SPOT_SCENE: Scene = {
  id: 'kitchen',
  title: { en: 'Your kitchen', vi: 'Căn bếp của bạn' },
  across: 200,
  spots: [
    { id: 'cook', name: { en: 'Cookware', vi: 'Nồi chảo' }, x: 15, y: 20, things: [{ row: 'pan', wide: 26 }, { row: 'pot', wide: 24 }, { row: 'board', wide: 40 }] },
    { id: 'table', name: { en: 'Tableware', vi: 'Bàn ăn' }, x: 40, y: 20, things: [{ row: 'mug', wide: 10 }, { row: 'bowl', wide: 16 }, { row: 'plates', wide: 26 }, { row: 'jug', wide: 15 }] },
    { id: 'light', name: { en: 'Light', vi: 'Đèn' }, x: 65, y: 20, things: [{ row: 'lamp', wide: 20 }, { row: 'globe', wide: 22 }] },
    { id: 'sit', name: { en: 'Seating', vi: 'Chỗ ngồi' }, x: 85, y: 20, things: [{ row: 'chair', wide: 45 }, { row: 'stool', wide: 35 }] },
  ],
}

describe('room breakfast game', () => {
  it('picks three spots, up to three items each, and a round sum near half of combinations', () => {
    const goods = goodsIn(makeBox('USD'))
    const room = roomOf(goods, FOUR_SPOT_SCENE)
    const game = gameOf(room, 'USD', '2026-12-31')
    expect(game).not.toBeNull()
    expect(game!.spots).toHaveLength(3)
    for (const spot of game!.spots) {
      expect(spot.items.length).toBeGreaterThanOrEqual(2)
      expect(spot.items.length).toBeLessThanOrEqual(3)
    }
    expect(game!.sum % 500).toBe(0)
    expect(game!.fitSets).toBeGreaterThan(0)
    expect(game!.fitSets).toBeLessThan(game!.totalSets)
    const ratio = game!.fitSets / game!.totalSets
    expect(ratio).toBeGreaterThanOrEqual(0.35)
    expect(ratio).toBeLessThanOrEqual(0.75)
  })

  it('gives the exact same game for the same day and scene, and varies by day or scene', () => {
    const goods = goodsIn(makeBox('USD'))
    const room = roomOf(goods, FOUR_SPOT_SCENE)
    const a1 = gameOf(room, 'USD', '2026-12-31')
    const a2 = gameOf(room, 'USD', '2026-12-31')
    expect(a1!.spots.map((s) => s.id)).toEqual(a2!.spots.map((s) => s.id))
    expect(a1!.spots.map((s) => s.items.map((i) => i.variant.id))).toEqual(a2!.spots.map((s) => s.items.map((i) => i.variant.id)))
    expect(a1!.sum).toBe(a2!.sum)

    const sig = (g: NonNullable<typeof a1>) => `${g.spots.map((s) => `${s.id}:${s.items.map((i) => i.variant.id).join(',')}`).join('|')}=${g.sum}`
    const differentDay = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05']
      .map((d) => sig(gameOf(room, 'USD', d)!))
      .some((s) => s !== sig(a1!))
    expect(differentDay).toBe(true)

    const otherRoom = roomOf(goods, { ...FOUR_SPOT_SCENE, id: 'studio' })
    const differentScene = sig(gameOf(otherRoom, 'USD', '2026-12-31')!) !== sig(a1!)
    expect(differentScene).toBe(true)
  })

  it('returns null when there is no room or fewer than three spots with two buyable items', () => {
    const goods = goodsIn(makeBox('USD'))
    expect(gameOf(null, 'USD', '2026-12-31')).toBeNull()

    const tooSmall: Scene = {
      ...FOUR_SPOT_SCENE,
      spots: [
        FOUR_SPOT_SCENE.spots[0]!,
        FOUR_SPOT_SCENE.spots[1]!,
        { id: 'only-one', name: { en: 'Solo' }, x: 80, y: 20, things: [{ row: 'chair', wide: 45 }] },
      ],
    }
    expect(gameOf(roomOf(goods, tooSmall), 'USD', '2026-12-31')).toBeNull()

    const namedTooSmall: Scene = { ...FOUR_SPOT_SCENE, game: { spots: ['cook', 'light', 'missing'] } }
    expect(gameOf(roomOf(goods, namedTooSmall), 'USD', '2026-12-31')).toBeNull()
  })

  it('never offers a sold-out item even when listed on a spot', () => {
    const goods = goodsIn(makeBox('USD'))
    const scene: Scene = {
      id: 'soldout-check',
      title: { en: 'Check' },
      across: 200,
      game: { spots: ['cook', 'table', 'light'] },
      spots: [
        { id: 'cook', name: { en: 'Cook' }, x: 15, y: 20, things: [{ row: 'pan', wide: 26 }, { row: 'pot', wide: 24 }, { row: 'kettle-big', wide: 22 }] },
        { id: 'table', name: { en: 'Table' }, x: 45, y: 20, things: [{ row: 'mug', wide: 10 }, { row: 'bowl', wide: 16 }, { row: 'jug', wide: 15 }] },
        { id: 'light', name: { en: 'Light' }, x: 75, y: 20, things: [{ row: 'lamp', wide: 20 }, { row: 'globe', wide: 22 }] },
      ],
    }
    const game = gameOf(roomOf(goods, scene), 'USD', '2026-12-31')!
    expect(game).not.toBeNull()
    const offeredIds = game.spots.flatMap((s) => s.items.map((i) => i.variant.id))
    expect(offeredIds).not.toContain('kettle-big')
    expect(offeredIds).not.toContain('jug')
    expect(offeredIds).not.toContain('secret')
  })

  it('supports money without cents (VND) with round whole-unit sums', () => {
    const goods = goodsIn(makeBox('VND', 25000, 25000))
    const game = gameOf(roomOf(goods, FOUR_SPOT_SCENE), 'VND', '2026-12-31')
    expect(game).not.toBeNull()
    expect(Number.isInteger(game!.sum)).toBe(true)
    expect(game!.sum).toBeGreaterThan(1_000_000)
    expect(game!.sum % 100_000).toBe(0)
    expect(game!.fitSets).toBeGreaterThan(0)
    expect(game!.fitSets).toBeLessThan(game!.totalSets)

    const sums = roundSums(2_000_000, 9_000_000, 'VND')
    expect(sums.some((s) => s.sum === 5_000_000)).toBe(true)
    expect(sums.every((s) => s.sum > 2_000_000 && s.sum < 9_000_000)).toBe(true)
  })

  it('honors Scene.game.spots when all three qualify', () => {
    const goods = goodsIn(makeBox('USD'))
    const named: Scene = { ...FOUR_SPOT_SCENE, game: { spots: ['sit', 'light', 'cook'] } }
    const game = gameOf(roomOf(goods, named), 'USD', '2026-12-31')!
    expect(game.spots.map((s) => s.id)).toEqual(['sit', 'light', 'cook'])
  })

  it('computes spentOf, completeOf, and helpOf cleanly', () => {
    const goods = goodsIn(makeBox('USD'))
    const game = gameOf(roomOf(goods, FOUR_SPOT_SCENE), 'USD', '2026-12-31')!
    const maxPicks = Object.fromEntries(game.spots.map((s) => [s.id, [...s.items].sort((a, b) => b.variant.price! - a.variant.price!)[0]!.variant.id]))
    expect(completeOf(game, maxPicks)).toBe(true)
    expect(spentOf(game, maxPicks)).toBeGreaterThan(game.sum)

    const helped = helpOf(game, maxPicks)
    expect(completeOf(game, helped)).toBe(true)
    expect(spentOf(game, helped)).toBeLessThanOrEqual(game.sum)
    const changedCount = game.spots.filter((s) => helped[s.id] !== maxPicks[s.id]).length
    expect(changedCount).toBeGreaterThan(0)
  })

  it('formats dayString cleanly in a zone and falls back on bad zone', () => {
    const ts = Date.UTC(2026, 11, 31, 20, 0, 0)
    expect(dayString(ts, 'UTC')).toBe('2026-12-31')
    expect(dayString(ts, 'Asia/Ho_Chi_Minh')).toBe('2027-01-01')
    expect(dayString(ts, 'Invalid/Zone')).toBe('2026-12-31')
  })

  it('ships a self-contained browser script with no external references', () => {
    expect(gameLive.toString()).not.toMatch(/__vite|import\(/)
    expect(() => new Function(`return ${gameLive.toString()}`)).not.toThrow()
  })
})
