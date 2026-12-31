// origin: siso build. Single-file look override hook for a business (`own/look.css` and `own/style.json`).
// Dropping `own/look.css` (e.g. `@layer theme-override { :root { --ref-accent: ...; } }`) overrides the entire
// workspace palette, typography, radii and shadows in one file without editing core.
/// <reference types="vite/client" />

// Auto-load a client's single-file look stylesheet when present beside `src/`. No-op when absent.
import.meta.glob('../../own/look.css', { eager: true })

const STYLE_FILES = import.meta.glob<unknown>('../../own/style.json', { eager: true, import: 'default' })

/** Returns the parsed contents of `own/style.json` when present in a client app, else undefined. */
export const ownStyleOverride = (): unknown => Object.values(STYLE_FILES)[0]
