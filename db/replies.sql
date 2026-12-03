-- Right of reply. Not applied by npm run build or db:migrate.
-- Submitter fields stay in reply_submissions. The public log reads reply_public only.

CREATE TABLE IF NOT EXISTS reply_limits (
  kind TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS reply_limits_lookup ON reply_limits (kind, subject_hash, requested_at);

CREATE TABLE IF NOT EXISTS reply_submissions (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  page_path TEXT NOT NULL,
  statement TEXT NOT NULL,
  source_url TEXT NOT NULL,
  email TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  verify_token_hash TEXT,
  verify_expires TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS reply_public (
  id TEXT PRIMARY KEY,
  entry_date DATE NOT NULL,
  page_path TEXT NOT NULL,
  was_text TEXT NOT NULL,
  now_text TEXT NOT NULL,
  source_url TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL
);
