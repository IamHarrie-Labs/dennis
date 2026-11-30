import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { EventEmitter } from "node:events";
import { randomBytes } from "node:crypto";
import { config } from "../config.js";
import type { CourtEvent, Dossier, Position } from "../court/types.js";

mkdirSync(dirname(config.dbPath), { recursive: true });
export const db = new DatabaseSync(config.dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL UNIQUE,          -- E.164, verified by texting Dennis
    name TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS login_links (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS friends (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,           -- the friend texts "JOIN <code>" to opt in
    phone TEXT,                          -- known only once they have texted
    status TEXT NOT NULL,                -- invited | active | stopped
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS promises (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    kind TEXT NOT NULL,                  -- github | proof
    repo TEXT,                           -- owner/name for github promises
    github_login TEXT,
    unit TEXT NOT NULL,                  -- lines | proofs
    base_amount INTEGER NOT NULL,        -- owed per day before interest
    days INTEGER NOT NULL,
    start_day TEXT NOT NULL,             -- YYYY-MM-DD in tz
    tz TEXT NOT NULL,
    deadline_hour INTEGER NOT NULL,      -- local hour the day's trial is held
    interest_pct INTEGER NOT NULL,
    hired_pen INTEGER NOT NULL DEFAULT 0,
    vault TEXT,                          -- vault Sprite name, or 'simulated'
    status TEXT NOT NULL,                -- active | paid_off | closed
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ledger (
    promise_id TEXT NOT NULL REFERENCES promises(id),
    day TEXT NOT NULL,
    owed INTEGER NOT NULL,
    paid INTEGER NOT NULL DEFAULT 0,
    verdict TEXT,                        -- paid | partial | default | excused
    case_id TEXT,
    checkpoint TEXT,                     -- vault checkpoint after this day
    restored_to TEXT,                    -- checkpoint the vault was restored to on default
    interest INTEGER NOT NULL DEFAULT 0, -- interest added to the next day
    pen_url TEXT,
    PRIMARY KEY (promise_id, day)
  );
  CREATE TABLE IF NOT EXISTS proofs (
    id TEXT PRIMARY KEY,
    promise_id TEXT NOT NULL REFERENCES promises(id),
    day TEXT NOT NULL,
    kind TEXT NOT NULL,                  -- photo | note
    text TEXT NOT NULL,                  -- the note, or the clerk's description of the photo
    file TEXT,
    mime TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS excuses (
    id TEXT PRIMARY KEY,
    promise_id TEXT NOT NULL REFERENCES promises(id),
    day TEXT NOT NULL,
    text TEXT NOT NULL,
    ruling TEXT,                         -- accepted | rejected
    reason TEXT,
    case_id TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    to_phone TEXT NOT NULL,
    body TEXT NOT NULL,
    media TEXT,
    status TEXT NOT NULL,                -- sent | logged | failed
    error TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cases (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,                  -- open | promise | hearing
    login TEXT NOT NULL,
    repo TEXT,
    status TEXT NOT NULL,                -- in_session | adjourned | failed
    verdict TEXT,
    headline TEXT,
    mode TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    case_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    body TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (case_id, seq)
  );
`);

function ensureColumn(table: string, column: string, decl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
}
ensureColumn("cases", "user_id", "TEXT");
ensureColumn("cases", "promise_id", "TEXT");
ensureColumn("cases", "day", "TEXT");
ensureColumn("cases", "share_token", "TEXT");
ensureColumn("cases", "audio", "TEXT");
ensureColumn("promises", "vault_base", "TEXT");
ensureColumn("ledger", "reminded_at", "TEXT"); // when Dennis sent the afternoon reminder for this day // checkpoint taken when the collateral was first locked

export const now = () => new Date().toISOString();
export const newId = (bytes = 6) => randomBytes(bytes).toString("hex");

// ---------------------------------------------------------------- cases and the live event stream

export interface CaseRow {
  id: string; kind: string; login: string; repo: string | null; status: string;
  verdict: Position | null; headline: string | null; mode: string; created_at: string;
  user_id: string | null; promise_id: string | null; day: string | null; share_token: string | null; audio: string | null;
}

const live = new EventEmitter();
live.setMaxListeners(0);

export function newCase(kind: "open" | "promise" | "hearing", login: string, repo: string | null, extra: { userId?: string; promiseId?: string; day?: string } = {}): string {
  const id = newId(5);
  db.prepare(`INSERT INTO cases (id, kind, login, repo, status, mode, created_at, user_id, promise_id, day, share_token)
              VALUES (?, ?, ?, ?, 'in_session', ?, ?, ?, ?, ?, ?)`)
    .run(id, kind, login, repo, config.mode, now(), extra.userId ?? null, extra.promiseId ?? null, extra.day ?? null, kind === "open" ? null : newId(8));
  return id;
}

export function recordEvent(caseId: string, e: CourtEvent): void {
  const row = db.prepare("SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM events WHERE case_id = ?").get(caseId) as { next: number };
  db.prepare("INSERT INTO events (case_id, seq, body, at) VALUES (?, ?, ?, ?)").run(caseId, row.next, JSON.stringify(e), now());
  if (e.type === "dossier") db.prepare("UPDATE cases SET repo = ? WHERE id = ?").run(e.dossier.repo.fullName, caseId);
  if (e.type === "ruling") db.prepare("UPDATE cases SET verdict = ? WHERE id = ?").run(e.ruling.verdict, caseId);
  if (e.type === "proclamation") db.prepare("UPDATE cases SET headline = ? WHERE id = ?").run(e.proclamation.headline, caseId);
  if (e.type === "audio") db.prepare("UPDATE cases SET audio = ? WHERE id = ?").run(e.file, caseId);
  if (e.type === "adjourned") db.prepare("UPDATE cases SET status = CASE WHEN status = 'failed' THEN 'failed' ELSE 'adjourned' END WHERE id = ?").run(caseId);
  if (e.type === "error" && /^The trial collapsed/.test(e.text)) db.prepare("UPDATE cases SET status = 'failed' WHERE id = ?").run(caseId);
  live.emit(caseId, row.next, e);
}

export function getCase(id: string): CaseRow | undefined {
  return db.prepare("SELECT * FROM cases WHERE id = ?").get(id) as CaseRow | undefined;
}

export function caseEvents(id: string): Array<{ seq: number; event: CourtEvent }> {
  return (db.prepare("SELECT seq, body FROM events WHERE case_id = ? ORDER BY seq").all(id) as Array<{ seq: number; body: string }>)
    .map((r) => ({ seq: r.seq, event: JSON.parse(r.body) as CourtEvent }));
}

/** The evidence dossier for a case, if the bailiff got that far. */
export function caseDossier(id: string): Dossier | null {
  const row = db.prepare(`SELECT body FROM events WHERE case_id = ? AND body LIKE '{"type":"dossier"%' LIMIT 1`).get(id) as { body: string } | undefined;
  return row ? (JSON.parse(row.body) as { dossier: Dossier }).dossier : null;
}

export function userCases(userId: string, limit = 30): CaseRow[] {
  return db.prepare("SELECT * FROM cases WHERE user_id = ? AND status != 'in_session' ORDER BY created_at DESC LIMIT ?").all(userId, limit) as unknown as CaseRow[];
}

export function subscribe(caseId: string, fn: (seq: number, e: CourtEvent) => void): () => void {
  live.on(caseId, fn);
  return () => live.off(caseId, fn);
}
