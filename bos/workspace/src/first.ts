// origin: siso build. What the workspace opens with the very first time, on a server or in a browser. An app writes its own here.
import type { Held } from './base/model.ts'
import { bare } from './bare.ts'

import { enroll } from './agents/enroll.ts'

export function first(): Held {
  return enroll(bare())
}
