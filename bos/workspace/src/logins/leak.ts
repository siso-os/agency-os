// origin: siso build. A key that opens something, written where others read it: a chat, a page, a note. Whoever can read it could use it, and
// the log keeps every word for good. So it is not taken in, and the answer says where keys belong. What a key looks like is Bedrock's
// list (`packages/secrets`), the one that keeps keys out of our own code as well.
import { findSecrets } from '../server/foundation.ts'
import type { World } from '../base/line.ts'
import type { Change, Lang } from '../base/model.ts'

/** A signed address has one of these in it, and people send such addresses to each other for a reason. */
const PASSED_ON = new Set(['jwt'])
const NAMES: Record<string, string> = { 'github-token': 'GitHub', 'aws-access-key': 'AWS', 'slack-token': 'Slack', 'stripe-live-key': 'Stripe', 'google-api-key': 'Google', 'npm-token': 'npm', 'anthropic-key': 'Anthropic', 'openai-key': 'OpenAI', 'cloudflare-api-token': 'Cloudflare' }

/** Whose key the edit brings in: a name, or '' for one that says of nobody. Undefined when there is none, or it stood there before. What a
 *  customer writes to the house is taken as it comes: a message refused is a message lost. */
export function leaked(held: World, changes: Pick<Change, 'by' | 'was' | 'now'>[]): string | undefined {
  for (const { by, was, now } of changes) {
    if (!now || !held.one('person', by)) continue
    const added = findSecrets(JSON.stringify(now)).filter(({ id }) => !PASSED_ON.has(id))
    if (!added.length) continue
    const previous = new Set(was ? findSecrets(JSON.stringify(was)).map(({ match }) => match) : [])
    for (const { id, match } of added) if (!previous.has(match)) return NAMES[id] ?? ''
  }
  return undefined
}
export const leakSays = (whose: string, lang: Lang) => (lang === 'vi'
  ? `Trong này có khoá bí mật${whose && ` của ${whose}`}. Ai đọc được cũng dùng được, và lịch sử giữ lại mãi. Hãy cất khoá ở Mọi người › Tài khoản.`
  : `There is a secret ${whose && `${whose} `}key in this. Whoever reads it could use it, and the history keeps it for good. Put it under People › Logins instead.`)
