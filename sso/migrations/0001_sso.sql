-- The SSO block's own tables, in schema "sso" (migrateBlock sets search_path): sign-in for the open-source tools that
-- run beside the host (listmonk, Postiz: the host is their OpenID Connect provider; changedetection.io: Caddy
-- forward_auth asks the host). Codes, tokens, tickets and gate sessions are stored only as sha256 hashes.

-- RS256 signing keys for id_tokens (JWKS at /oidc/<app>/jwks). One active key (settings.signing_kid).
CREATE TABLE oidc_keys (
  kid text PRIMARY KEY,
  private_jwk jsonb NOT NULL,
  public_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- An authorization request a tool sent the browser with. Lives 10 minutes, used once (when the person approves it).
-- code_challenge is NULL for a confidential client that sends no PKCE (listmonk 6.2, Postiz 2.25 send none).
CREATE TABLE oidc_requests (
  id text PRIMARY KEY,
  app text NOT NULL,
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  scope text NOT NULL,
  state text,
  nonce text,
  code_challenge text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

-- The one-use authorization code (60 seconds), bound to the request and the person.
CREATE TABLE oidc_codes (
  code_hash text PRIMARY KEY,
  request_id text NOT NULL REFERENCES oidc_requests(id),
  user_id text NOT NULL,
  claims jsonb NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

-- Access tokens for /oidc/<app>/userinfo (5 minutes). A replayed code revokes every token it issued.
CREATE TABLE oidc_tokens (
  token_hash text PRIMARY KEY,
  app text NOT NULL,
  code_hash text NOT NULL REFERENCES oidc_codes(code_hash),
  user_id text NOT NULL,
  claims jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX oidc_tokens_code ON oidc_tokens (code_hash);
CREATE INDEX oidc_tokens_user ON oidc_tokens (user_id);

-- Forward-auth apps (changedetection.io): the host hands the browser a one-use ticket (60 seconds) on its own origin,
-- the tool's origin trades it for a gate session cookie of its own (host-only), checked on every request.
CREATE TABLE gate_tickets (
  ticket_hash text PRIMARY KEY,
  app text NOT NULL,
  user_id text NOT NULL,
  next text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE gate_sessions (
  token_hash text PRIMARY KEY,
  app text NOT NULL,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX gate_sessions_user ON gate_sessions (user_id);

-- Who signed in to which tool, and who was refused (no secrets, no tokens).
CREATE TABLE activity (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  app text NOT NULL,
  user_id text,
  username text,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
