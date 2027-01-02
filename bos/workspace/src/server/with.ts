// origin: siso build. What this server has besides the workspace. `hands`: what agents can do at /mcp. `ask`: a model that answers
// from what was found; its key stays here. `who`: your own sign-in, in place of links. `own`: the
// servers of this business's own blocks (own.ts). `style`: the look it was given (own-style.ts). `extensions`: what was laid in `packages/`
// (extensions-found.ts), and with it what one country has besides (its transfer codes, carriers, addresses); only a house with that country's money gets that.
import { hands } from '../hands/mcp.ts'
import { pagesOf } from '../roles/pages.ts'
import { handsOf } from './own.ts'
import type { Serving } from './server.ts'
import { servicesOf } from './extensions.ts'
import { extensionsHere } from './extensions-found.ts'
import { ownDoors } from './own-doors.ts'
import { ownStyle } from './own-style.ts'
import { sees } from './sight.ts'

const own = ownDoors(), extensions = extensionsHere()
export const WITH: Pick<Serving, 'hands' | 'ask' | 'who' | 'own' | 'style' | 'countryPack' | 'extensions'> = {
  hands: (request, agent, box) => hands(request, agent, box, sees, handsOf(own, box, agent, (one) => pagesOf(box, one), !!box.app)),
  own,
  style: ownStyle(),
  extensions,
  ...servicesOf(extensions),
}
