# Security Policy

Do not open a public GitHub issue for a security vulnerability.

- Report vulnerabilities through the repository’s **Security → Report a vulnerability** form with reproduction steps and affected files.
- We acknowledge reports within two business days and share a fix timeline once confirmed.
- Please do not test against live third-party instances or disclose details before a patch is published.
- Never commit secrets, API keys, tenant lists, or private user data to pull requests.
- CI checks run with `permissions: contents: read` and require no repository secrets.
- The supported version is the newest `main` whose checks are green. There are no numbered releases yet.
