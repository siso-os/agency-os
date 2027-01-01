// origin: siso build. What a house's country pack can do, in a few words. It stands apart from `country-pack.ts` because every first page
// reads it, and that file brings the list of banks along.
import type { CarrierDef, CarrierStatus, CountryPack, PackSummary } from './country-pack.ts'

export function defsOf(countryPack?: CountryPack): readonly CarrierDef[] {
  const carriers = countryPack?.carriers
  if (!carriers) return []
  if (countryPack.carrierDefs?.length) return countryPack.carrierDefs.filter(def => Object.hasOwn(carriers, def.id))
  return Object.keys(carriers).map((id) => ({
    id,
    name: id.toUpperCase(),
    envToken: `SHIP_${id.toUpperCase()}_TOKEN`,
    days: 7,
  }))
}

export function packSummary(countryPack?: CountryPack, env?: (name: string) => string | undefined): PackSummary | undefined {
  if (!countryPack) return undefined
  const accountantReviewRequired: ('payroll' | 'einvoice')[] = []
  if (countryPack.payroll) accountantReviewRequired.push('payroll')
  if (countryPack.einvoice) accountantReviewRequired.push('einvoice')
  const defs = defsOf(countryPack)
  const carrierStatus: CarrierStatus[] = defs.map((def) => ({
    id: def.id,
    name: def.name,
    configured: Boolean(env?.(def.envToken)?.trim()),
    ...(def.track ? { track: def.track } : {}),
    days: def.days ?? 7,
  }))
  return {
    id: countryPack.id,
    name: countryPack.name,
    currency: countryPack.currency,
    transferQr: Boolean(countryPack.transferQr),
    addresses: Boolean(countryPack.addresses),
    carriers: defs.map((d) => d.id),
    ...(carrierStatus.length ? { carrierStatus } : {}),
    fxRates: Boolean(countryPack.fxRates),
    ...(countryPack.fxRates?.source ? { fxSource: countryPack.fxRates.source } : {}),
    taxLookup: Boolean(countryPack.taxLookup),
    payroll: Boolean(countryPack.payroll?.enabled),
    ...(countryPack.payroll ? { payrollSources: countryPack.payroll.sources } : {}),
    einvoice: Boolean(countryPack.einvoice?.enabled),
    ...(accountantReviewRequired.length ? { accountantReviewRequired } : {}),
  }
}
