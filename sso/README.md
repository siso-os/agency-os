# SSO block: sign in with the host for the tools beside it

listmonk (email), Postiz (social posts), changedetection.io (page watch), Mailpit (demo mailbox) and Paperless-ngx
(documents) run unmodified beside the host, each from its official image pinned by digest (`block.json` origin.tools).
Nobody gets a separate password: each tool signs people in with their host account, and only the roles it is for
(default CEO and MARKETING; `SSO_<APP>_ROLES`). `SSO_ID_PREFIX` (default `siso`) names the install on the wire and
`SSO_HOST_NAME` is the name people see.

| Tool | How it signs in | Its settings |
|---|---|---|
| Paperless (`paperless`) | OIDC through this block, client `<prefix>-paperless`, callback `/accounts/oidc/<prefix>/login/callback/`; signed groups = the person's roles among `SSO_PAPERLESS_ROLES` (default CEO, ACCOUNTANT) | Paperless's `PAPERLESS_SOCIALACCOUNT_PROVIDERS` with provider id `<prefix>` |
| listmonk (`mail`) | OIDC: provider URL `SSO_ISSUER_BASE/oidc/mail`, client `<prefix>-mail`, redirect `<mail origin>/auth/oidc` | listmonk Settings > Security > OIDC (or `PUT /api/settings`), auto-create users on |
| Postiz (`social`) | generic OAuth: `POSTIZ_OAUTH_AUTH_URL=<social origin>/oidc/social/authorize`, `POSTIZ_OAUTH_TOKEN_URL` / `POSTIZ_OAUTH_USERINFO_URL` on `SSO_ISSUER_BASE/oidc/social`, redirect `FRONTEND_URL/settings` | the Postiz service's env |
| changedetection.io (`watch`) | Caddy `forward_auth` to `/sso/watch/gate`; `/sso/watch/callback` on the tool's origin | `block.caddy` watch site |
| Mailpit (`mailbox`, demo mailbox) | same gate: `/sso/mailbox/gate`, `/sso/mailbox/callback` | `block.caddy` mailbox site, `SSO_MAILBOX_PUBLIC_URL` |
| Paperclip (`paperclip`, the paperclip block) | same gate: `/sso/paperclip/gate`, `/sso/paperclip/callback`, before Paperclip's own sign-in | `paperclip/block.caddy`, `SSO_PAPERCLIP_PUBLIC_URL` |
| Metabase (`reports`) | same gate: `/sso/reports/gate`, `/sso/reports/callback`, on everything but the signed-embed paths. The gate's answer names the person (`X-<Prefix>-User`, `-Email`, `-Name`, `-Roles`); the door passes them on with its secret, for a Metabase that signs that person in by them | `SSO_REPORTS_PUBLIC_URL` (roles `SSO_REPORTS_ROLES`, default CEO) |
| Gatus (`status`) | same gate: `/sso/status/gate`, `/sso/status/callback` (Gatus has no sign-in of its own) | `SSO_STATUS_PUBLIC_URL` (roles `SSO_STATUS_ROLES`, default CEO) |
| Umami (`analytics`) | same gate, on everything but the public tracker (`/script.js`, `/api/send`, `/api/batch`). The nav opens `/sso/analytics/start`, which signs the person into their own Umami account through Umami's admin API (`src/umami.ts`); `migrations/0002_tool_sessions.sql` keeps which session was opened, so taking the person's role away ends it. `src/umami-links.ts` makes campaign links, only to the hosts in `SSO_ANALYTICS_LINK_HOSTS` | `SSO_ANALYTICS_*` (`block.json`) |
| AFFiNE (`docs`, nav link only) | the docs block is its provider; the nav opens AFFiNE's OIDC start | `DOCS_PUBLIC_URL` |

The side nav lands INSIDE each tool with no login page and no click (x49): listmonk's link is `GET /sso/mail/start` on
mail's origin (listmonk's "Login with <host>" needs a POST with a nonce; the block does that step server-side), Docs is
AFFiNE's OIDC start, a gate tool signs in on any page, and `/b/sso/vao` approves without asking for a person whose role
is allowed. Any other role gets a plain "Không có quyền truy cập" page.

Flow (OIDC): tool -> `<tool origin>/oidc/<app>/authorize` (Caddy -> api) -> `<host>/b/sso/vao?req=` -> signed in?
`POST /api/b/sso/approve` -> back to the tool with a one-use code. Flow (gate): Caddy asks `/sso/watch/gate` -> no cookie:
`<host>/b/sso/vao?app=watch&next=` -> `POST /api/b/sso/ve` -> `<watch origin>/sso/watch/callback?ticket=` -> host-only cookie.

**Roles from base's map.** On a host that offers `host.access` (base's role map, `host/access.json`), a tool with no
`SSO_<APP>_ROLES` takes the roles that hold `sso.<app>` in the map; `SSO_<APP>_ROLES` still wins. A host with no map
keeps the defaults above.

**`/b/sso/vao` drawn by the block.** Most hosts draw `/b/sso/vao` themselves (a React page that POSTs `approve` or
`ve`). A host with no page of its own sets `SSO_VAO_PAGE=on` (or `vaoPage: true`): the block then answers
`GET /b/sso/vao` on the server. No session: to `SSO_SIGN_IN_PATH` (default `/sign-in`) with `?next=` back here. Signed
in and allowed: straight on to the tool with its code or ticket. Not allowed: a plain 403 page. It is off unless set,
so a host that draws the page keeps it.

Env: `block.json`. Tests: `npx vitest run sso` from the package root (real Postgres on `DATABASE_URL_TEST`).
Known limit: a tool's OWN session (listmonk's cookie, Postiz's JWT) outlives a lock in the host until it expires; the
next sign-in is refused. Disable the person in the tool too when someone leaves.
