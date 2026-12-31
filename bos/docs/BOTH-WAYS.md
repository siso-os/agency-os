# Both ways: what a business makes better, everybody gets

A business changes the kit for itself, and the kit goes on growing. This page is how neither loses the other's work. Every command shown with
what it printed was run on throw-away apps and copies, and shortened here.

## One update command for all three kinds

Whatever a client holds of ours in their own repository (whole app, released blocks, single parts, or more than one in the same repo), one command updates all of them and can also undo the last update:

```
node bos/bin/update.mjs <their folder> [--look]
node bos/bin/update.mjs <their folder> --back
```

Run the command from the kit you want to take. Whole apps and single parts use that kit. Released blocks can also select a release with `--to <tag>`. Use `--look` first. It writes nothing and lists package additions, changed commands, database steps (including the first), merges and clashes. Add `--json` for the complete file lists.

`--back` restores the paths, contents and permissions changed by the last update. If you edited one of those files afterwards it stops and tells you which. `--back --over` saves those edits alongside the files as `<file>.before-back` and continues. An interrupted update restores its own changes on an orderly stop.

**Database recovery is separate.** Before starting a release with new database steps, save a database copy and its path. If you need to undo after migration, stop writes, reconcile any newer records and stop the server. For SQLite use `npm start back /absolute/path/to/copy.db` from the app with the newer build still in place. Check the restored data before restarting the old code.

| Kind | Marker in their repo | Take | Update / go back | Give back |
|---|---|---|---|---|
| Whole app or `--kit-only` | `.os-kit.json` | `node bos/bin/new-os.mjs <app>` | `node bos/bin/update.mjs <app> [--look \| --back]` | `node bos/bin/give-os.mjs <app> --into <kit>` |
| Released blocks | `siso-blocks.json` or `blocks.json` | `node blocks/host/bin/vendor.mjs init <tag>` | `node bos/bin/update.mjs <repo> [--look \| --back]` | `node blocks/host/bin/vendor.mjs diff <block>` |
| Single parts | `.siso-parts.json` | `node bos/bin/take-part.mjs <part> <dir>` | `node bos/bin/update.mjs <repo or dir> [--look \| --back]` | `node bos/bin/take-part.mjs give <dir> --into <kit>` |

What `bos/bin/update.mjs` does for each kind:

- **Whole app / `--kit-only`**: runs `update-os.mjs`, protects `own/`, reads `home.sums` and `moved.txt`, looks up the merge base in kit git, client git, then the verified release cache (`SISO_BLOCKS_FROM` offline), and puts clashes in `.os-kit-new/`.
- **Released blocks**: runs `vendor.mjs upgrade`, merges three ways in a scratch git repo, retires `home.sums` matches, reports `moved.txt` and changed defaults, and lists conflicts in `blocks/CONFLICTS.md`.
- **Single parts**: runs `take-part.mjs update` for every folder with `.siso-parts.json`, replaces untouched files, merges changed ones three ways (same three-step base lookup), drops removed files only when untouched, and writes clashes beside each file as `<file>.siso-new`.

## An app made from the kit

Keep business changes in `own/`. Older kits also put three default connectors there. Preview names the page and server that run for each. An ordinary update leaves these local copies in place. To switch, preview the two choices together or separately.

```
node bos/bin/update.mjs <app> --look --adopt-defaults --adopt-start
node bos/bin/update.mjs <app> --adopt-defaults --adopt-start
```

`--adopt-defaults` moves only recognised, unchanged connector code to the shared version in `connect/`. It keeps local settings and any edited connector. `--adopt-start` switches only the old generated startup command to the release follower. It leaves a custom command alone. Enrolment is separate.

If `.os-kit.json` has `"kit": "unknown"` (for example, an app built by hand from a package without git), preview says so in plain words and compares file hashes against known kits without guessing silently. When a single known kit matches, record it without touching app files using `node bos/bin/update.mjs <app> --record-kit`, then preview the update again.

An update compares shared files in `src/` and `blocks/` against both the original and incoming kit.

```
$ node bos/bin/update.mjs quay
quay: incomplete update for app (98c01195880c3354 to ebc8632fdcff55f8)
  replaced: 413
  merged: 4
    src/home/home.tsx ...
  clashes to settle: 1
    src/snags/snags.tsx (.os-kit-new/src/snags/snags.tsx)
  left alone: 1
    src/mine/day.tsx
  incomplete update: the target applies except for these files. Release on hold.
    src/snags/snags.tsx
```

- **Merged**: nothing to do but build.
- **Clashes to settle**: yours still runs. Settle the marked copy in `.os-kit-new/` and move it over yours, or delete it there to keep yours.
  Run the update again to confirm the choices. While files remain open, the lock keeps the last complete version in `kit`, the target in `pending` and the exceptions in `open`. Older locks with an uncertain installed version show `partial`. The follower reports the count and target without sending filenames. Neither the follower nor the store desk can promote that installation.
- **Merge base lookup**: checks kit git history, then the client's git history, then the published release named in the lock (checked against `SHA256SUMS` and cached). Only when none has it does it lay the new file beside without guessing.

What is good for every business goes back:

```
$ node bos/bin/give-os.mjs quay --into <kit>
Laid over the kit in <kit>: 3
    packages/siso-blocks/bos/workspace/src/home/home.tsx ...
  stays here: 4
    src/calls/say.ts: line 61 holds somebody's email address: ...
    src/files/files.tsx: line 59 says "Quay"
    src/mine/day.tsx: line 115 holds a key
    src/talk/rooms.ts: it asks for own/debts/x.ts, which stays here
```

`--look` only says it. Only lines the app wrote are checked for a name, a key, an address, a phone number, a bank account, a private address, or a picture. That finds what has a shape; **a person's name in a sentence has none, so read the diff.**

## Staged store updates

Connect exactly one agency installation with the house identifier `agency`. Older desks also recognise the store ID `agency` or one ending in `-agency`. Its report and the desk's independent check must both confirm the release before clients receive it. A silent agency keeps the release on hold.

After one hour without confirmation the desk marks a silent client for follow-up. If the pilot group has no other candidate, a healthy waiting client takes its place. A failed agency check stops the run. To supersede a stalled run, use **Replace stalled update** with a different version. The new release still needs the agency checks.

An enrolled follower sends version and health without reading sales. To include 14 days of aggregate orders and sales, the business can add `"shareTotals": true` to `own/follow.json`. Upgrade the receiving desk before switching followers to health-only reports.

## An app that updates itself from the public repo

For one app on one machine, without a store desk. A timer calls one command, and each call is one round:

```sh
node blocks/bos/bin/follow-public.mjs <the app's git folder>
```

`own/follow-public.json` in the app says where the kit comes from and how this machine puts a build in place:

```json
{
  "from": "owner/repo",
  "look": ["ops/dev", "look"],
  "install": ["ops/dev", "update"],
  "hours": 12,
  "note": { "in": "ops/notes", "says": "What the team should know about an update nobody announced." }
}
```

A round takes the newest commit of that repo's `main` whose whole suite passed. It lays that kit over a copy of the app beside it, commits, builds, and runs `look`. Then `install` puts it in place, and `install` itself has to bring the old build back when the new one does not answer. The app's own branch moves last. `hours` is the least time between two updates.

`"after": "trial"` is for a second app on the same machine, the real one: it takes only the version that the app `trial` beside it took by itself. When that one has not looked for three days, this one says so and takes nothing.

It waits for a person when both sides changed the same lines, when the build or `look` is red, or when the app has changes in no commit. `<app>.follow.json` beside the app says which version and why, and that version is not tried again until a newer one is green or somebody adds `--again`. `--look` does everything up to `install`.

## Single parts in an existing app

Taking parts writes `.siso-parts.json` in the folder beside them (recording kit version, parts asked for, `--plain` and `--own-colours`, each file's kit path, and sha256):

```
$ node bos/bin/take-part.mjs badge src/taken
$ node bos/bin/update.mjs src/taken --look
$ node bos/bin/update.mjs src/taken
$ node bos/bin/take-part.mjs give src/taken --into <kit>
```

`take-part.mjs give` shares the exact same leak and local-import guards as `give-os.mjs`.

## Released blocks in a partner repo

A partner keeps the pin (`siso-blocks.json` or white-label `blocks.json`) and editable source in `blocks/<id>`. Update with `node bos/bin/update.mjs . [--look]` (or `node blocks/host/bin/vendor.mjs upgrade <tag> --pr`). Send changes back with:

```
$ node blocks/host/bin/vendor.mjs check
$ node blocks/host/bin/vendor.mjs diff sheets > edits.patch
```

For both old (`siso-blocks.json`) and new (`blocks.json`) pins, `vendor.mjs diff` refuses patches containing keys, tenant words, email addresses, phone numbers, IBANs, or private addresses, naming the file and line before writing anything. Apply the patch with `git apply --3way --directory=packages/siso-blocks edits.patch`. All of it is in [the package's README](../../README.md), "Partner versions".

## Rehearse two upgrades

From the kit folder, run the routine check with the installed dependencies.

```sh
npx vitest run --project blocks --maxWorkers=1 bos/test/two-clients.test.ts
```

The longer run needs Node 22.18 or newer, Chromium, the PostgreSQL 16.16 tools on PATH and the history of
`c12345b7026c4e47d549e5658bb3eb191461f9f0`. A shallow checkout can point `UPGRADE_HISTORY` at a repository
with that commit. The test uses a private database cluster on a Unix socket and builds each app in turn.
It uses the installed kit dependencies. Run it in a clean checkout so the follow-up commit starts at the version under test.

```sh
TZ=UTC CHROME=/path/to/chromium node bos/test/two-clients/full.mjs
```

When type checking runs separately, set `UPGRADE_BUNDLE_ONLY=1` to build the browser and server with Vite
and run `npm start check` at each step. The browser, database, undo and contribution checks stay the same.

The first generator on 23 December (`1e53fca1`) made a rental starter. The first workspace generator with a
server, a block folder and an update lock was `c12345b7` on 24 December. Start its shop and its design studio with
the sample team. Their Settings page calls Blocks “Places” and offers Owner, Member and Guest under “Who may do what”.
The owner selects Guest for a member. A new column is added from a grid in Tables.

The generated server keeps the workspace in SQLite. Each business also has its own server table.
The run uses both server examples from the guide. Each PostgreSQL login can read only its own table.
It exercises that table on SQLite and on PostgreSQL 16, reads all 320 rows through the signed-in block,
and compares every saved workspace item. First-visit metadata can be added to the house and owner
(`knows` and `toured`). The comparison keeps all original fields. It opens every enabled top-level page,
including the replacement for Calendar. It also stops an update with SIGTERM after the first copy, checks
undo, tries the pre-migration backup separately, and gives a search helper to a temporary checkout.
A forced kill or power loss cannot run the stop handler.

### Where the old handoff left the agent guessing

- The sample omitted imports, the page export and the rule that the folder and id must match.
- The agent needed to know how to find a shared page's id, set `instead`, and enable a new page in a menu with an explicit list.
- The handler receives a shortened path. The guide lacked the access check, the shape of the reply, the storage location and the need for a separate backup.
- The agent had to distinguish initial values from saved settings and find the column editor outside Settings.
- The guide discouraged any shared edit. It omitted preview, conflict handling, undo order for data and code, and the destination for a contribution.

The new guide gives complete examples. The rehearsal takes them from a freshly generated app and installs them
on the older workspace. An update leaves the business's own files, including an existing `own/README.md`, alone.
