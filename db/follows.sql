-- Follow list. Not applied by scripts/db-migrate.mjs.
-- Do not run this file until POLITIDEX_FOLLOWS is turned on after review.

CREATE TABLE IF NOT EXISTS follows (
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, slug)
);
