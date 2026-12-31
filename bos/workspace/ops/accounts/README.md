# Accounts runner for Agency OS

This is a local demonstration. It has no public port and accepts only paired, made-up Paper Moon mailboxes. Do not enrol real accounts. Each active house and login has its own Chromium process, a blank page with network access disabled and a single synthetic mailbox challenge. Closing the view, signing out, rotating the password, losing access or reaching the three-minute deadline closes the browser. The view is read-only.

Run from the kit root with Node 22, the installed workspace packages and local Chromium.

```sh
ACCOUNTS_BROWSER=1 node_modules/.bin/vitest run --maxWorkers=1 --no-file-parallelism bos/test/workspace-account-sessions.test.ts --reporter=verbose
```

The last test pairs the child, creates a fake login on a disposable SQLite workspace, puts the synthetic password in its sealed vault, opens a session as a named colleague, checks that frames change, removes access and verifies the screen is gone. CHROMIUM can point at another installed Chromium binary.

## Host binding

Both serve and openServer accept an optional accounts entry. Give each house its own runner and its own Spend store. In a test host, call pairedRunner(house, fixtures) from paired.mjs and await runner.connected before starting the workspace. The fixtures array contains account, mailbox and a synthetic password chosen by the test. Use an account ID matching an existing login, for example studio, and a mailbox such as studio@papermoon.example. Pairing creates a fresh key inside the process and binds it to the inherited IPC channel. No key belongs in a command line or a browser. Close the workspace first, then await runner.close() before exiting.

The server accepts this shape, with accountCosts from spend/src/accounts.ts and month in the house's calendar.

```ts
const accounts = {
  house,
  runner,
  spend: async () => accountCosts(await spendStore.month(month())),
}
```

Without `spend` an owner writes on the account itself what it costs, each month or year, and a day it renews on (`accounts/price.ts`); that is what a workspace
started with `start.ts` does today. A commitment that Spend knows goes before it.

Omit runner when no browser is available. The account record stores a Spend commitment ID. Monthly amounts and next renewals come from the current projection. The projection is filtered by access before being returned. House owners assign a private seat to the keeper of an unshared login and enter usage for its month. This version has no provider usage sync.

The built-in Paper Moon preview uses a sample Spend projection and runs offline. Open the agency sample with ?as=agency&fresh#/accounts. A keeper can manage passwords in People. Shared users who previously copied passwords now open sessions by default. An owner can deliberately restore reveal and copy for a single login after reviewing its access list. A private seat cannot opt into sharing.

## Agent operation

An active agent with a job calls report with job, account and its turn if one is held. The account value is the login ID. This asks to count unread messages only. The keeper sees the request in Approvals and Accounts. It expires in five minutes. The keeper's decision consumes the request before the browser starts. Reporting the same account and job again returns its status or the count. The agent never receives the password, code or screen address. Keep the workspace audit when investigating use. Browser access and agent use are recorded separately from password reveals.

The runner and its parent are trusted processes. Possession of the pairing key alone cannot attach another process. Compromise of the paired process itself breaks that boundary. The sample accepts no remote URL, mailbox credentials, keyboard input or arbitrary agent instruction.
