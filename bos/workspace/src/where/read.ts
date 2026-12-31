// origin: siso build. Names of places change: wards are put together, a province goes into another. A country that has a table of it reads an address in the old
// names as it is called today. A country without one changes nothing, and nothing is loaded for it.
export interface Reading { /** The whole address, in the names of today. */ now: string; /** Only one reading fits. Otherwise somebody has to look. */ sure: boolean }
type Read = (text: string) => Reading | undefined
/** By the money of the house, as the shop tells which address it asks for. */
const COUNTRIES: Record<string, () => Promise<{ read: Read }>> = { VND: () => import('./vn/read.ts') }
export const hasTable = (currency: string): boolean => Object.hasOwn(COUNTRIES, currency)
export const tableOf = async (currency: string): Promise<Read | undefined> => (hasTable(currency) ? (await COUNTRIES[currency]!()).read : undefined)
