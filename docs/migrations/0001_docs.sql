-- The Docs block's own tables, in schema "docs" (migrateBlock sets search_path). The documents themselves live in
-- AFFiNE's database (the sidecar); here: the OIDC provider the host runs for AFFiNE, who is a member, agent tokens,
-- and an activity log. Codes and tokens are stored only as sha256 hashes.

-- RS256 signing keys for id_tokens (JWKS at /oidc/docs/jwks). One active key (settings.signing_kid).
CREATE TABLE oidc_keys (
  kid text PRIMARY KEY,
  private_jwk jsonb NOT NULL,
  public_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- An authorization request AFFiNE sent the browser with (client, redirect, PKCE challenge, nonce). Lives 10 minutes,
-- used once (when the signed-in person approves it).
CREATE TABLE oidc_requests (
  id text PRIMARY KEY,
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  scope text NOT NULL,
  state text,
  nonce text,
  code_challenge text NOT NULL,
  code_challenge_method text NOT NULL CHECK (code_challenge_method = 'S256'),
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

-- Access tokens for /oidc/docs/userinfo (5 minutes). A replayed code revokes every token it issued (RFC 6749 4.1.2).
CREATE TABLE oidc_tokens (
  token_hash text PRIMARY KEY,
  code_hash text NOT NULL REFERENCES oidc_codes(code_hash),
  user_id text NOT NULL,
  claims jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX oidc_tokens_code ON oidc_tokens (code_hash);
CREATE INDEX oidc_tokens_user ON oidc_tokens (user_id);

-- Host people who have signed in to Docs. state 'locked': the host deactivated them; their AFFiNE account is banned
-- (AFFiNE's banUser ends every session and membership); a later approve by an active person unlocks.
CREATE TABLE members (
  user_id text PRIMARY KEY,
  username text NOT NULL,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  state text NOT NULL CHECK (state IN ('active', 'locked')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at timestamptz,
  locked_at timestamptz
);

-- Read-only MCP credentials minted for agents on the shared workspace. The token itself is shown once, never stored.
CREATE TABLE agent_tokens (
  id text PRIMARY KEY,
  name text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by text
);

-- Block settings: workspace_id, signing_kid, seeded.
CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Who did what through the block's JSON routes (docs created/updated by people and agents, tokens, lockouts).
CREATE TABLE activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  user_id text,
  username text,
  action text NOT NULL,
  doc_id text,
  detail jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX activity_at ON activity (at DESC);
