# Docs block: qualification

Every edge case the block jobs name, the test that covers it, where it ran, and the sabotage that proved the test
bites. Layers E, B, O and X were first run on a partner's box (Mac mini, arm64, colima Docker 29.5, Postgres 16.15),
6–7 Nov 2026, with that partner's host; PROVENANCE.md names the source commit. In this package the U layer runs on the
SISO test host (`@siso-blocks/host/testkit`) and E runs against any host that sets `DOCS_E2E_API`.

| Layer | Command | What it runs on | Last result |
|---|---|---|---|
| U: unit + integration | `npx vitest run docs` from the package root (`npm test`) | a fresh Postgres 16 database per file, the test host's session guard and role adapter, an in-memory documents engine | see the release's RELEASE.json |
| E: end to end | `DOCS_E2E_API=… DOCS_E2E_AFFINE=… DOCS_E2E_DATABASE_URL=… DOCS_E2E_ADMIN_PASSWORD=… npx vitest run docs/test/docs-e2e.test.ts` | a host api with the block + upstream AFFiNE 0.27.4 + the bridge in docker | 14 passed (partner box, 7 Nov) |
| B: browser | the partner's browser check (real clicks, 1440 and 390 wide) | Chrome for Testing | 7/7 (partner box) |
| O: ops | restart and backup/restore drill on the dev stack + an empty drill stack | docker | 3 PASS (partner box) |
| X: the box | the partner's whole box built from its branch, Caddy in front | docker | PASS (partner box) |

## Auth

| Case | Test | Layer |
|---|---|---|
| No session | every `/api/b/docs/*` route is 401 | U, E |
| Expired session | 401 on every route | U |
| Deactivated user | the host refuses their session at once; the next sync bans them in AFFiNE (`banUser`), their live AFFiNE session stops answering, they cannot read a doc | U (memory), **E (real AFFiNE)** |
| Deactivated between approve and token exchange | the code buys nothing (`invalid_grant`) | U |
| Reactivated | the next sign-in re-enables their AFFiNE account and membership | U |
| Bot role (no docs capability) | 403 on every route | U, E |
| Staff vs CEO | staff read and write; only the CEO mints tokens, syncs, seeds | U, E, X |
| Another tenant / workspace | a different `client_id`, another host's `redirect_uri` (never redirected to), another client's secret: refused. An AFFiNE account outside the shared workspace gets 403 on its docs | U, **E** |
| Usernames that fold together | "tuan" and "Tuấn" get different AFFiNE accounts | U |

## OIDC provider (the host signs people in to AFFiNE)

| Case | Test | Layer |
|---|---|---|
| Real sign-in | AFFiNE's own preflight → our authorize → approve → AFFiNE's callback: AFFiNE verifies our RS256 id_token against our JWKS, calls userinfo, starts its session; the person is a member of the shared workspace and opens its docs | **E, B, X** |
| Discovery and JWKS | exactly the fields AFFiNE's client parses; JWKS has the public half only | U |
| Wrong client secret / Basic auth | 401 / works | U |
| Expired code (60 s) | `invalid_grant: code expired` | U |
| Replayed code | refused, AND the tokens the first use issued are revoked; on real AFFiNE a second callback gets no session | U, **E** |
| Concurrent exchange of one code | exactly one of six wins | U |
| PKCE | wrong verifier, missing challenge, `plain`: refused | U |
| redirect_uri mismatch at the token endpoint | `invalid_grant` | U |
| Request reuse / older than 10 minutes | 400 | U, B (honest error page) |
| Only `code` + `openid` | `response_type=token` or no `openid` scope: 400 | U |
| Userinfo without, garbage, expired token | 401 | U |
| Codes and tokens at rest | only sha256 hashes in the database | U |

## Data

| Case | Test | Layer |
|---|---|---|
| Vietnamese diacritics | title and body round-trip through AFFiNE's own converter | U, **E**, B (SOP renders in the editor) |
| Empty | an empty body is a valid doc; an empty title is 422; non-JSON 422 | U, E |
| 10k rows | a 10,000-item list survives AFFiNE (bullets come back as `* `) | U, **E** |
| Huge paste | ~390,000 characters stored and read back whole; one character over the limit is 413 | U, **E** |
| Concurrent edit | 8–10 writers on one doc all answer 200, the doc still parses (writes to one workspace are queued in the api; AFFiNE's per-doc lock answered 500 under load before the queue, see "Found") | U, **E** |
| Delete while open | after AFFiNE's "move to trash" (root doc `trash: true`) read and update are 404 and the list hides it | U, **E** |
| AFFiNE down | 503 with a Vietnamese message, never a 500 or a fake empty list; the launcher says "AFFiNE chưa chạy" | U |
| Who did what | every create/update logged with the person (`docs.activity`) | U |

## Settings (0.2.1, `test/env-option.test.ts`)

| Case | Test | Layer |
|---|---|---|
| A host passes `{ env }` | config at mount, templates, `{{ngay}}` in that locale and zone, seed pages all from `env`; no `DOCS_*` read from the process's environment (a trap on it), its keys and values unchanged | U |
| A host passes the four in its config | `seedDir`, `templatesDir`, `locale`, `timeZone` with no `env`: the same; field before env before default | U |
| A host passes neither | the process's environment, read on each request (also after mount), then `seed/`, `templates/`, en-GB, UTC | U |
| Sabotage (15 Nov) | a read of `DOCS_LOCALE` from the process's environment added to each request: the `env` and config cases went red; restored, 4 passed | U |

## Ops

| Case | Test | Layer |
|---|---|---|
| Restart keeps data (AFFiNE) | restart docs-postgres, docs-redis, docs-affine, docs-bridge: the doc reads back byte-identical, the uploaded blob too | **O** |
| Restart keeps data (block) | a new block instance on the same database keeps its signing key, workspace and members | U |
| Backup + restore (AFFiNE) | `backup.sh` → `restore.sh --replace` into an EMPTY drill stack: the same doc bytes (sha256) and the same blob | **O** |
| Backup + restore (block schema) | `pg_dump --schema=docs` → an empty database: every table's row count matches | U |
| Uninstall leaves the host untouched | the block writes only schema `docs`; dropping it leaves every host table and the host's migration ledger as they were | U |
| Off by default | the host's compose file without `COMPOSE_PROFILES=docs`: the same four services as before (`docker compose config --services`) | X |
| Setup before AFFiNE is up | the api boots first, setup fails once ("fetch failed"), the next request retries and succeeds | X |
| Caddy | `caddy validate` passes; `DOCS_SITE=docs.example.vn` adapts to a TLS site on :443 | X |

## Sabotage (break the guard, see red, restore)

Run by script on 6 Nov (each case: edit, run the named test, restore the file, run it again):

| Guard broken | Test that went red | Restored |
|---|---|---|
| S2 PKCE verification skipped (`oidc.ts`) | "PKCE: a wrong verifier …" 1 failed | 1 passed |
| S3 lockout skips everyone (`server.ts` reconcile) | "a deactivated person …" 1 failed | 1 passed |
| S4 capability check skipped (`who()`) | "staff read and write; only the CEO manages" 1 failed | 1 passed |
| S5 redirect_uri check removed (`startAuthorize`) | "another tenant …" 1 failed | 1 passed |
| S6 still-active check at token time removed | "deactivated between approve and token exchange" 1 failed | 1 passed |
| S1 + S7 replay: the `used` check AND the atomic spend both removed | "replayed code …" 1 failed; "two concurrent exchanges …" 1 failed | 37 passed |

S1 alone and S7 alone stayed green: they are two layers of one guard (the row check and the atomic
`UPDATE … WHERE used_at IS NULL`); each covers the other, so only breaking both shows red.

## Found by these tests (fixed before release)

1. AFFiNE refuses passwords over 32 characters: the block now refuses a `DOCS_AFFINE_ADMIN_PASSWORD` outside 8..32 at boot.
2. AFFiNE's provider enum is `OIDC` (upper case); `oidc` is "unknown provider".
3. Re-pushing the OIDC config on every api boot made AFFiNE drop and re-check the provider (a sign-in gap): config is
   pushed only when it differs, and setup waits until AFFiNE lists OIDC.
4. AFFiNE's page index (`recentlyUpdatedDocs`) fills asynchronously and keeps trashed docs: the list reads the root doc.
5. Concurrent reads hit AFFiNE's per-doc squash lock ("Too many concurrent writings", 500): writes to a workspace are
   queued in the api and doc reads retry with backoff.
6. MCP credentials only last 30, 90 or 365 days.
7. AFFiNE's `/oauth/login` deep link fails on a cold page load ("Unsupported server with version [unknown]"):
   "Mở Tài liệu" opens the workspace and AFFiNE's own "Continue with OIDC" is the one click.
8. Tailwind did not scan `blocks/*/web`: `apps/web/src/styles.css` gains `@source "../../../blocks"`.

## Screens

`check/docs-1440.png`, `check/docs-390.png`, `check/affine-signin-1440.png`, `check/affine-workspace-1440.png`,
`check/affine-sop-1440.png`, `check/signin-expired-390.png` (dev stack); the same under `check/box/` (the box).
