// uihub: siso:bos-brand-mark
// A brand as people know it: its logo beside the brand's name, or the name alone when there is no logo for it. The host
// hands the logo in (its own upload or its own file); the part ships none and never fetches one from anyone's site.
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './stock.css'

export interface BrandMarkProps extends BosCommon {
  /** The brand's name as the catalogue holds it. */
  name: string
  /** The brand's logo: its address and its own size, so the row never jumps while it loads. */
  logo?: { src: string; width: number; height: number }
  /** The logo alone, its name read by screen readers (a tight cell); a brand with no logo keeps its name. */
  logoOnly?: boolean
}

export interface InternalCatalogueItem {
  name: string
  brand: string
  photos: readonly string[]
  onHand: number
  supplierName?: string
  supplierCode?: string
  costPrice?: number
}

export interface PublicCatalogueShare {
  name: string
  brand: string
  photos: string[]
  availability: 'in_stock' | 'contact'
}

/** Strict allowlist for shareable product/photo bundles: omits supplier names, codes, costs and raw stock counts. */
export function publicCatalogueItem(item: InternalCatalogueItem): PublicCatalogueShare {
  return {
    name: item.name,
    brand: item.brand,
    photos: [...item.photos],
    availability: item.onHand > 0 ? 'in_stock' : 'contact',
  }
}

export function BrandMark({ name, logo, logoOnly, status, why, onRetry, className }: BrandMarkProps) {
  const t = useBosT()
  const hideName = Boolean(logoOnly && logo)
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('brand.label')} width={96}>
      {() => (
        <span className={['bos-brand', className].filter(Boolean).join(' ')} data-brand={logo ? 'logo' : 'name'} title={name}>
          {logo ? <img className="bos-brand-logo" src={logo.src} alt={hideName ? name : ''} width={logo.width} height={logo.height} loading="lazy" decoding="async" /> : null}
          {hideName ? null : <span className="bos-brand-name">{name}</span>}
        </span>
      )}
    </BosFrame>
  )
}
