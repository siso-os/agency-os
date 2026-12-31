import type { UploadCaps } from '../workspace/src/base/upload.ts'
import type {
  BusinessArchetype,
  BusinessLocale,
  BusinessOwnBoundary,
  BusinessSettings,
  CheckSettingsOptions,
} from '../workspace/src/hands/settings.ts'

export declare const SHOP_PLACES: readonly ('till' | 'stock' | 'goods' | 'orders')[]

export interface BusinessScaffoldOptions {
  name: string
  lang: 'en' | 'vi'
  currency: string
  zone: string
  vietnamPack: boolean
  shopPack: boolean
  uploadCaps?: UploadCaps
  ownBoundary: Required<BusinessOwnBoundary>
  fromSettings: true
  noLibrary: true
}

export interface BusinessPlan {
  settings: BusinessSettings
  archetype: BusinessArchetype
  business: {
    name: string
    kind: string
    archetype: BusinessArchetype
    currency: string
  }
  packs: { vietnam: boolean; shop: boolean }
  locale: BusinessLocale
  uploads: UploadCaps
  own: Required<BusinessOwnBoundary>
  shopPlaces: ('till' | 'stock' | 'goods' | 'orders')[]
  teamScopedTables: string[]
  vietnamPackFiles: string[]
  scaffoldOptions: BusinessScaffoldOptions
}

/** `requireComplete` is on unless it is turned off, which only an update of a printed business does. */
export interface ValidateBusinessSettingsOptions extends CheckSettingsOptions {
  allowClientOsSpec?: boolean
}

export declare function loadWork<T = Record<string, unknown>>(file: string): Promise<T>
export declare function normalizeSettingsInput(raw: unknown): unknown
export declare function resolveScaffoldPacks(asked?: Record<string, unknown>): { vietnam: boolean }
export declare function validateBusinessSettings(
  input: unknown,
  options?: ValidateBusinessSettingsOptions,
): Promise<BusinessSettings>
export declare function resolveBusinessPlan(
  input: unknown,
  options?: ValidateBusinessSettingsOptions,
): Promise<BusinessPlan>
export declare function readBusinessSettingsFile(
  filePath: string,
  options?: ValidateBusinessSettingsOptions,
): Promise<BusinessPlan>
