-- Accounts database only.
-- Auth.js session tables and a newsletter flag.
-- No page history, saved entries, campaign-finance identifiers, or contributor lists.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  email VARCHAR(255),
  "emailVerified" TIMESTAMPTZ,
  image TEXT,
  newsletter_opt_in BOOLEAN NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email);

ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_opt_in BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_consent_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS newsletter_consent_version TEXT;

-- kind "ip" and "email" are the sign-in limit.
-- kind "bot-deep" is the deep-record request limit. Those checks delete only that kind after 10 minutes.
-- The people catalog limit stays in server memory and does not use this table.
CREATE TABLE IF NOT EXISTS sign_in_limits (
  kind TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sign_in_limits_lookup ON sign_in_limits (kind, subject_hash, requested_at);
CREATE INDEX IF NOT EXISTS sign_in_limits_expiry ON sign_in_limits (requested_at);

CREATE TABLE IF NOT EXISTS taste_views (
  ip_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  seen_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (ip_hash, entry_hash)
);
CREATE INDEX IF NOT EXISTS taste_views_expiry ON taste_views (seen_at);

CREATE TABLE IF NOT EXISTS accounts (
  id SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type VARCHAR(255) NOT NULL,
  provider VARCHAR(255) NOT NULL,
  "providerAccountId" VARCHAR(255) NOT NULL,
  refresh_token TEXT,
  access_token TEXT,
  expires_at BIGINT,
  id_token TEXT,
  scope TEXT,
  session_state TEXT,
  token_type TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS accounts_provider_key ON accounts (provider, "providerAccountId");

CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires TIMESTAMPTZ NOT NULL,
  "sessionToken" VARCHAR(255) NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_key ON sessions ("sessionToken");

CREATE TABLE IF NOT EXISTS verification_token (
  identifier TEXT NOT NULL,
  expires TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY (identifier, token)
);
