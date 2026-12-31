import type { Advert, Net } from '../../base/model.ts'

export function reportKey({ report, name }: Pick<Advert, 'report' | 'name'>) {
  const key = report?.ad ? ['ad', report.ad] : report?.group ? ['group', report.group]
    : report?.campaign ? ['campaign', report.campaign] : ['name', report?.title, name]
  return JSON.stringify([report?.platform?.toLowerCase(), report?.account, ...key, report?.item])
}
export const accountOf = (ad: Advert) => JSON.stringify([ad.net, ad.report?.platform?.toLowerCase(), ad.report?.account])
export const campaignOf = (ad: Advert) => JSON.stringify([accountOf(ad), ad.report?.campaign ?? ad.report?.title ?? ad.id])

/** A campaign tag can name several creatives. Credit their shared campaign once,
 * without guessing a creative or choosing between two accounts. */
export function campaignTags(ads: Advert[]) {
  const aliases = new Map<string, Map<string, Advert>>()
  const key = (name: string) => name.normalize('NFC').trim().toLowerCase()
  for (const ad of ads) for (const alias of [ad.report?.campaign, ad.report?.title]) {
    if (!alias) continue
    const name = key(alias), matches = aliases.get(name) ?? new Map<string, Advert>()
    matches.set(campaignOf(ad), ad)
    aliases.set(name, matches)
  }
  return (name: string, net?: Net) => {
    const matches = [...(aliases.get(key(name)) ?? [])].filter(([, ad]) => !net || net === ad.net)
    if (matches.length === 1) return { id: matches[0]![0], net: matches[0]![1].net, platform: matches[0]![1].report?.platform }
  }
}
