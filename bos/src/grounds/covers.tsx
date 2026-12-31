// origin: siso build
// Eight bold, simple covers tuned to hold crisp proportions at both 1200x160 and 340x120.
import { useId, type ReactElement } from 'react'
import type { CoverGroundName } from './types.ts'

function CoverArchway(): ReactElement {
  return (
    <div className="gr-cv gr-cv-archway" aria-hidden="true">
      <svg className="gr-cv-right" viewBox="0 0 360 160" preserveAspectRatio="xMaxYMax meet">
        {/* Three modernist arched niches receding to the right */}
        <path d="M56 160 V78 a42 42 0 0 1 84 0 V160 Z" className="gr-cv-niche-1" />
        <path d="M164 160 V62 a46 46 0 0 1 92 0 V160 Z" className="gr-cv-niche-2" />
        <path d="M280 160 V50 a42 42 0 0 1 84 0 V160 Z" className="gr-cv-niche-3" />
        {/* Inner top-left light reveal */}
        <path d="M68 160 V80 a30 30 0 0 1 60 0 V160 Z" className="gr-cv-reveal" />
        <path d="M178 160 V64 a32 32 0 0 1 64 0 V160 Z" className="gr-cv-reveal" />
        <path d="M292 160 V52 a30 30 0 0 1 60 0 V160 Z" className="gr-cv-reveal" />
        {/* Gold keystones */}
        <circle cx="98" cy="24" r="4" className="gr-cv-gold" />
        <circle cx="210" cy="14" r="4.5" className="gr-cv-gold" />
        <line x1="0" y1="158.5" x2="360" y2="158.5" className="gr-cv-hair" strokeWidth="1.5" />
      </svg>
    </div>
  )
}

function CoverFolio(): ReactElement {
  return (
    <div className="gr-cv gr-cv-folio" aria-hidden="true">
      {/* Registration crop marks */}
      <svg className="gr-cv-corner-tl" viewBox="0 0 28 28"><path d="M12 4v8H4" fill="none" className="gr-s-muted" strokeWidth="1" /></svg>
      <svg className="gr-cv-corner-bl" viewBox="0 0 28 28"><path d="M12 24v-8H4" fill="none" className="gr-s-muted" strokeWidth="1" /></svg>
      {/* Right-anchored vertical ribbon rule + blind-embossed letterpress seal */}
      <svg className="gr-cv-right" viewBox="0 0 320 160" preserveAspectRatio="xMaxYMid meet">
        <rect x="242" y="0" width="18" height="160" className="gr-f-tint-3" />
        <rect x="260" y="0" width="4" height="160" className="gr-f-gold-soft" />
        {/* Folded corner triangle */}
        <polygon points="278,0 320,0 320,42" className="gr-f-tint-2" />
        <polygon points="278,0 278,42 320,42" className="gr-f-surface" />
        <path d="M278 0 V42 H320" fill="none" className="gr-s-line" strokeWidth="1" />
        {/* Circular blind-embossed seal */}
        <circle cx="194" cy="80" r="36" className="gr-f-tint-1" />
        <circle cx="194" cy="80" r="30" fill="none" className="gr-s-action-soft" strokeWidth="1.2" strokeDasharray="3 4" />
        <circle cx="194" cy="80" r="19" fill="none" className="gr-s-rim" strokeWidth="1.4" />
        <path d="M186 80h16M194 72v16" fill="none" className="gr-s-gold" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </div>
  )
}

function CoverMonolith(): ReactElement {
  return (
    <div className="gr-cv gr-cv-monolith" aria-hidden="true">
      <svg className="gr-cv-right" viewBox="0 0 380 160" preserveAspectRatio="xMaxYMax meet">
        {/* Bold stepped brutalist terraces lit from top left */}
        <polygon points="88,160 120,118 228,118 228,160" className="gr-cv-step-1" />
        <polygon points="154,160 184,78 296,78 296,160" className="gr-cv-step-2" />
        <polygon points="232,160 258,34 380,34 380,160" className="gr-cv-step-3" />
        {/* Crisp top-left light planes */}
        <polygon points="120,118 184,118 172,130 108,130" className="gr-cv-lit" />
        <polygon points="184,78 248,78 238,90 176,90" className="gr-cv-lit" />
        <polygon points="258,34 380,34 380,46 250,46" className="gr-cv-lit" />
        {/* One warm gold edge bar */}
        <rect x="256" y="32" width="68" height="4" rx="2" className="gr-cv-gold" />
      </svg>
    </div>
  )
}

function CoverHorizon(): ReactElement {
  return (
    <div className="gr-cv gr-cv-horizon" aria-hidden="true">
      <svg className="gr-cv-right" viewBox="0 0 260 160" preserveAspectRatio="xMaxYMax meet">
        <circle cx="154" cy="96" r="40" className="gr-f-gold-soft" />
        <circle cx="154" cy="96" r="58" fill="none" className="gr-s-gold-faint" strokeWidth="1.2" />
        <path d="M52 42h28M68 58h16M196 32h24" fill="none" className="gr-s-line" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      <svg className="gr-cv-bottom" viewBox="0 0 1200 120" preserveAspectRatio="none">
        <path d="M0 78 C240 42 520 96 820 56 C980 34 1110 52 1200 44 V120 H0 Z" className="gr-f-tint-2" />
        <path d="M0 94 C290 62 590 110 910 72 C1050 56 1140 70 1200 64 V120 H0 Z" className="gr-f-tint-3" />
      </svg>
    </div>
  )
}

function CoverBlueprint(): ReactElement {
  const id = useId().replace(/:/g, '')
  return (
    <div className="gr-cv gr-cv-blueprint" aria-hidden="true">
      <svg className="gr-cv-full" width="100%" height="100%">
        <defs>
          <pattern id={`bp-${id}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M24 0H0V24" fill="none" className="gr-cv-grid" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#bp-${id})`} />
      </svg>
      {/* Crisp scale ruler hugging bottom edge */}
      <svg className="gr-cv-ruler" width="100%" height="14">
        <defs>
          <pattern id={`rl-${id}`} width="64" height="14" patternUnits="userSpaceOnUse">
            <line x1="0" y1="2" x2="0" y2="14" className="gr-cv-hair" strokeWidth="1" />
            <line x1="16" y1="8" x2="16" y2="14" className="gr-cv-hair" strokeWidth="0.8" />
            <line x1="32" y1="5" x2="32" y2="14" className="gr-cv-hair" strokeWidth="0.9" />
            <line x1="48" y1="8" x2="48" y2="14" className="gr-cv-hair" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="100%" height="14" fill={`url(#rl-${id})`} />
      </svg>
      {/* Right-anchored compass construction geometry */}
      <svg className="gr-cv-right" viewBox="0 0 280 160" preserveAspectRatio="xMaxYMid meet">
        <g fill="none" className="gr-cv-hair">
          <circle cx="196" cy="80" r="66" strokeWidth="1.2" />
          <circle cx="196" cy="80" r="46" strokeWidth="1" strokeDasharray="5 5" />
          <circle cx="196" cy="80" r="24" strokeWidth="1.1" />
          <line x1="112" y1="80" x2="276" y2="80" strokeWidth="0.9" strokeDasharray="4 4" />
          <line x1="196" y1="6" x2="196" y2="154" strokeWidth="0.9" strokeDasharray="4 4" />
          <rect x="163" y="47" width="66" height="66" strokeWidth="0.9" />
        </g>
        <circle cx="196" cy="80" r="4" className="gr-cv-gold" />
      </svg>
    </div>
  )
}

function CoverBookmark(): ReactElement {
  return (
    <div className="gr-cv gr-cv-bookmark" aria-hidden="true">
      {/* Row of archival linen book spines leaning gently on the right */}
      <svg className="gr-cv-right" viewBox="0 0 280 160" preserveAspectRatio="xMaxYMax meet">
        <g transform="rotate(-7 92 160)">
          <rect x="74" y="28" width="24" height="140" rx="3" className="gr-f-tint-1" />
          <rect x="74" y="48" width="24" height="5" className="gr-f-tint-3" />
          <rect x="74" y="128" width="24" height="4" className="gr-f-gold-soft" />
        </g>
        <rect x="108" y="12" width="30" height="154" rx="3" className="gr-f-tint-3" />
        <rect x="108" y="34" width="30" height="8" className="gr-f-surface" />
        <rect x="108" y="122" width="30" height="5" className="gr-f-gold-soft" />
        <rect x="144" y="26" width="26" height="140" rx="3" className="gr-f-tint-2" />
        <rect x="144" y="54" width="26" height="4" className="gr-f-tint-4" />
        <rect x="176" y="8" width="32" height="158" rx="3" className="gr-f-tint-4" />
        <rect x="176" y="30" width="32" height="6" className="gr-f-gold-soft" />
        <rect x="176" y="114" width="32" height="4" className="gr-f-surface" />
        <g transform="rotate(4 226 160)">
          <rect x="214" y="34" width="28" height="134" rx="3" className="gr-f-tint-2" />
          <rect x="214" y="58" width="28" height="6" className="gr-f-tint-4" />
        </g>
        <rect x="248" y="22" width="24" height="144" rx="3" className="gr-f-tint-3" />
      </svg>
    </div>
  )
}

function CoverCanopy(): ReactElement {
  return (
    <div className="gr-cv gr-cv-canopy" aria-hidden="true">
      <svg className="gr-cv-right" viewBox="0 0 320 160" preserveAspectRatio="xMaxYMid meet">
        {/* Bold mid-century botanical arcs */}
        <path d="M180 160 C176 74 234 12 320 2 V160 Z" className="gr-cv-niche-1" />
        <path d="M114 160 C114 102 158 58 216 58 C216 116 172 160 114 160 Z" className="gr-cv-niche-2" />
        <path d="M214 160 C216 114 258 78 320 74 V160 Z" className="gr-cv-niche-3" />
        <path d="M204 0 C206 42 238 72 280 72 C280 30 248 0 204 0 Z" className="gr-cv-niche-2" />
        {/* Delicate stem curves */}
        <path d="M116 158 C148 124 182 92 214 60" fill="none" className="gr-cv-hair" strokeWidth="1.2" />
        <circle cx="152" cy="48" r="9" className="gr-cv-gold" />
        <circle cx="242" cy="44" r="4" className="gr-cv-reveal" />
      </svg>
    </div>
  )
}

function CoverRibbon(): ReactElement {
  return (
    <div className="gr-cv gr-cv-ribbon" aria-hidden="true">
      <svg className="gr-cv-right" viewBox="0 0 360 160" preserveAspectRatio="xMaxYMid meet">
        {/* Continuous pleated cloth ribbon folding cleanly from left-bottom up to right-top */}
        <polygon points="104,160 176,0 238,0 166,160" className="gr-f-tint-2" />
        <polygon points="176,0 238,0 278,160 216,160" className="gr-f-tint-4" />
        <polygon points="216,160 288,0 350,0 278,160" className="gr-f-tint-3" />
        {/* Crisp crease & subtle warm gold selvedge stitch */}
        <line x1="176" y1="0" x2="104" y2="160" className="gr-s-rim" strokeWidth="1.8" />
        <line x1="238" y1="0" x2="278" y2="160" className="gr-s-gold" strokeWidth="2.2" />
        <line x1="216" y1="160" x2="288" y2="0" className="gr-s-rim" strokeWidth="1.4" />
      </svg>
    </div>
  )
}

export function CoverGroundArt({ name }: { name: CoverGroundName }): ReactElement {
  switch (name) {
    case 'cover-archway': return <CoverArchway />
    case 'cover-folio': return <CoverFolio />
    case 'cover-monolith': return <CoverMonolith />
    case 'cover-horizon': return <CoverHorizon />
    case 'cover-blueprint': return <CoverBlueprint />
    case 'cover-bookmark': return <CoverBookmark />
    case 'cover-canopy': return <CoverCanopy />
    case 'cover-ribbon': return <CoverRibbon />
  }
}
