# Rules for a business with several roles

Six rules as plain functions. No route, no database and no clock in them: the caller hands in what it knows and stores what comes back.
A refusal is a `Refusal` with a `code` that never changes. Run on a server; `purposeUploads` uses `node:crypto`.

| Take | For | It refuses |
|---|---|---|
| `clientScope` | A team sees only its clients, in lists, counts, totals, search and news | Hidden rows leave before anything is counted, matched or cut into pages. A hidden id and one that never was answer alike |
| `offboarding` | Somebody leaves: sign-in off in one step, every other service followed until it proves it let go | "Signed out everywhere" without a receipt from each service |
| `purposeUploads` | Files over 25 MB, in pieces, each for a named purpose | The wrong type, first bytes that say something else, one byte too many, a file that is two things at once |
| `payouts` | Staff show what they sold, somebody else says yes, then it is payable | No evidence, evidence used before or swapped, approving your own |
| `settlement` | An invoice for a share of a period's sales, in several currencies, and its settlement | A rate that is too old when it is made or when it is settled (`STALE_FX_RATE`) |
| `consentGate` | Asks for consent again right before each step of a job that waited | Consent taken back, too weak for the place, or not readable. An unknown place is closed |

```ts
import { clientScope, consentGate } from '../enterprise/index.ts'

const scope = clientScope.scopeOf(member, assignments, Date.now())   // for each request, never kept
const page = clientScope.search(scope, rows, words, row => row.title)

const out = await consentGate.runGated(job, [() => send(message)], live, { DE: 'double_opt_in', VN: 'opt_in' })
if (out.state === 'aborted' && !out.retry) await drop(job, out.why)
```

What already runs in the app stays where it is: `server/purpose-upload.ts` takes files in, and `revshare` does the arithmetic `settlement`
stands on. Nothing in the app calls these six yet; a module that takes one in brings its own storage and its own page.

`offboarding` needs two things of its store. `commit` writes the ledger and shuts sign-in in ONE transaction. `read` answers null once
the person has been let back in, so the next leaving starts a new ledger.
