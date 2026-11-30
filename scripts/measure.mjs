// Counts what Dennis has done on a running install, read-only. The README's "What we measured" numbers come from this.
// On the Sprite: node scripts/measure.mjs            (reads $DB_PATH, or ~/dennis-data/court.db)
import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";

const db = new DatabaseSync(process.env.DB_PATH || `${homedir()}/dennis-data/court.db`, { readOnly: true });
const all = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);

const out = { since: one("SELECT min(created_at) t FROM cases").t, nights: 0, verdicts: {}, familyTurns: 0, familyTurnsOnScript: 0,
  citationsThrownOut: 0, callsCorrectedByCode: 0, voiceNotes: 0, nightSeconds: { median: 0, slowest10pct: 0 } };
const secs = [];
for (const c of all("SELECT id, kind, verdict FROM cases WHERE status = 'adjourned'")) {
  if (c.kind === "hearing") continue;
  out.nights++;
  out.verdicts[c.verdict] = (out.verdicts[c.verdict] ?? 0) + 1;
  const ev = all("SELECT body, at FROM events WHERE case_id = ? ORDER BY seq", c.id).map((r) => ({ ...JSON.parse(r.body), at: r.at }));
  for (const e of ev) {
    if (["opening", "rebuttal", "vote"].includes(e.type)) { out.familyTurns++; if (e.standin) out.familyTurnsOnScript++; }
    if (e.struck) out.citationsThrownOut += e.struck.length;
    if (e.type === "ruling" && e.overridden) out.callsCorrectedByCode++;
    if (e.type === "audio") out.voiceNotes++;
  }
  const t = new Date(ev.at(-1).at) - new Date(ev[0].at);
  if (t > 0) secs.push(t / 1000);
}
secs.sort((a, b) => a - b);
out.nightSeconds = { median: Math.round(secs[Math.floor(secs.length / 2)] ?? 0), slowest10pct: Math.round(secs[Math.floor(secs.length * 0.9)] ?? 0) };
out.vault = one("SELECT sum(checkpoint IS NOT NULL) checkpoints, sum(restored_to IS NOT NULL) rollbacks FROM ledger WHERE verdict IS NOT NULL");
out.messages = all(`SELECT CASE WHEN to_phone LIKE 'tg:%' THEN 'telegram' WHEN to_phone LIKE 'demo:%' THEN 'demo page' ELSE 'imessage' END channel,
  status, count(*) n, sum(media IS NOT NULL) withVoice FROM outbox GROUP BY 1, 2`);
console.log(JSON.stringify(out, null, 2));
