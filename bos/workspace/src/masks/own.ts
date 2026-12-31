// origin: siso build. Where the house itself is: what stands on its papers, its shops and the places its goods lie at. Everybody may know it, so it is read as it is.
import type { Box } from '../base/box.ts'
import type { House, Site } from '../base/model.ts'
import { norm } from './shelf.ts'

const said = new WeakMap<object, { sites: object; own: string[] }>()
export function ownOf(box: Pick<Box, 'all' | 'one'>): readonly string[] {
  const houses = box.all('house') as readonly House[], sites = box.all('site') as readonly Site[], had = said.get(houses)
  if (had?.sites === sites) return had.own
  const lines = [...houses.flatMap((one) => [...(one.head ?? '').split('\n'), ...(one.stores ?? []).map((each) => each.line ?? '')]), ...sites.flatMap((one) => ((one.shop as { places?: { address?: unknown }[] } | undefined)?.places ?? []).map((each) => (typeof each?.address === 'string' ? each.address : '')))]
  const own = [...new Set(lines.map(norm).filter((one) => /\d/.test(one)))]
  said.set(houses, { sites, own }); return own
}
