// origin: siso build. OWN_OFF leaves a block's server out: an app that answers every address steps aside, and a wrong name is said at the start.
import { describe, expect, it } from 'vitest'
import { appBehind } from '../workspace/src/server/front.ts'
import { ownDoors, without } from '../workspace/src/server/own-doors.ts'
import { running } from '../workspace/src/server/running.ts'
import { doorOf } from './running/house.ts'

const shop = doorOf(running({ at: 'http://127.0.0.1:1' })), desk = { open: shop.open }

describe('a block that is switched off', () => {
  it('no longer answers the addresses nobody else has', () => {
    expect(appBehind({ shop, desk })).toBe('shop')
    expect(appBehind(without({ shop, desk }, 'shop'))).toBeUndefined()
    expect(Object.keys(without({ shop, desk }, ' shop , '))).toEqual(['desk'])
  })
  it('leaves everything on when nothing is said', () => { for (const off of [undefined, '', ' , ']) expect(without({ shop, desk }, off)).toEqual({ shop, desk }) })
  it('says so when no block has that name, so a slip is not a silent no', () => expect(() => without({ shop, desk }, 'shopp')).toThrow('OWN_OFF names shopp'))
  it('is read by the server where it finds the blocks', () => {
    const [first] = Object.keys(ownDoors(''))
    expect(first).toBeTruthy()
    expect(Object.keys(ownDoors(first))).not.toContain(first)
  })
})
