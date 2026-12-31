// origin: siso build. The silk under a part of the shop: the one made for this house, else that of the kit in the house's colour.
import { GLAZE_URL, type SHOP_SILKS } from "@siso-blocks/bos/marks/shop";
import { srcOf, widthsOf } from "../../lib/images.ts";
export function Ground({ own, kit }: { own?: string; kit: (typeof SHOP_SILKS)["band"] }) {
  const src = srcOf(own);
  return src
    ? <img src={src} srcSet={widthsOf(src)} sizes="100vw" alt="" loading="lazy" decoding="async" className="pointer-events-none absolute inset-0 size-full object-cover" data-own />
    : <img src={kit.src} srcSet={kit.srcSet} sizes="100vw" width={kit.width} height={kit.height} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute inset-0 size-full object-cover" style={{ filter: GLAZE_URL }} />;
}
