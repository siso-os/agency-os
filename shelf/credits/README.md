# Source records

Run `node shelf/credits/check.mjs` from the package. The quick suite in `check.sh`
also removes a picture record and a borrowed file record in memory and checks that both fail.
Before release run `node shelf/credits/check.mjs /absolute/path/to/staged-copy` from the source checkout.
This also rejects included media on hold. The ledger alone does not approve release.

* `shelf/catalogue.json` gives each component's source URL, files and accompanying grants.
  Each grant in `borrowed.json` has a SHA-256 of the shipped text. An upstream blob identifies
  the grant checked, not a historical component revision. Changes include local imports,
  examples and colour roles. The importer did not retain every original revision.
* The two `borrowed.json` files map other adaptations and references to their notices.
  Always add new adaptations there, including ones outside the vendor tree. The check
  recognises vendor paths and common attribution headers. It cannot identify uncredited copies.
* Each `media.jsonl` row identifies the bytes, first inclusion on main or source commit,
  method, creator or tool, licence, evidence and use. SHA-256 covers raw files, decoded
  inline bytes or each UTF-8 SVG symbol. Null means unknown. `documented` identifies a source
  and grant. `review` needs rights evidence. `replace` needs a substitute or removal.
  Keep the attribution with any standalone copy. Model licences do not grant output rights.
* The kit sprite in `ui-kit/siso.js` uses Hugeicons except for the lion.
  For generated icons pass the matching version URL and full grant including any NOTICE
  to `bos/bin/icon.mjs add` with `--source` and `--notice`.
