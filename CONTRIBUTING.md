# Contributing to Agency OS

Agency OS is developed in small, tested modules in this repository.

- Install dependencies with `npm ci --ignore-scripts`.
- Check types and guard rules with `npm run typecheck` and `node bin/tenant-guard.mjs`.
- Run focused tests with `npx vitest run <path/to/file.test.ts>`.
- Keep every user-facing string in both English and Vietnamese, and use `--sys-*` CSS tokens only.
- Do not include real client names, addresses, phone numbers, or credentials in code or fixtures.
- Open a pull request with a clear description of what changed and which tests cover it.
