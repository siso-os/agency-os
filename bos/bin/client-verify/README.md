# Check a client’s routes and primary buttons

Run from the Agency OS kit root after installing its dependencies. Use Node 24 or newer
and Chrome or Chromium. Set `CHROME_PATH` if the browser is outside the usual locations.

```sh
node bos/bin/client-verify/client-doors-and-buttons.mjs
npx vitest run --project blocks --maxWorkers=1 bos/test/client-doors-and-buttons.test.ts
```

In a generated workspace with the updated kit, run
`node blocks/bos/bin/client-verify/client-doors-and-buttons.mjs`.
This is a standalone check. It does not change the steps in `npm run check`.

The command takes no arguments. It builds the workspace with the synthetic shop from
`prove-screens`, starts the workspace server on a free port on `127.0.0.1`, and opens one
headless Chrome. It removes the temporary build and SQLite store on exit. Both JSON
verdicts must be `held` for exit code zero. A missing browser, missing action or unmeasured
check fails the run.

## What it measures

- **HTTP** — The production `answering` and `onNode` handlers serve the built page and API.
  The declared public reads are `/` and `/health`. The signed-out reads of `/api/boot`,
  `/api/all` and `/api/byhand` must return 401. The check verifies response headers and
  rejects error traces and unexpected redirects. Two synthetic seats sign in through
  `/api/door`. Each gets its own identity and room list. Only the owner can open
  `/api/byhand`. A signed-out write to `/api/changes` must return 401 and both malformed
  JSON and a wrongly shaped change must return 400 when signed in.
- **Buttons** — The presser visits Orders, Money and Customers at 1440 × 900. It presses
  every visible, enabled `.ws-do` action on each opening screen, starting fresh for each
  press. New order, New invoice and Add customer must reach their destination. Other
  actions must change the URL, dialog count or accessible content. Browser errors,
  failed requests and no-ops fail the check. The rendered sample uses the standard
  `prove-screens` in-memory data source. The HTTP check exercises SQLite separately.

Extend the declarations and expected outcomes in [the client check](client-doors-and-buttons.mjs)
when adding a view or route. Coverage is limited to the journeys listed above.

## Bedrock sources

The [read-only route contracts](https://github.com/siso-os/siso-ecosystem/blob/v3.42.1/packages/ui-verify/route-contracts.ts)
are adapted to accept an in-memory declaration and check response bodies without printing them.
The kit’s existing [button presser](https://github.com/siso-os/siso-ecosystem/tree/v3.42.1/packages/ui-verify/press)
provides discovery, real input, settling and browser diagnostics. Both are MIT licensed.

```text
MIT License

Copyright (c) 2026 SISO Ecosystem Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
