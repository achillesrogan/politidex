import { getPool, withDbTransaction } from "./accounts-db.mjs";
import { appendFollowUp } from "./corrections.mjs";
import { formatDay, publishedView } from "./reply.mjs";

export function replyDb(db = getPool()) {
  if (!db) return null;
  return {
    async pruneLimits(cutoffMs) {
      await db.query("delete from reply_limits where requested_at <= $1", [new Date(cutoffMs)]);
    },
    async countLimit(kind, hash, cutoffMs) {
      const result = await db.query(
        "select count(*)::int as n from reply_limits where kind = $1 and subject_hash = $2 and requested_at > $3",
        [kind, hash, new Date(cutoffMs)],
      );
      return result.rows[0].n;
    },
    async insertLimit(kind, hash, at) {
      await db.query(
        "insert into reply_limits (kind, subject_hash, requested_at) values ($1, $2, $3)",
        [kind, hash, new Date(at)],
      );
    },
    async insertSubmission(row) {
      await db.query(
        "insert into reply_submissions (id, status, page_path, statement, source_url, email, email_hash, verify_token_hash, verify_expires, created_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        [row.id, row.status, row.page, row.statement, row.sourceUrl, row.email, row.emailHash, row.verifyTokenHash, row.verifyExpires, row.createdAt],
      );
    },
    async pruneUnconfirmed(nowMs) {
      await db.query(
        "delete from reply_submissions where status = 'pending_email' and verify_expires <= $1",
        [new Date(nowMs)],
      );
    },
    async deleteSubmission(id) {
      await db.query("delete from reply_submissions where id = $1 and status = 'pending_email'", [id]);
    },
    async findByTokenHash(hash) {
      const result = await db.query(
        "select id, status, verify_expires from reply_submissions where status = 'pending_email' and verify_token_hash = $1",
        [hash],
      );
      const row = result.rows[0];
      if (!row) return null;
      return { id: row.id, status: row.status, verifyExpires: row.verify_expires };
    },
    async markVerified(id, at) {
      const result = await db.query(
        "update reply_submissions set status = 'pending_review', verified_at = $2, verify_token_hash = null, verify_expires = null where id = $1 and status = 'pending_email'",
        [id, at],
      );
      return result.rowCount === 1;
    },
    async listPending(nowMs = Date.now()) {
      await this.pruneUnconfirmed(nowMs);
      const result = await db.query(
        "select id, page_path, statement, source_url, email, verified_at from reply_submissions where status = 'pending_review' order by verified_at",
      );
      return result.rows.map((row) => ({
        id: row.id,
        page: row.page_path,
        statement: row.statement,
        source: row.source_url,
        email: row.email,
        verifiedAt: row.verified_at,
      }));
    },
    async acceptSubmission({ id, was, nowText, reviewedAt }) {
      return withDbTransaction(db, async (client) => {
        const inserted = await client.query(
          "insert into reply_public (id, entry_date, page_path, was_text, now_text, source_url, published_at, status, amendments) select id, $2::date, page_path, $3, $4, source_url, $5, 'accepted', '[]'::jsonb from reply_submissions where id = $1 and status = 'pending_review' returning id, entry_date, page_path, was_text, now_text, source_url, status, amendments",
          [id, formatDay(reviewedAt), was, nowText, reviewedAt],
        );
        if (inserted.rowCount !== 1) return null;
        await client.query(
          "update reply_submissions set status = 'accepted', reviewed_at = $2, email = '', statement = '', email_hash = '' where id = $1 and status = 'pending_review'",
          [id, reviewedAt],
        );
        const row = inserted.rows[0];
        return publishedView({
          id: row.id,
          date: formatDay(row.entry_date),
          page: row.page_path,
          was: row.was_text,
          now: row.now_text,
          source: row.source_url,
          status: row.status,
          amendments: row.amendments,
        });
      });
    },
    async removeSubmission(id) {
      const result = await db.query(
        "delete from reply_submissions where id = $1 and status <> 'accepted'",
        [id],
      );
      return result.rowCount === 1;
    },
    async rejectSubmission(id, reviewedAt) {
      const result = await db.query(
        "update reply_submissions set status = 'rejected', reviewed_at = $2, email = '', statement = '', email_hash = '' where id = $1 and status = 'pending_review'",
        [id, reviewedAt],
      );
      return result.rowCount === 1;
    },
    async listPublic(nowMs = Date.now()) {
      await this.pruneUnconfirmed(nowMs);
      const result = await db.query(
        "select id, entry_date, page_path, was_text, now_text, source_url, status, amendments from reply_public order by published_at",
      );
      return result.rows.map((row) => publishedView({
        id: row.id,
        date: formatDay(row.entry_date),
        page: row.page_path,
        was: row.was_text,
        now: row.now_text,
        source: row.source_url,
        status: row.status,
        amendments: row.amendments,
      }));
    },
    async appendPublicNote(id, note) {
      const current = await db.query(
        "select id, entry_date, page_path, was_text, now_text, source_url, status, amendments from reply_public where id = $1",
        [id],
      );
      const row = current.rows[0];
      if (!row) return null;
      const next = appendFollowUp({
        id: row.id,
        date: formatDay(row.entry_date),
        page: row.page_path,
        was: row.was_text,
        now: row.now_text,
        source: row.source_url,
        status: row.status,
        amendments: row.amendments,
      }, note);
      if (!next) return null;
      await db.query(
        "update reply_public set status = $2, amendments = $3::jsonb where id = $1",
        [id, next.status, JSON.stringify(next.amendments)],
      );
      return publishedView(next);
    },
  };
}
