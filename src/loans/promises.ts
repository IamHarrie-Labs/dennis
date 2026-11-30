// Promises (loans), the daily ledger, and what happens after each trial.

import { config } from "../config.js";
import { activeFriendsOf, displayName, userById, type User } from "../accounts/accounts.js";
import { gatherEvidence } from "../court/bailiff.js";
import { voiceScript } from "../court/crier.js";
import { runTrial } from "../court/trial.js";
import type { CourtEvent, Dossier, Exhibit, Proclamation } from "../court/types.js";
import { db, getCase, newCase, newId, now, recordEvent } from "../lib/db.js";
import { addDays, dayBounds, localDay, localTime, prettyDay } from "../lib/time.js";
import { send } from "../messaging/imessage.js";
import { speak } from "../services/extras.js";
import { hirePen } from "./pen.js";
import { creditedUnits, nextOwed, type DayVerdict } from "./terms.js";
import { keepDay, openVault, repossess } from "./vault.js";

export interface Promise_ {
  id: string; user_id: string; title: string; kind: "github" | "proof"; repo: string | null; github_login: string | null;
  unit: "lines" | "proofs"; base_amount: number; days: number; start_day: string; tz: string; deadline_hour: number;
  interest_pct: number; hired_pen: number; vault: string | null; vault_base: string | null; status: string; created_at: string;
}
export interface LedgerRow {
  promise_id: string; day: string; owed: number; paid: number; verdict: DayVerdict | null; case_id: string | null;
  checkpoint: string | null; restored_to: string | null; interest: number; pen_url: string | null;
}
export interface ProofRow { id: string; promise_id: string; day: string; kind: "photo" | "note"; text: string; file: string | null; mime: string | null; created_at: string }

export const getPromise = (id: string) => db.prepare("SELECT * FROM promises WHERE id = ?").get(id) as Promise_ | undefined;
export const promisesOf = (userId: string) => db.prepare("SELECT * FROM promises WHERE user_id = ? ORDER BY created_at DESC").all(userId) as unknown as Promise_[];
export const activePromisesOf = (userId: string) => db.prepare("SELECT * FROM promises WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC").all(userId) as unknown as Promise_[];
export const ledgerOf = (id: string) => db.prepare("SELECT * FROM ledger WHERE promise_id = ? ORDER BY day").all(id) as unknown as LedgerRow[];
export const proofsFor = (id: string, day?: string) => (day
  ? db.prepare("SELECT * FROM proofs WHERE promise_id = ? AND day = ? ORDER BY created_at").all(id, day)
  : db.prepare("SELECT * FROM proofs WHERE promise_id = ? ORDER BY created_at DESC").all(id)) as unknown as ProofRow[];

/** The day currently open for payment: the earliest day not yet judged. */
export function currentDay(promiseId: string): LedgerRow | undefined {
  return db.prepare("SELECT * FROM ledger WHERE promise_id = ? AND verdict IS NULL ORDER BY day LIMIT 1").get(promiseId) as LedgerRow | undefined;
}

export interface NewPromise {
  title: string; kind: "github" | "proof"; repo?: string; githubLogin?: string;
  amount: number; days: number; tz: string; deadlineHour: number; hiredPen: boolean;
}

export async function createPromise(user: User, p: NewPromise): Promise<Promise_> {
  const id = newId();
  // A promise made after tonight's check time starts tomorrow. Otherwise the clock would judge
  // today straight away, before the person had any chance to send proof.
  const today = localDay(new Date(), p.tz);
  const start = Date.now() >= localTime(today, p.deadlineHour, p.tz).getTime() ? addDays(today, 1) : today;
  db.prepare(`INSERT INTO promises (id, user_id, title, kind, repo, github_login, unit, base_amount, days, start_day, tz, deadline_hour, interest_pct, hired_pen, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 20, ?, 'active', ?)`)
    .run(id, user.id, p.title, p.kind, p.repo ?? null, p.githubLogin ?? null, p.kind === "github" ? "lines" : "proofs",
      p.amount, p.days, start, p.tz, p.deadlineHour, p.hiredPen ? 1 : 0, now());
  db.prepare("INSERT INTO ledger (promise_id, day, owed) VALUES (?, ?, ?)").run(id, start, p.amount);
  try {
    const v = await openVault(id, p.kind === "github" ? (p.repo ?? null) : null);
    db.prepare("UPDATE promises SET vault = ?, vault_base = ? WHERE id = ?").run(v.simulated ? "simulated" : `dennis-vault-${id}`, v.checkpoint, id);
  } catch (e) {
    console.error(`[vault] Could not open vault for ${id}:`, e);
    db.prepare("UPDATE promises SET vault = 'unavailable' WHERE id = ?").run(id);
  }
  const promise = getPromise(id)!;
  await send(user.phone, `Deal. "${promise.title}": you owe me ${p.amount} ${unitWord(promise, p.amount)} a day for ${p.days} days. I check every night at ${hourLabel(p.deadlineHour)}. Miss a day and it costs you 20% extra.`, { userId: user.id });
  return promise;
}

export const unitWord = (p: Promise_, n: number) => p.unit === "lines" ? (n === 1 ? "line" : "lines") : (n === 1 ? "proof" : "proofs");
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "am" : "pm"}`;

/** When the family sits down for a given day (10 PM by default). */
export const deadlineOf = (p: Promise_, day: string) => localTime(day, p.deadline_hour, p.tz);

// ---------------------------------------------------------------- holding court

const inSession = new Set<string>();

export function isInSession(promiseId: string) { return inSession.has(promiseId); }

/**
 * Holds court for the promise's open day. Returns the case id, or null if nothing is due.
 * `early` lets the demo controls hold today's trial before the deadline.
 */
export function holdCourt(promiseId: string, opts: { early?: boolean } = {}): string | null {
  const p = getPromise(promiseId);
  if (!p || p.status !== "active" || inSession.has(p.id)) return null;
  const row = currentDay(p.id);
  if (!row) return null;
  if (!opts.early && Date.now() < deadlineOf(p, row.day).getTime()) return null;
  const user = userById(p.user_id)!;
  inSession.add(p.id);
  const caseId = newCase("promise", p.github_login ?? displayName(user), p.title, { userId: user.id, promiseId: p.id, day: row.day });
  db.prepare("UPDATE ledger SET case_id = ? WHERE promise_id = ? AND day = ?").run(caseId, p.id, row.day);
  const emit = (e: CourtEvent) => recordEvent(caseId, e);
  (async () => {
    try {
      emit({ type: "status", text: `Checking on ${prettyDay(row.day)}.` });
      const dossier = await buildDossier(p, user, row);
      await runTrial(dossier, emit);
      const verdict = getCase(caseId)?.verdict;
      if (!verdict) throw new Error("The court reached no verdict.");
      const evidence = p.kind === "github" ? dossier.metrics.qualifyingLines : (dossier.proof?.count ?? 0);
      const lines = await sentence(p, row, verdict, evidence);
      emit({ type: "sentence", lines });
      const proclamation = lastProclamation(caseId);
      const audio = proclamation ? await speak(caseId, voiceScript(proclamation)).catch((e) => { console.error("[voice]", e); return null; }) : null;
      if (audio) emit({ type: "audio", file: audio });
      emit({ type: "adjourned" });
      await notify(p, user, caseId, proclamation, lines, audio);
    } catch (e) {
      emit({ type: "error", text: `Something went wrong: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}` });
      emit({ type: "adjourned" });
      db.prepare("UPDATE ledger SET case_id = NULL WHERE promise_id = ? AND day = ? AND verdict IS NULL").run(p.id, row.day);
      console.error(`[court ${caseId}]`, e);
    } finally {
      inSession.delete(p.id);
    }
  })();
  return caseId;
}

function lastProclamation(caseId: string): Proclamation | null {
  const r = db.prepare(`SELECT body FROM events WHERE case_id = ? AND body LIKE '{"type":"proclamation"%' ORDER BY seq DESC LIMIT 1`).get(caseId) as { body: string } | undefined;
  return r ? (JSON.parse(r.body) as { proclamation: Proclamation }).proclamation : null;
}

function historyExhibit(p: Promise_, row: LedgerRow): string {
  const rows = ledgerOf(p.id).filter((r) => r.verdict);
  const count = (v: string) => rows.filter((r) => r.verdict === v).length;
  const carried = row.owed - p.base_amount;
  return `Day ${rows.length + 1} of ${p.days}. So far: ${count("paid")} kept it, ${count("partial")} not quite, ${count("default")} owed Dennis, ${count("excused")} excused. ` +
    `Today ${row.owed} ${unitWord(p, row.owed)} were owed${carried > 0 ? `, including ${carried} carried over from before, with the extra` : ""}.`;
}

async function buildDossier(p: Promise_, user: User, row: LedgerRow): Promise<Dossier> {
  const bounds = dayBounds(row.day, p.tz);
  const simulated = bounds.since.getTime() > Date.now();
  if (p.kind === "github") {
    const [, repoName] = (p.repo ?? "").split("/");
    // A day held early by the demo clock looks at the last 24 hours instead of a future window.
    const window = simulated ? { since: new Date(Date.now() - 86400000), until: new Date() } : { since: bounds.since, until: new Date(Math.min(bounds.until.getTime(), Date.now())) };
    const d = await gatherEvidence(p.github_login!, repoName, { label: `${row.owed} lines of real work on ${prettyDay(row.day)}`, windowDays: 1, minActiveDays: 1, minQualifyingLines: row.owed }, window);
    d.exhibits.push({ id: `E${d.exhibits.length + 1}`, title: "How it's gone so far", summary: historyExhibit(p, row) + (simulated ? " This day was checked early by the demo clock, so Dennis looked at the last 24 hours." : "") });
    return d;
  }
  const proofs = proofsFor(p.id, row.day);
  const exhibits: Exhibit[] = [
    { id: "E1", title: "The promise", summary: `"${p.title}". ${row.owed} ${unitWord(p, row.owed)} owed for ${prettyDay(row.day)}, sent to Dennis by iMessage or the website.` },
    { id: "E2", title: "The proofs received", summary: proofs.length
        ? proofs.map((x, i) => `(${i + 1}) ${x.kind === "photo" ? "Photo" : "Note"} at ${new Date(x.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: p.tz })}: ${x.text}`).join(" ")
        : `No proof was sent for ${prettyDay(row.day)}.` },
    { id: "E3", title: "The count", summary: `${proofs.length} of ${row.owed} proof${row.owed === 1 ? "" : "s"} came in.` },
    { id: "E4", title: "How it's gone so far", summary: historyExhibit(p, row) },
  ];
  return {
    kind: "proof",
    proof: { count: proofs.length, required: row.owed, items: proofs.map((x) => ({ at: x.created_at, kind: x.kind, text: x.text })) },
    defendant: { login: displayName(user), name: user.name, avatarUrl: "", profileUrl: "" },
    repo: { fullName: p.title, url: "", description: null, language: null, stars: 0 },
    window: { since: bounds.since.toISOString(), until: bounds.until.toISOString() },
    terms: { label: `${row.owed} ${unitWord(p, row.owed)} of "${p.title}"`, windowDays: 1, minActiveDays: 0, minQualifyingLines: 0 },
    metrics: { commits: 0, activeDays: proofs.length ? 1 : 0, activeDayList: [], rawLines: 0, qualifyingLines: 0, excludedFiles: 0, filesChanged: 0,
      lowEffortMessages: 0, whitespaceOnlyCommits: 0, reverts: 0, testsTouched: false, docsTouched: false, othersCommits: 0, merges: 0, lastPushAt: null },
    exhibits,
  };
}

/** Code, not the model, carries out the sentence: the ledger, interest, the vault and the hired pen. */
async function sentence(p: Promise_, row: LedgerRow, verdict: DayVerdict, evidenceUnits: number): Promise<string[]> {
  const out: string[] = [];
  const paid = creditedUnits(verdict, row.owed, evidenceUnits);
  const { next, interest } = nextOwed(p.base_amount, row.owed, paid, verdict, p.interest_pct);
  const judged = ledgerOf(p.id).filter((r) => r.verdict).length;
  let checkpoint: string | null = null, restored: string | null = null, pen: string | null = null;

  if (verdict === "paid") {
    try {
      const v = await keepDay(p.id, p.kind === "github" ? p.repo : null, prettyDay(row.day), judged + 1);
      checkpoint = v.checkpoint; out.push(v.note);
    } catch (e) { out.push(`I couldn't save this day in your vault (${errText(e)}).`); }
  } else if (verdict === "default") {
    const lastPaid = db.prepare("SELECT checkpoint FROM ledger WHERE promise_id = ? AND verdict = 'paid' AND checkpoint IS NOT NULL ORDER BY day DESC LIMIT 1").get(p.id) as { checkpoint: string } | undefined;
    const to = lastPaid?.checkpoint ?? p.vault_base ?? "v0";
    try {
      const v = await repossess(p.id, to, prettyDay(row.day));
      restored = v.checkpoint; out.push(v.note);
    } catch (e) { out.push(`I couldn't roll your vault back (${errText(e)}).`); }
    if (p.hired_pen && p.kind === "github" && p.repo) {
      try {
        pen = await hirePen(p.repo, row.day, p.title, row.owed, []);
        out.push(`I had someone do the work for you. It's waiting as a draft pull request: ${pen}`);
      } catch (e) { out.push(`I tried to get it done for you, but the pull request didn't open (${errText(e)}).`); }
    }
  }
  if (verdict === "partial") out.push(`${paid} of ${row.owed} ${unitWord(p, row.owed)} credited.`);

  db.prepare("UPDATE ledger SET verdict = ?, paid = ?, interest = ?, checkpoint = ?, restored_to = ?, pen_url = ? WHERE promise_id = ? AND day = ?")
    .run(verdict, paid, interest, checkpoint, restored, pen, p.id, row.day);

  if (judged + 1 >= p.days) {
    const owing = row.owed - paid;
    db.prepare("UPDATE promises SET status = ? WHERE id = ?").run(owing <= 0 ? "paid_off" : "closed", p.id);
    out.push(owing <= 0 ? "We're square. Your work is all yours." : `Time's up, and you still owe me ${owing} ${unitWord(p, owing)}.`);
  } else {
    db.prepare("INSERT OR IGNORE INTO ledger (promise_id, day, owed) VALUES (?, ?, ?)").run(p.id, addDays(row.day, 1), next);
    out.push(interest > 0
      ? `That's ${interest} extra for missing it. Tomorrow you owe me ${next} ${unitWord(p, next)}.`
      : `Tomorrow you owe me ${next} ${unitWord(p, next)}.`);
  }
  return out;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 140);

export function caseLink(caseId: string): string {
  const c = getCase(caseId);
  return `${config.publicUrl}/case/${caseId}${c?.share_token ? `?s=${c.share_token}` : ""}`;
}

async function notify(p: Promise_, user: User, caseId: string, pr: Proclamation | null, lines: string[], audio: string | null) {
  const link = caseLink(caseId);
  if (pr) {
    await send(user.phone, [`${pr.headline}`, pr.proclamation, pr.roast[0] ?? "", pr.advice[0] ?? "", ...lines, pr.saying ?? "", pr.pepTalk ?? "", link].filter(Boolean).join("\n\n"), { userId: user.id, audioFile: audio });
  }
  for (const f of activeFriendsOf(user.id)) {
    await send(f.phone!, `${displayName(user)}'s promise to Uncle Dennis, "${p.title}": ${pr?.headline ?? "checked"}. ${pr?.roast[0] ?? ""}\n\n${link}\n\nReply STOP if you don't want these.`, { userId: user.id });
  }
}

// ---------------------------------------------------------------- proofs

export function addProof(p: Promise_, kind: "photo" | "note", text: string, file?: { path: string; mime: string }): { day: string; count: number; owed: number } | null {
  const row = currentDay(p.id);
  if (!row) return null;
  db.prepare("INSERT INTO proofs (id, promise_id, day, kind, text, file, mime, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(newId(), p.id, row.day, kind, text.slice(0, 1000), file?.path ?? null, file?.mime ?? null, now());
  return { day: row.day, count: proofsFor(p.id, row.day).length, owed: row.owed };
}

// ---------------------------------------------------------------- the afternoon reminder

const REMIND_HOURS_BEFORE = Number(process.env.REMIND_HOURS_BEFORE ?? 3);
const pick = <T>(list: T[], seed: string) => list[[...seed].reduce((n, c) => n + c.charCodeAt(0), 0) % list.length];

/**
 * A few hours before the check, Dennis texts once if you're behind. Plain words from your own numbers,
 * no model, so it costs nothing and can't go wrong. Returns what he sent, or null.
 */
export async function remind(promiseId: string, at = new Date()): Promise<string | null> {
  if (!(REMIND_HOURS_BEFORE > 0)) return null;
  const p = getPromise(promiseId);
  if (!p || p.status !== "active" || inSession.has(p.id)) return null;
  const row = currentDay(p.id) as (LedgerRow & { reminded_at: string | null }) | undefined;
  if (!row || row.reminded_at) return null;
  const deadline = deadlineOf(p, row.day).getTime();
  const remindAt = deadline - REMIND_HOURS_BEFORE * 3_600_000;
  // Not before the reminder time, not in the last 15 minutes, and not on a promise made after the reminder time.
  if (at.getTime() < remindAt || at.getTime() > deadline - 15 * 60_000 || new Date(p.created_at).getTime() > remindAt) return null;
  const mark = () => db.prepare("UPDATE ledger SET reminded_at = ? WHERE promise_id = ? AND day = ?").run(at.toISOString(), p.id, row.day);
  const user = userById(p.user_id);
  if (!user) return null;
  const name = displayName(user);
  const hour = hourLabel(p.deadline_hour);
  const hoursLeft = Math.max(1, Math.round((deadline - at.getTime()) / 3_600_000));
  const left = `${hoursLeft} hour${hoursLeft === 1 ? "" : "s"}`;
  let text: string;
  if (p.kind === "proof") {
    const count = proofsFor(p.id, row.day).length;
    if (count >= row.owed) { mark(); return null; } // all in already, so he stays quiet
    const want = `${row.owed} ${unitWord(p, row.owed)}`;
    text = count === 0
      ? pick([
          `${name}. "${p.title}". I need ${want} today and my phone's been quiet. You've got ${left}.`,
          `Just checking, ${name}. "${p.title}", ${want} today, and I've got nothing yet. I look at ${hour}.`,
          `${name}, it's me. ${want} for "${p.title}" by ${hour}. So far I've got zero. A photo will do.`,
        ], p.id + row.day)
      : pick([
          `${count} of ${row.owed} in for "${p.title}". ${row.owed - count} more before ${hour}, ${name}.`,
          `Good, ${count} down. ${row.owed - count} to go on "${p.title}". I check at ${hour}.`,
        ], p.id + row.day);
  } else {
    text = `${name}, "${p.title}" is due at ${hour}. ${row.owed} ${unitWord(p, row.owed)} on ${p.repo}. I'll be reading the commits.`;
  }
  mark();
  await send(user.phone, text, { userId: user.id });
  return text;
}

// ---------------------------------------------------------------- the clock

/** Holds every trial whose deadline has passed. Runs every minute and on start-up to catch up after sleep. */
export function tick(): void {
  const due = db.prepare("SELECT id FROM promises WHERE status = 'active'").all() as Array<{ id: string }>;
  for (const { id } of due) {
    holdCourt(id);
    remind(id).catch((e) => console.error("[remind]", e));
  }
}

export function startClock(): void {
  tick();
  setInterval(tick, 60_000).unref?.();
}
