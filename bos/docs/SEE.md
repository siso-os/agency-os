# Look at a page

Use Node 22.18 or newer, the development dependencies and Chrome. Set
`AGENT_BROWSER_EXECUTABLE_PATH` if Chrome is installed elsewhere. From the kit use
`node bos/bin/see.mjs` in place of `npm run see --`.

```sh
npm run see -- pages
npm run see -- open orders --phone --dark --lang vi --as staff
npm run see
npm run see -- open till --phone
npm run see -- type "Name, code or scan" "sofa"
npm run see -- press Escape
npm run see -- click "Scan"
npm run see -- back
npm run see -- shot /tmp/till.png
npm run see -- walk orders
npm run see -- close
```

Each open starts a fresh in-memory shop using this workspace's pages. Default is
owner, English, desktop and light. Use names or refs like `@e12` from the latest
read. Repeated names need refs. The browser and server close after three idle
minutes. A shot defaults to `see.png`. Review pictures before sharing.

Walk adds the module's own `walk.ts` fixture rows to the shop, opens the page
and runs the page checks. A missing fixture, broken row or failed browser check
exits nonzero. These fixtures describe records, not a sequence of presses.
Small targets (44px phone, 24px desktop), text clipping and contrast estimates
are hints. Gradients and translucent backgrounds need a human look.

Only `open <page> --here` reads a real app. It needs an already signed-in
local server on port 4600 (or `SEE_PORT`) and `SEE_COOKIE_FILE` pointing to a
private file (mode 600) containing the Cookie header value. Keep it outside the
project. Only GET /api/hello and /api/all are read, with the signed-in person's
permissions. For the Stock drawer, add `--item <visible-row-id>` to `open stock --here`. The snapshot stays in memory. Only read, shot and close work on it.
Treat output and pictures as private business data.

## Phone sale trial

On a 390 × 844 viewport in a newly generated workspace, Till listed the emerald
three-seat sofa at $899.00 with two left. Clicking the sofa revealed
`1 product $899.00 See basket`. The basket offered `Take payment`, then the
Payment dialog offered Cash and `Take payment · $899.00`. The first run in the
kit exposed a React hook error as payment emptied the basket. With the payment
hooks moved before the empty state, both the kit and the generated app showed
`Sold`, `Next sale` and `Print`. The generated receipt read 1-0360, cash $899.00.
There was one sofa left. The checks flagged clipped product labels, a 43 × 44
All tab and a possible low contrast More label.

A separate fresh agent given the phone sale task and only the generated app's
notes found the command unaided, opened Till, put the sofa in the basket and
closed the browser. Its shell denied a piped command to open the basket. That
trial demonstrated discovery and the first click only.
