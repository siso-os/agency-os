// origin: siso build. A wide picture behind a few words: the house's own, or the kit's, with the shade the words need.
import type { ResponsivePic } from "@siso-blocks/bos/pictures/shop";
import { Photo } from "../product/photo.tsx";
export function WidePicture({ picture, sizes, dark }: { picture: string | ResponsivePic; sizes: string; /** It is dark where the words stand, and needs hardly any shade. */ dark?: boolean }) {
  return (
    <>
      {typeof picture === "string"
        ? <span className="pointer-events-none absolute inset-0"><Photo photo={picture} fit="cover" alt="" sizes={sizes} /></span>
        : <img src={picture.src} srcSet={picture.srcSet} sizes={sizes} width={picture.width} height={picture.height} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute inset-0 size-full object-cover" />}
      <span aria-hidden="true" className="sh-why-scrim pointer-events-none absolute inset-0" data-dark={dark} />
    </>
  );
}
