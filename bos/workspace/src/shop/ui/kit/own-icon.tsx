// origin: siso build. The shop's icon set: 3D glaze-tinted WebP marks (28 px and larger) backed by our two-tone SVG set for smaller sizes and fallback.
import type { ReactNode } from "react";
import { GLAZE_URL, SHOP_ICONS, type ShopIconName } from "@siso-blocks/bos/marks/shop";
import type { Mark } from "../../settings.ts";
import { cn } from "./cn.ts";

export type OwnIconName =
  | Mark
  | "bag"
  | "warranty"
  | "return"
  | "pay"
  | "headset"
  | "chat"
  | "cart"
  | "clock"
  | "phone"
  | "tag"
  | "award"
  | "measure";

const M = "var(--ico-main)";
const D = "var(--ico-deep)";
const S = "var(--ico-soft)";
const H = "var(--ico-hi)";
const A = "var(--ico-accent)";
const AD = "var(--ico-accent-deep)";
const L = "var(--ico-line)";

/** Ground shadow ellipse shared by floating marks so the whole set sits on one shelf. */
const Shadow = ({ cx = 24, cy = 42.5, rx = 14, ry = 2.6 }: { cx?: number; cy?: number; rx?: number; ry?: number }) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={D} opacity="0.16" />
);

const ART: Record<Exclude<OwnIconName, "warranty" | "return" | "pay" | "headset">, () => ReactNode> = {
  truck: () => (
    <>
      <Shadow cx={25} cy={41.5} rx={17} ry={2.4} />
      {/* Speed lines */}
      <rect x="2.5" y="18" width="5.5" height="2.4" rx="1.2" fill={S} />
      <rect x="4" y="23" width="4" height="2.2" rx="1.1" fill={A} />
      {/* Cargo box (back/depth + front body + roof highlight) */}
      <rect x="8.5" y="11" width="22.5" height="21.5" rx="4" fill={D} />
      <rect x="7.5" y="10" width="22" height="20.5" rx="4" fill={M} />
      <path d="M11.5 10h14a4 4 0 0 1 4 4v2H7.5v-2a4 4 0 0 1 4-4Z" fill={S} />
      {/* Gold parcel band + tape seal */}
      <rect x="13" y="10" width="7.5" height="20.5" fill={A} opacity="0.22" />
      <rect x="15.2" y="10" width="3.2" height="9" rx="1.2" fill={A} />
      <path d="M11.5 23.5h11.5" stroke={H} strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
      {/* Cab body */}
      <path d="M29.5 16.5h6.8c2 0 3.7 1.1 4.6 2.8l3.1 6.1c.3.7.5 1.4.5 2.2v3.1a2.6 2.6 0 0 1-2.6 2.6H29.5V16.5Z" fill={D} />
      <path d="M28.5 15.8h6.6c1.9 0 3.6 1 4.5 2.7l3 5.8c.3.6.5 1.3.5 2v3.1a2.4 2.4 0 0 1-2.4 2.4H28.5V15.8Z" fill={S} />
      {/* Windshield */}
      <path d="M31.2 18.8h3.7c1.2 0 2.3.7 2.8 1.8l1.7 3.4H31.2v-5.2Z" fill={D} />
      <path d="M32.4 20h1.8l1.5 3h-2.1l-1.2-3Z" fill={H} opacity="0.55" />
      {/* Headlight */}
      <rect x="40" y="26.8" width="3.4" height="2.6" rx="1.3" fill={A} />
      {/* Undercarriage rail */}
      <rect x="7" y="30.2" width="36.5" height="4" rx="2" fill={D} />
      {/* Wheels */}
      <circle cx="15.5" cy="34.8" r="5.5" fill={D} />
      <circle cx="15.5" cy="34.8" r="3.4" fill={A} />
      <circle cx="15.5" cy="34.8" r="1.5" fill={H} />
      <circle cx="35.5" cy="34.8" r="5.5" fill={D} />
      <circle cx="35.5" cy="34.8" r="3.4" fill={A} />
      <circle cx="35.5" cy="34.8" r="1.5" fill={H} />
    </>
  ),

  shield: () => (
    <>
      <Shadow cx={24} cy={43} rx={12.5} ry={2.2} />
      {/* Outer bevel rim in warm second tone */}
      <path d="M24 4.8 40 10.6v12.2c0 10.1-6.9 17.6-16 20.7-9.1-3.1-16-10.6-16-20.7V10.6L24 4.8Z" fill={AD} />
      <path d="M24 4 39.2 9.6v12.1c0 9.6-6.5 16.9-15.2 19.9C15.3 38.6 8.8 31.3 8.8 21.7V9.6L24 4Z" fill={A} />
      {/* Primary shield body */}
      <path d="M24 7.7 36 12v9.8c0 7.9-5.2 13.9-12 16.5-6.8-2.6-12-8.6-12-16.5V12l12-4.3Z" fill={D} />
      <path d="M24 7.7 35.4 11.8v9.5c0 7.6-4.9 13.4-11.4 16V7.7Z" fill={M} />
      <path d="M24 7.7v29.6c-6.5-2.6-11.4-8.4-11.4-16v-9.5L24 7.7Z" fill={S} opacity="0.95" />
      <path d="M24 7.7v29.6c-6.5-2.6-11.4-8.4-11.4-16v-9.5L24 7.7Z" fill={M} opacity="0.55" />
      {/* Glossy diagonal sheen */}
      <path d="M15.4 13.3 22 10.9v4.6l-6.6 5.2v-7.4Z" fill={H} opacity="0.26" />
      {/* Thick sculpted checkmark */}
      <path d="m17.5 23.6 4.7 4.8 9.2-9.6" fill="none" stroke={D} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.35" transform="translate(0 1.4)" />
      <path d="m17.5 23.6 4.7 4.8 9.2-9.6" fill="none" stroke={A} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m17.5 22.8 4.7 4.8 9.2-9.6" fill="none" stroke={H} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity="0.65" />
    </>
  ),

  back: () => (
    <>
      <Shadow cx={23.5} cy={42} rx={15} ry={2.4} />
      {/* Back interior opening */}
      <path d="M9.5 16.5 23.5 11l14 5.5-14 6-14-6Z" fill={D} />
      {/* Left back flap */}
      <path d="M9.5 16.5 6 11.2 19.6 6.2 23.5 11l-14 5.5Z" fill={S} />
      {/* Right back flap */}
      <path d="M23.5 11 27.4 6.2 41 11.2l-3.5 5.3-14-5.5Z" fill={M} opacity="0.72" />
      {/* Parcel front left & right faces */}
      <path d="M9.5 16.5 23.5 22.5v16.3l-14-5.8V16.5Z" fill={M} />
      <path d="M23.5 22.5 37.5 16.5V33l-14 5.8V22.5Z" fill={D} />
      {/* Front open flap tilted toward viewer */}
      <path d="M9.5 16.5 5.5 22.2l13.8 5.9 4.2-5.6-14-6Z" fill={S} />
      {/* Tape / accent label on left side */}
      <path d="M13.5 28.4 19 30.8v3.6l-5.5-2.3v-3.7Z" fill={H} opacity="0.32" />
      {/* Bold sweeping return arrow in warm second tone */}
      <path d="M22.5 30.5c7.8 2 16.2-.8 18.2-7.1 1.4-4.6-1.4-9.3-6.6-10.7" fill="none" stroke={AD} strokeWidth="5.8" strokeLinecap="round" transform="translate(0 1.2)" opacity="0.5" />
      <path d="M23 29.8c7.4 1.9 15.6-.8 17.5-6.9 1.4-4.4-1.3-8.9-6.3-10.3" fill="none" stroke={A} strokeWidth="5.2" strokeLinecap="round" />
      <path d="M23.4 29.6 29.4 24.4l.7 9.4-6.7-4.2Z" fill={AD} transform="translate(0 1.1)" opacity="0.45" />
      <path d="M20.2 29.3l7.3-5.2.9 9.7-8.2-4.5Z" fill={A} />
      <path d="M24.2 29.2c5.4 1 11.4-.9 13.7-4.9" fill="none" stroke={H} strokeWidth="1.7" strokeLinecap="round" opacity="0.6" />
    </>
  ),

  card: () => (
    <>
      <Shadow cx={24} cy={41.5} rx={16.5} ry={2.4} />
      {/* Rear card peeking out in warm second tone */}
      <g transform="rotate(-10 24 24)">
        <rect x="8" y="8.5" width="32" height="21" rx="4.2" fill={AD} />
        <rect x="7" y="7.5" width="32" height="21" rx="4.2" fill={A} />
        <rect x="7" y="12.5" width="32" height="4.2" fill={AD} opacity="0.55" />
      </g>
      {/* Front main payment card */}
      <g transform="rotate(4 24 26)">
        <rect x="6.5" y="15.5" width="35" height="23" rx="4.6" fill={D} />
        <rect x="5.5" y="14" width="35" height="22.8" rx="4.6" fill={M} />
        {/* Soft glossy plane */}
        <path d="M10.1 14h21.5L18.5 36.8h-8.4a4.6 4.6 0 0 1-4.6-4.6V18.6A4.6 4.6 0 0 1 10.1 14Z" fill={S} opacity="0.28" />
        {/* Raised EMV chip in warm second tone */}
        <rect x="10.2" y="20" width="8.2" height="6.2" rx="1.6" fill={AD} />
        <rect x="10.2" y="19.5" width="8.2" height="6" rx="1.6" fill={A} />
        <path d="M14.3 19.5v6M10.2 22.5h8.2" stroke={H} strokeWidth="1" opacity="0.65" />
        {/* Contactless arc */}
        <path d="M32.8 19.8a4.2 4.2 0 0 1 0 5.4M35 18a7 7 0 0 1 0 9" fill="none" stroke={H} strokeWidth="1.7" strokeLinecap="round" opacity="0.78" />
        {/* Number bars */}
        <rect x="10.2" y="30.2" width="11.5" height="2.6" rx="1.3" fill={H} opacity="0.88" />
        <rect x="24" y="30.2" width="7" height="2.6" rx="1.3" fill={H} opacity="0.55" />
        <rect x="33" y="30.2" width="4" height="2.6" rx="1.3" fill={A} />
      </g>
    </>
  ),

  help: () => (
    <>
      <Shadow cx={24} cy={42} rx={14} ry={2.2} />
      {/* Outer cushioned arch */}
      <path d="M10.5 25v-2.2C10.5 14.3 16.5 8 24 8s13.5 6.3 13.5 14.8V25" fill="none" stroke={D} strokeWidth="6.4" strokeLinecap="round" />
      <path d="M10.5 24.4v-2.2C10.5 13.7 16.5 7.4 24 7.4s13.5 6.3 13.5 14.8v2.2" fill="none" stroke={M} strokeWidth="5.8" strokeLinecap="round" />
      {/* Soft top band pad */}
      <path d="M16.5 9.6c2.2-1.4 4.8-2.2 7.5-2.2s5.3.8 7.5 2.2" fill="none" stroke={S} strokeWidth="3.6" strokeLinecap="round" />
      {/* Boom mic arm */}
      <path d="M36.5 29.5c0 5.4-4.2 8.4-9.8 8.4h-1.8" fill="none" stroke={AD} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M36.5 28.9c0 5.4-4.2 8.4-9.8 8.4h-1.8" fill="none" stroke={A} strokeWidth="2.8" strokeLinecap="round" />
      {/* Left earcup */}
      <rect x="5" y="19.5" width="9.8" height="14.5" rx="4.9" fill={D} />
      <rect x="6.5" y="19" width="8.5" height="14.2" rx="4.2" fill={M} />
      <rect x="12.2" y="20.6" width="3.2" height="11" rx="1.6" fill={A} />
      <path d="M8.5 22v5" stroke={H} strokeWidth="2" strokeLinecap="round" opacity="0.4" />
      {/* Right earcup */}
      <rect x="33.2" y="19.5" width="9.8" height="14.5" rx="4.9" fill={D} />
      <rect x="33" y="19" width="8.5" height="14.2" rx="4.2" fill={M} />
      <rect x="32.6" y="20.6" width="3.2" height="11" rx="1.6" fill={A} />
      <path d="M39.2 22v5" stroke={H} strokeWidth="2" strokeLinecap="round" opacity="0.4" />
      {/* Mic tip */}
      <rect x="19.2" y="34.8" width="7.2" height="5" rx="2.5" fill={AD} />
      <rect x="19.2" y="34.3" width="7.2" height="4.8" rx="2.4" fill={A} />
      <circle cx="21.6" cy="36.2" r="0.9" fill={H} opacity="0.7" />
    </>
  ),

  chat: () => (
    <>
      <Shadow cx={23.5} cy={41.8} rx={13.5} ry={2.2} />
      {/* Secondary reply bubble behind */}
      <path d="M22 8.5h14.5A6.5 6.5 0 0 1 43 15v6.5a6.5 6.5 0 0 1-6.5 6.5H36l-3.5 4.2L30.8 28H22A6.5 6.5 0 0 1 15.5 21.5V15A6.5 6.5 0 0 1 22 8.5Z" fill={AD} />
      <path d="M22 7.5h14.5A6.5 6.5 0 0 1 43 14v6.2a6.5 6.5 0 0 1-6.5 6.5h-1l-3.1 3.8-1.5-3.8H22a6.5 6.5 0 0 1-6.5-6.5V14A6.5 6.5 0 0 1 22 7.5Z" fill={A} />
      {/* Primary front speech bubble */}
      <path d="M12.5 14h19a7.5 7.5 0 0 1 7.5 7.5v8.2a7.5 7.5 0 0 1-7.5 7.5H16.6l-6.8 5.2 1.2-5.4A7.5 7.5 0 0 1 5 29.7v-8.2A7.5 7.5 0 0 1 12.5 14Z" fill={D} />
      <path d="M12 13h19a7.5 7.5 0 0 1 7.5 7.5v8a7.5 7.5 0 0 1-7.5 7.5H16.2l-6.4 4.8 1.2-5A7.5 7.5 0 0 1 4.5 28.5v-8A7.5 7.5 0 0 1 12 13Z" fill={M} />
      {/* Soft top sheen */}
      <path d="M12.5 15.6h18a5.2 5.2 0 0 1 5 3.6c-4 1.6-10 2.5-16.5 2.5-4.4 0-8.6-.4-11.8-1.3a5.2 5.2 0 0 1 5.3-4.8Z" fill={S} opacity="0.34" />
      {/* Three tactile typing dots */}
      <circle cx="14.5" cy="24.5" r="2.7" fill={H} />
      <circle cx="21.5" cy="24.5" r="2.7" fill={A} />
      <circle cx="28.5" cy="24.5" r="2.7" fill={H} />
    </>
  ),

  pin: () => (
    <>
      <Shadow cx={24} cy={42.2} rx={10.5} ry={2.4} />
      {/* Outer bevel depth */}
      <path d="M24 4.8c-8.3 0-14.8 6.4-14.8 14.4 0 9.6 10.6 18.7 13.7 21.8 .6 .6 1.6 .6 2.2 0 3.1-3.1 13.7-12.2 13.7-21.8 0-8-6.5-14.4-14.8-14.4Z" fill={D} />
      {/* Front shell */}
      <path d="M24 4c-7.9 0-14.2 6.1-14.2 13.8 0 9.2 10.1 18 13.1 21 .6.6 1.6.6 2.2 0 3-3 13.1-11.8 13.1-21C38.2 10.1 31.9 4 24 4Z" fill={M} />
      {/* Half highlight facet */}
      <path d="M24 4c-7.9 0-14.2 6.1-14.2 13.8 0 9.2 10.1 18 13.1 21 .3.3 .7 .4 1.1 .4V4Z" fill={S} opacity="0.28" />
      {/* Warm accent inner collar */}
      <circle cx="24" cy="18.1" r="8.2" fill={AD} opacity="0.35" />
      <circle cx="24" cy="17.6" r="8" fill={A} />
      {/* Crisp hollow center */}
      <circle cx="24" cy="17.6" r="4.6" fill={H} />
      {/* Glossy spot */}
      <ellipse cx="16.4" cy="11" rx="2.6" ry="1.4" transform="rotate(-38 16.4 11)" fill={H} opacity="0.55" />
    </>
  ),

  store: () => (
    <>
      <Shadow cx={24} cy={42} rx={18} ry={2.4} />
      {/* Building body */}
      <rect x="8.5" y="19" width="31" height="20.5" rx="3" fill={D} />
      <rect x="7.5" y="18.5" width="31" height="20.5" rx="3" fill={S} />
      {/* Interior windows & arched door */}
      <rect x="11.5" y="25" width="11.5" height="9" rx="2" fill={A} opacity="0.28" />
      <rect x="11.5" y="25" width="11.5" height="9" rx="2" fill="none" stroke={M} strokeWidth="2" />
      <path d="M14.2 31.5 19.6 26" stroke={H} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
      <path d="M26 39V27.6a3.6 3.6 0 0 1 7.2 0V39H26Z" fill={M} />
      <circle cx="31.1" cy="33.2" r="1.1" fill={A} />
      {/* Base step */}
      <rect x="5" y="37.5" width="38" height="3.8" rx="1.9" fill={D} />
      {/* Awning roof base */}
      <path d="M9.5 7.5h29l4 9.2H5.5l4-9.2Z" fill={M} />
      {/* Alternating awning stripes */}
      <path d="M14 7.5h5.2l-1.5 9.2h-5.8L14 7.5Z" fill={A} />
      <path d="M28.8 7.5H34l2.1 9.2h-5.8l-1.5-9.2Z" fill={A} />
      <path d="M21.4 7.5h5.2l.4 9.2h-6l.4-9.2Z" fill={H} opacity="0.85" />
      {/* Scalloped awning valance */}
      <g>
        <path d="M5.5 16.5h6.2v1.8a3.1 3.1 0 0 1-6.2 0v-1.8Z" fill={D} />
        <path d="M11.7 16.5h6.2v1.8a3.1 3.1 0 0 1-6.2 0v-1.8Z" fill={A} />
        <path d="M17.9 16.5h6.1v1.8a3.05 3.05 0 0 1-6.1 0v-1.8Z" fill={H} />
        <path d="M24 16.5h6.1v1.8a3.05 3.05 0 0 1-6.1 0v-1.8Z" fill={D} />
        <path d="M30.1 16.5h6.2v1.8a3.1 3.1 0 0 1-6.2 0v-1.8Z" fill={A} />
        <path d="M36.3 16.5h6.2v1.8a3.1 3.1 0 0 1-6.2 0v-1.8Z" fill={M} />
      </g>
    </>
  ),

  cart: () => (
    <>
      <Shadow cx={25.5} cy={41.8} rx={14.5} ry={2.3} />
      {/* Basket back wall */}
      <path d="M13 13h27.5l-3.4 15.6a3 3 0 0 1-2.9 2.4H16.8a3 3 0 0 1-2.9-2.2L10.5 13H13Z" fill={D} />
      {/* Basket front plump shell */}
      <path d="M12.2 12.2h27a2.2 2.2 0 0 1 2.1 2.7l-3 12.7a3.6 3.6 0 0 1-3.5 2.8H17.3a3.6 3.6 0 0 1-3.5-2.8l-3-12.7a2.2 2.2 0 0 1 1.4-2.7Z" fill={M} />
      {/* Basket inner sheen & vertical slots */}
      <path d="M13 15.4h25.4l-2.3 10.6a2.4 2.4 0 0 1-2.3 1.9H18.3a2.4 2.4 0 0 1-2.3-1.9L13 15.4Z" fill={S} />
      <rect x="18" y="17.8" width="2.5" height="7.6" rx="1.25" fill={D} opacity="0.55" />
      <rect x="24.3" y="17.8" width="2.5" height="7.6" rx="1.25" fill={D} opacity="0.55" />
      <rect x="30.6" y="17.8" width="2.5" height="7.6" rx="1.25" fill={D} opacity="0.55" />
      {/* Rim & handle */}
      <path d="M6.2 9.5h3.5c1.1 0 2 .7 2.3 1.8l4 18.8a3.2 3.2 0 0 0 3.1 2.5h15.5" fill="none" stroke={D} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="4.5" y="7.5" width="7.2" height="3.8" rx="1.9" fill={A} />
      {/* Sparkle accent */}
      <path d="M37.5 4.2 38.7 7.3l3.1 1.2-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.2 1.2-3.1Z" fill={A} />
      {/* Wheels */}
      <circle cx="19" cy="37.2" r="4.5" fill={D} />
      <circle cx="19" cy="37.2" r="2.6" fill={A} />
      <circle cx="19" cy="37.2" r="1.1" fill={H} />
      <circle cx="33" cy="37.2" r="4.5" fill={D} />
      <circle cx="33" cy="37.2" r="2.6" fill={A} />
      <circle cx="33" cy="37.2" r="1.1" fill={H} />
    </>
  ),

  gift: () => (
    <>
      <Shadow cx={24} cy={42} rx={15} ry={2.4} />
      {/* Bow loops in warm second tone */}
      <path d="M24 14.5c-2.8-6.4-9.5-8.5-11.2-4.6-1.5 3.4 3.4 6.5 11.2 4.6Z" fill={AD} />
      <path d="M24 13.8c-2.6-6-8.9-8-10.5-4.3-1.4 3.2 3.2 6 10.5 4.3Z" fill={A} />
      <path d="M24 14.5c2.8-6.4 9.5-8.5 11.2-4.6 1.5 3.4-3.4 6.5-11.2 4.6Z" fill={AD} />
      <path d="M24 13.8c2.6-6 8.9-8 10.5-4.3 1.4 3.2-3.2 6-10.5 4.3Z" fill={A} />
      <path d="M16.5 10.4c1.8-.3 4 .9 5.5 2.4" fill="none" stroke={H} strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
      <path d="M31.5 10.4c-1.8-.3-4 .9-5.5 2.4" fill="none" stroke={H} strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
      {/* Box body */}
      <rect x="9.5" y="21" width="29" height="18.8" rx="3.8" fill={D} />
      <rect x="9.5" y="21" width="14.5" height="18.8" rx="3.8" fill={M} />
      <rect x="19" y="21" width="10" height="18.8" fill={M} />
      <path d="M24 21h14.5v15a3.8 3.8 0 0 1-3.8 3.8H24V21Z" fill={D} opacity="0.32" />
      {/* Box lid */}
      <rect x="7" y="13.5" width="34" height="9" rx="3.2" fill={D} />
      <rect x="6.8" y="13" width="34.4" height="8" rx="3.2" fill={M} />
      <path d="M10 13h14v8H10a3.2 3.2 0 0 1-3.2-3.2v-1.6A3.2 3.2 0 0 1 10 13Z" fill={S} opacity="0.32" />
      {/* Vertical ribbon */}
      <rect x="20.6" y="13" width="6.8" height="26.8" rx="1.2" fill={A} />
      <rect x="24" y="13" width="3.4" height="26.8" fill={AD} opacity="0.24" />
      <rect x="21.6" y="14.2" width="1.6" height="24" rx="0.8" fill={H} opacity="0.45" />
      {/* Bow knot */}
      <rect x="20.2" y="10.8" width="7.6" height="5" rx="2.5" fill={AD} />
      <rect x="20.2" y="10.2" width="7.6" height="4.6" rx="2.3" fill={A} />
    </>
  ),

  clock: () => (
    <>
      <Shadow cx={24} cy={42} rx={13.5} ry={2.3} />
      {/* Little top chime ears */}
      <rect x="11" y="7" width="7.5" height="4.2" rx="2.1" transform="rotate(-32 14.7 9.1)" fill={A} />
      <rect x="29.5" y="7" width="7.5" height="4.2" rx="2.1" transform="rotate(32 33.2 9.1)" fill={A} />
      {/* Outer case */}
      <circle cx="24" cy="24.8" r="16.2" fill={D} />
      <circle cx="24" cy="23.6" r="16.2" fill={M} />
      {/* Glossy rim arc */}
      <path d="M12.5 16.2A14.2 14.2 0 0 1 28 10" fill="none" stroke={S} strokeWidth="2.8" strokeLinecap="round" opacity="0.4" />
      {/* Cream dial */}
      <circle cx="24" cy="23.6" r="12.2" fill={H} />
      <path d="M24 11.4a12.2 12.2 0 0 1 8.8 20.6" fill="none" stroke={S} strokeWidth="2.5" opacity="0.35" />
      {/* Warm hour dots */}
      <circle cx="24" cy="14.2" r="1.4" fill={A} />
      <circle cx="33.4" cy="23.6" r="1.4" fill={A} />
      <circle cx="24" cy="33" r="1.4" fill={A} />
      <circle cx="14.6" cy="23.6" r="1.4" fill={A} />
      {/* Clock hands */}
      <path d="M24 23.6V17" stroke={D} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M24 23.6l5.6 3.5" stroke={A} strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="23.6" r="2.3" fill={M} />
      <circle cx="24" cy="23.6" r="1" fill={H} />
    </>
  ),

  phone: () => (
    <>
      <Shadow cx={24} cy={41.8} rx={14} ry={2.3} />
      {/* Curved ring arcs in warm second tone */}
      <path d="M27.8 11.8a9 9 0 0 1 8.4 8.4" fill="none" stroke={A} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M28.8 6.4a14.4 14.4 0 0 1 12.8 12.8" fill="none" stroke={A} strokeWidth="3.2" strokeLinecap="round" opacity="0.72" />
      {/* Handset depth shadow */}
      <path d="M12.6 10.6c2.2-1.8 5.2-1.2 6.8 1.1l2.8 4.2c1.2 1.8 1 4.1-.5 5.6l-1.5 1.5a19 19 0 0 0 7.2 7.2l1.5-1.5c1.5-1.5 3.8-1.7 5.6-.5l4.2 2.8c2.3 1.6 2.9 4.6 1.1 6.8l-2.3 2.6c-2.2 2.4-5.7 3.2-8.8 1.9C19.6 38.4 11.6 30.4 7.7 21.3c-1.3-3.1-.5-6.6 1.9-8.8l3-1.9Z" fill={D} transform="translate(0 1.6)" />
      {/* Handset main body */}
      <path d="M12.6 10.2c2.2-1.8 5.2-1.2 6.8 1.1l2.8 4.2c1.2 1.8 1 4.1-.5 5.6l-1.5 1.5a19 19 0 0 0 7.2 7.2l1.5-1.5c1.5-1.5 3.8-1.7 5.6-.5l4.2 2.8c2.3 1.6 2.9 4.6 1.1 6.8l-2.3 2.6c-2.2 2.4-5.7 3.2-8.8 1.9C19.6 38 11.6 30 7.7 20.9c-1.3-3.1-.5-6.6 1.9-8.8l3-1.9Z" fill={M} />
      {/* Glossy highlight curve */}
      <path d="M11.6 15.6c-.7 2-.4 4.2.7 6.5 3.1 6.6 8.5 12 15.1 15.1" fill="none" stroke={S} strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
      {/* Cap buttons */}
      <circle cx="15.4" cy="14.2" r="2.2" fill={A} opacity="0.85" />
      <circle cx="34.2" cy="33.8" r="2.2" fill={A} opacity="0.85" />
    </>
  ),

  paper: () => (
    <>
      <Shadow cx={24} cy={42} rx={13} ry={2.2} />
      <path d="M12 6.8h20l6 6v25.6l-4.2-2.4-4.2 2.4-4.2-2.4-4.2 2.4-4.2-2.4L12 38.4V6.8Z" fill={D} opacity="0.35" transform="translate(0 1.4)" />
      <path d="M11.5 6h20l6.5 6.5V38l-4.4-2.5-4.4 2.5-4.4-2.5-4.4 2.5-4.4-2.5L11.5 38V6Z" fill={S} />
      <path d="M31.5 6v6.5H38L31.5 6Z" fill={M} />
      <rect x="16" y="13.5" width="11" height="3.2" rx="1.6" fill={M} />
      <rect x="16" y="20" width="17" height="2.6" rx="1.3" fill={L} opacity="0.45" />
      <rect x="16" y="25.2" width="12.5" height="2.6" rx="1.3" fill={L} opacity="0.45" />
      {/* Verified coin stamp */}
      <circle cx="34.2" cy="31.5" r="7.2" fill={AD} opacity="0.3" transform="translate(0 1)" />
      <circle cx="34.2" cy="30.8" r="7" fill={A} />
      <path d="m31 30.8 2.2 2.3 4.3-4.6" fill="none" stroke={H} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  new: () => (
    <>
      <Shadow cx={23} cy={41.5} rx={12} ry={2.1} />
      {/* Big faceted star */}
      <path d="M21 6.5 25.2 17.8 36.5 22 25.2 26.2 21 37.5 16.8 26.2 5.5 22l11.3-4.2L21 6.5Z" fill={D} opacity="0.3" transform="translate(0 1.4)" />
      <path d="M21 5.5 25.2 16.8 36.5 21 25.2 25.2 21 36.5 16.8 25.2 5.5 21l11.3-4.2L21 5.5Z" fill={M} />
      <path d="M21 5.5v31L16.8 25.2 5.5 21l11.3-4.2L21 5.5Z" fill={S} opacity="0.42" />
      {/* Warm accent small star */}
      <path d="M36 6.2 38 11.4 43.2 13.4 38 15.4 36 20.6 34 15.4 28.8 13.4 34 11.4 36 6.2Z" fill={A} />
      {/* Tiny third twinkle */}
      <path d="M34.8 29.2 36 32.3l3.1 1.2-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.2 1.2-3.1Z" fill={S} />
    </>
  ),

  bag: () => (
    <>
      <Shadow cx={24} cy={42} rx={14} ry={2.3} />
      {/* Handles */}
      <path d="M17.5 16.5v-4.2a6.5 6.5 0 0 1 13 0v4.2" fill="none" stroke={AD} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M17.5 15.8v-4.2a6.5 6.5 0 0 1 13 0v4.2" fill="none" stroke={A} strokeWidth="3" strokeLinecap="round" />
      {/* Bag gusset depth */}
      <path d="M10.5 15.5h27l2.5 20.6a4 4 0 0 1-4 4.4H12a4 4 0 0 1-4-4.4l2.5-20.6Z" fill={D} />
      {/* Bag front body */}
      <path d="M10.5 14.5h27l2.2 19.6a4 4 0 0 1-4 4.4H12.3a4 4 0 0 1-4-4.4l2.2-19.6Z" fill={M} />
      <path d="M10.5 14.5H24v24H12.3a4 4 0 0 1-4-4.4l2.2-19.6Z" fill={S} opacity="0.22" />
      {/* Top cuff rim */}
      <rect x="9.6" y="13.8" width="28.8" height="4.4" rx="2" fill={D} opacity="0.32" />
      {/* Check badge */}
      <circle cx="24" cy="27.5" r="7.2" fill={A} />
      <path d="m20.8 27.6 2.3 2.3 4.4-4.6" fill="none" stroke={H} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  tag: () => (
    <>
      <Shadow cx={24} cy={42} rx={12.5} ry={2.2} />
      <path d="M10 14a4 4 0 0 1 4-4h12l13 13a3.5 3.5 0 0 1 0 5L28 39a3.5 3.5 0 0 1-5 0L10 26V14Z" fill={D} />
      <path d="M9.5 13a4 4 0 0 1 4-4h12l13 13a3.5 3.5 0 0 1 0 5L27.5 38a3.5 3.5 0 0 1-5 0l-13-13V13Z" fill={M} />
      <circle cx="17.5" cy="17" r="3.4" fill={A} />
      <circle cx="17.5" cy="17" r="1.5" fill={H} />
    </>
  ),

  award: () => (
    <>
      <Shadow cx={24} cy={43} rx={11} ry={2} />
      <path d="m17 29-3 14 7-3.5L24 43l3-3.5 7 3.5-3-14" fill={D} />
      <circle cx="24" cy="20" r="13.5" fill={AD} />
      <circle cx="24" cy="19.2" r="12.5" fill={A} />
      <circle cx="24" cy="19.2" r="9.2" fill={M} />
      <path d="m24 12.6 2 4.1 4.5.6-3.3 3.2.8 4.5-4-2.1-4 2.1.8-4.5-3.3-3.2 4.5-.6 2-4.1Z" fill={H} />
    </>
  ),

  measure: () => (
    <>
      <Shadow cx={24} cy={42} rx={15} ry={2.2} />
      <rect x="6" y="17" width="36" height="15" rx="3.5" fill={D} />
      <rect x="6" y="16" width="36" height="14" rx="3.5" fill={A} />
      {[12, 18, 24, 30, 36].map((x, i) => <rect key={x} x={x} y="16" width="2" height={i % 2 === 0 ? 7.5 : 5} rx="1" fill={D} />)}
    </>
  ),
};

const ALIAS: Record<"warranty" | "return" | "pay" | "headset", keyof typeof ART> = {
  warranty: "shield",
  return: "back",
  pay: "card",
  headset: "help",
};

export const DRAWN: Record<OwnIconName, () => ReactNode> = {
  ...ART,
  warranty: ART.shield,
  return: ART.back,
  pay: ART.card,
  headset: ART.help,
};

const pxOf = (className?: string): number => {
  if (!className) return 48;
  const arb = className.match(/\bsize-\[(\d+)px\]/);
  if (arb) return Number(arb[1]);
  const scale = className.match(/\bsize-(\d+(?:\.\d+)?)\b/);
  if (scale) return Number(scale[1]) * 4;
  return 48;
};

/** 3D glaze-tinted WebP for marks at 28 px or larger; drawn SVG for smaller sizes and fallback. */
export function OwnIcon({ mark, className, bare = false, size }: { mark: OwnIconName; className?: string; bare?: boolean; size?: number }) {
  const key = (mark in ALIAS ? ALIAS[mark as keyof typeof ALIAS] : mark) as ShopIconName;
  const draw = ART[key] ?? ART.shield;
  const px = size ?? pxOf(className);
  const pic = px >= 28 ? SHOP_ICONS[key] : undefined;
  const inner = pic ? (
    <img
      src={pic.src}
      srcSet={pic.srcSet}
      sizes={`${Math.max(28, Math.round(px))}px`}
      width={pic.width}
      height={pic.height}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{ filter: GLAZE_URL }}
      className={cn("own-icon-3d object-contain", bare ? cn("shrink-0", className) : "size-[84%]")}
    />
  ) : (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("own-icon-svg", bare ? cn("shrink-0", className) : "size-[74%]")}>
      {draw()}
    </svg>
  );
  return bare
    ? inner
    : (
      <span aria-hidden="true" className={cn("own-icon-plate grid shrink-0 place-items-center rounded-card bg-tint", className)}>
        {inner}
      </span>
    );
}
