// origin: siso build. Twelve clean monoline SVG shot-framing drawings for Studio briefs and phone filming.
// Uses currentColor at 1.5px stroke so light and dark themes both read clearly.
import type { ShotFrame } from '../base/model.ts'

export function ShotArt({ frame, className }: { frame: ShotFrame; className?: string }) {
  return (
    <svg
      viewBox="0 0 80 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Frame guide */}
      <rect x="6" y="6" width="68" height="88" rx="6" opacity="0.22" />
      {frame === 'stand' ? (
        <>
          <line x1="14" y1="84" x2="66" y2="84" opacity="0.4" />
          <circle cx="40" cy="24" r="7" />
          <path d="M29 52 L31 37 Q40 33 49 37 L51 52" />
          <path d="M33 52 L32 84 M47 52 L48 84 M40 52 L40 66" />
        </>
      ) : frame === 'close' ? (
        <>
          <circle cx="40" cy="44" r="18" />
          <path d="M16 90 Q40 68 64 90" />
          <path d="M22 22 L28 22 M22 22 L22 28 M58 22 L52 22 M58 22 L58 28" opacity="0.45" />
        </>
      ) : frame === 'hands' ? (
        <>
          <rect x="26" y="34" width="28" height="32" rx="4" opacity="0.55" />
          <path d="M14 70 L28 54 M28 54 L34 60" />
          <path d="M66 70 L52 54 M52 54 L46 60" />
          <path d="M20 76 L32 62 M60 76 L48 62" />
        </>
      ) : frame === 'shoulder' ? (
        <>
          <path d="M6 94 Q12 62 34 60 Q46 62 50 94" opacity="0.45" />
          <circle cx="24" cy="44" r="12" opacity="0.45" />
          <circle cx="52" cy="36" r="9" />
          <path d="M40 68 Q52 52 68 64" />
        </>
      ) : frame === 'wide' ? (
        <>
          <line x1="10" y1="74" x2="70" y2="74" opacity="0.45" />
          <rect x="14" y="28" width="16" height="46" rx="2" opacity="0.3" />
          <rect x="52" y="36" width="14" height="38" rx="2" opacity="0.3" />
          <circle cx="40" cy="52" r="4" />
          <path d="M36 74 L37 59 L43 59 L44 74" />
        </>
      ) : frame === 'medium' ? (
        <>
          <circle cx="40" cy="30" r="10" />
          <path d="M22 92 L24 52 Q40 44 56 52 L58 92" />
          <line x1="14" y1="76" x2="66" y2="76" opacity="0.35" strokeDasharray="3 3" />
        </>
      ) : frame === 'detail' ? (
        <>
          <rect x="20" y="28" width="40" height="44" rx="5" />
          <circle cx="40" cy="50" r="11" />
          <path d="M16 18 L24 18 M16 18 L16 26 M64 18 L56 18 M64 18 L64 26 M16 82 L24 82 M16 82 L16 74 M64 82 L56 82 M64 82 L64 74" opacity="0.55" />
        </>
      ) : frame === 'top' ? (
        <>
          <rect x="18" y="22" width="44" height="56" rx="4" opacity="0.35" />
          <circle cx="34" cy="44" r="9" />
          <rect x="46" y="34" width="10" height="24" rx="2" />
          <circle cx="44" cy="64" r="4" />
          <path d="M28 64 L36 64" />
        </>
      ) : frame === 'low' ? (
        <>
          <path d="M8 86 L34 18 M72 86 L46 18" opacity="0.35" />
          <circle cx="40" cy="34" r="8" />
          <path d="M24 88 L30 46 Q40 42 50 46 L56 88" />
        </>
      ) : frame === 'walk' ? (
        <>
          <line x1="12" y1="84" x2="68" y2="84" opacity="0.35" />
          <circle cx="40" cy="28" r="7" />
          <path d="M32 52 L34 39 L46 39 L48 52" />
          <path d="M35 52 L28 84 M45 52 L54 84" />
          <path d="M16 42 L26 42 M22 38 L26 42 L22 46" opacity="0.6" />
        </>
      ) : frame === 'mirror' ? (
        <>
          <rect x="16" y="16" width="48" height="68" rx="24" opacity="0.55" />
          <circle cx="40" cy="36" r="8" />
          <path d="M28 74 Q40 50 52 74" />
          <rect x="48" y="42" width="7" height="12" rx="1.5" />
        </>
      ) : (
        <>
          <line x1="40" y1="10" x2="40" y2="90" opacity="0.55" />
          <circle cx="24" cy="38" r="7" />
          <path d="M13 78 Q24 52 35 78" />
          <circle cx="56" cy="38" r="7" />
          <path d="M45 78 Q56 52 67 78" />
        </>
      )}
    </svg>
  )
}
