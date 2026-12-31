# An app that runs already

A business that comes to the Agency OS often has an app of its own, and people work in it all day. It is not copied: a copy
goes stale while the app goes on being worked on. It goes on running where it is, and all of its screens stand in the workspace.
Then its screens move over one at a time, and nobody has to notice which is which.

## Day one: all of it

Two files of one line in the business's own folder. The name of the folder is the name of the place.

```tsx
// own/shop/block.tsx
import { Store } from 'lucide-react'
import { running } from '../../src/own/running.ts'
export default running((t) => ({ id: 'shop', label: t('Shop', 'Cửa hàng'), icon: <Store /> }))
```

```ts
// own/shop/server.ts
import { running } from '../../src/server/running.ts'
export default running({ at: process.env.SHOP_AT ?? 'http://127.0.0.1:3400', key: process.env.SHOP_KEY })
```

What that gives, without a change to the app:

- **Every screen at an address that can be sent.** `/boats/7?tab=late` there is `/#/shop/boats/7?tab=late` here. An old link to
  `/boats/7` opens here too. Reload, back and forward are the app's own steps.
- **The whole window**, on a desk and on a phone, with its own menu. A small tab at the edge brings our places back (it can be
  dragged; Ctrl Shift K searches everything). While somebody is elsewhere the app stays as it was, half a sentence and all.
- **An app with its own brand, search, notifications and navigation** can set `ownFrame: true` in `running()`.
  A row above the app holds links to the other places you can use. On a phone, tap Workspace to open the list.
  It takes space above the app, so the edge tab never covers the app and only its own bottom bar is visible.
  If the app drops its brand on phones, use `ownFrame: { brandOnPhone: true }` to put it in that row.
  This takes precedence over `alone` and `whole`. Workspace controls return on its other pages.
- **The search finds its screens** by the names in its own menu, which is read while it is open. `screens: [['/boats', 'Boats']]`
  in `block.tsx` names some before anybody has been there.
- **Everything it does over the net**: files up and down, news that comes by itself (`EventSource`, WebSocket), a window to print in.
- **Its own menu may go** (`away: ['#side', '.top-bar']`): its screens then stand in our frame. Where that leaves a hole in its page,
  `away` takes the lines of CSS themselves.
- **Pages for customers** that open without a sign-in there do so here when they are named: `open: ['/invoice', '/track']`. They
  stand by themselves, and their `/api/…` calls have to be named too. Everything else asks for a sign-in first.

## One sign-in

When the business already manages staff accounts, let its app handle sign-in.

```ts
export default running({ at: 'http://127.0.0.1:3400', login: {
  signIn: '/api/login', current: '/api/me', cookie: 'session',
  signOut: '/api/logout', device: 'trusted_device', owner: process.env.APP_OWNER,
  second: { path: '/api/login/code', cookie: 'pending', field: 'code' }, // optional
} })
```

Use one provider on loopback or HTTPS. It accepts JSON with `username` and `password`, sets a session cookie,
and returns a unique, permanent `username` from the current-account endpoint. An app that uses other words names
them: `field: 'email'` is what its sign-in calls the name, `who: 'data.user.email'` is where its current-account
reply says who is in. That value is also the name people type, and what a member is bound by. Never reuse it or
change the identity source behind a block: when the app lets an address be changed, the person arrives as a new member. If the app requires another step, configure the pending cookie and code endpoint.
The pending cookie must be issued only after a correct password. In a session that already completed sign-in,
a fresh challenge confirms the password for sensitive actions. Initial sign-in still requires the code.
The app must enforce account limits on its server and reject disabled sessions on every request.

First sign-in creates a member. Only the server setting `owner` can bind a login to the existing workspace
owner, even if that login joined as a member earlier. An email or a display name cannot redirect a binding.
The owner can still use an emergency link. Other staff must use the company app. Their old links, local
sessions and AI app keys cannot grant access. Their personal calendar links and chat connections are disabled.
Phone alerts require an active app session. The app handles password changes and second steps for its sessions.
Check the workspace second-step rule before switching. It still applies to emergency links, and sensitive
actions require the owner to sign in through the app.

Preserve the workspace sealing key across restarts. The app must keep its session cookie value stable when
renewing expiry. The workspace ignores replacement values. The app should honour `X-Session-Check: passive`
so background checks cannot extend idle access. Startup schedules checks without waiting for the app.
The workspace checks every 45 seconds and on refresh. A 401, 403 or changed identity ends access.
After 15 minutes without confirmation, a full check has five seconds to answer before access ends.

Local sign-out finishes without waiting for the optional logout POST. On a network failure or a 5xx response,
the server retries in memory until expiry, using seven days when the app supplies no cookie lifetime.
Stopping this process drops pending retries. Remove `login` and restart to clear stored tickets and return
to workspace sign-in. Keep an owner link available for that change.

Keep this server behind a trusted proxy that replaces inbound forwarding headers. Any additional proxy between
the workspace and the login service must preserve the address sent by the workspace on that private connection.
Remove `login` and restart to go back. No shared signing key is used in this mode.

Without `login` or a `key` the app's own sign-in stands in its page, once per person and browser. With a `key`, which both have, each request
carries `x-pass`: who asks, sealed, good for a minute. The app takes one file, `src/server/pass.ts`, and lets in whom it names:

```ts
const who = await passOf(request.headers.get('x-pass'), process.env.SHOP_KEY)   // { id, name, access, email?, roles? } or null
```

It looks that person up by `email` in its own list and goes on as if they had signed in. That is all that is asked of it. It must be
reachable only from the workspace's server, or by its own sign-in.

## Then, one screen at a time

| The screen is | `own/<name>/block.tsx` says |
| --- | --- |
| still in the app, reached from its menu | nothing |
| still drawn by the app, but a place in our menu | `running((t) => ({ id: 'cash', …, behind: '/m/cash/*', needs: ['shop'] }))` |
| built here | `block((t) => ({ id: 'cash', …, behind: '/m/cash/*', page: late(() => import('./page.tsx')) }))` |

`behind` is the address it had: `/m/cash` is that one page, `/m/cash/*` all that lies under it as well. The longest one wins. From
then on every link to it leads here, those in the app's own menu among them, and links from here to screens that have not moved
(`wholeOf('/m/inv')` in `src/own/address.ts`) lead to the app. `aside: true` on the app itself takes it out of the menu once all of
its screens that matter are places of their own; it has to stay on.

Move a screen when it is to become something else here, not to have it all in one place: that it has already.

## Going back

Switch the block off (Settings, Blocks): the app's own screen stands at that address again, with the same rows. Take both files away
and the app runs as it always did, at its own address. Nothing was changed in it, and nothing of it is kept here.

## Taking an update

`npm run follow` saves a backup, builds the new version and opens every page without pressing buttons. It starts the new version
on a copy of your records and checks that it answers with the right version. If your main web shop is on, the shop and checkout
must both open. An older version that cannot say whether it has a shop must pass both checks too.

An update stops if a check fails, a file needs your decision, the database needs an upgrade or the new version loses your shop.
It checks again after switching and brings the previous version back if that check fails.

To try the buttons on one page yourself, run `npm run check:press -- --page <name>`.

## What it does not do

- **One app.** One address holds one of them. A second stands at an address of its own, or its screens behind `through()`.
- **It is trusted.** Its pages run at the workspace's own address, so they can do what the workspace can for whoever is signed in. It is
  for the business's own app, never for somebody else's.
- **Its service worker is not let in**, so what it did without a connection, and its push messages, stay at its own address.
- **Addresses that begin with `/api`, `/app`, `/in`, `/mcp`, `/o`, `/p` or `/s`** and are opened from outside are the workspace's. From
  a page of the app they reach the app. A page that says `no-referrer` on a single link or request is taken for ours.
- **A place needs the app's own roles.** Who may open the block may open all the app gives them; `parts` does not cut it up.
- **Not through other eyes.** While an owner looks as somebody else, the app is away: it would answer as the owner.
- A page that refuses to stand in a frame by script (`top !== self`) shows its refusal. It opens at its own address.
- **It has a minute to begin its answer.** After that its page says it does not answer (504). What it has begun to send, and a file of more
  than 8 MB on its way there, take as long as they take.
- **Plain http holds two tabs, not three.** A browser keeps six lines open to one address without HTTPS. The workspace's own news
  takes one in each tab and an app with a news stream another, so a third tab waits for ever. With HTTPS (HTTP/2) in front, as
  `siso online` has it, there is no such limit. A WebSocket does not count.

## Where it is

`src/server/front.ts` says whose a request is, `src/server/running.ts` carries it, `src/server/frame.ts` is the one line in the
app's pages. `src/own/hold.ts` keeps the two address bars as one, `src/own/where.ts` knows which place has which address,
`src/own/stay.tsx` is the frame. Tests: `bos/test/workspace-running*.test.ts`, with a small app in `bos/test/running/`. Online
(`siso online`) it works the same: the app must be reachable from there.

## The other way round: our pages inside that app

An app people know well can keep its menu, its bar and its sign-in, and show pages of this workspace inside its own frame. Then nobody learns a new place:
the rota is one more row in the menu they have.

    HELD_BY=https://app.example.com        who may show our pages, whole origins with commas between them; nobody else can frame one
    HELD_AS=desk.app.v1/agency             what the messages between the two are called, and what that app calls us

Both have to be one site for a browser (`app.example.com` and `agency.example.com`), or a session in the frame gets no cookie. That app opens
`https://agency.example.com/rota?embed=desk`; here only the page is drawn, with no menu, no bar and no edge, in that app's day or night. Its bar says the page's
name, its address is the page's own, and its back button takes one step.

**Its people come in with one word.** It posts a form to `/api/door/held` with `token`, a word it signed, and `next`, the page. The business's own door reads it:

```ts
// own/desk/server.ts
const login = Object.assign(appLogin(home, config), { async held(word: string) {
  const said = read(word)                      // signed with the key both have, for us, a minute old at most, and never seen before
  if (!said) return 401
  return { username: said.email, cookie: `held:${said.id}`, confirmed: Date.now(), cookies: [], leave() {},
    is: { name: said.name, email: said.email, jobs: said.roles, owner: false },
    check: () => stillIn(said.id) }            // asked again and again while they are here: false puts them out, undefined is "no answer"
} })
```

`jobs` are names of roles of this house. What a role opens is decided here, and somebody none of whose jobs is a role here does not come in. A person is one
person: found by that sign-in only, because an e-mail here is what somebody wrote on themselves. Without `HELD_BY` none of this is there. The look for it goes in `own/look.css` under `[data-held]`.
