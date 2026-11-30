process.env.COURT_MODE = "standin";
process.env.DB_PATH = "data/test.db";

import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedVerdicts, checkCites, clampVerdict } from "../src/court/guardrails.ts";
import { measure } from "../src/court/bailiff.ts";
import { runTrial } from "../src/court/trial.ts";
import { parseDefendant } from "../src/court/session.ts";
import { OPEN_COURT_TERMS, type CourtEvent, type Dossier, type Metrics } from "../src/court/types.ts";

function dossier(m: Partial<Metrics>): Dossier {
  return {
    defendant: { login: "octo", name: null, avatarUrl: "", profileUrl: "" },
    repo: { fullName: "octo/novel", url: "", description: null, language: "TypeScript", stars: 0 },
    window: { since: "2026-11-20T00:00:00Z", until: "2026-11-27T00:00:00Z" },
    terms: OPEN_COURT_TERMS,
    metrics: {
      commits: 0, activeDays: 0, activeDayList: [], rawLines: 0, qualifyingLines: 0, excludedFiles: 0,
      filesChanged: 0, lowEffortMessages: 0, whitespaceOnlyCommits: 0, reverts: 0, testsTouched: false,
      docsTouched: false, othersCommits: 0, merges: 0, lastPushAt: null, ...m,
    },
    exhibits: [
      { id: "E1", title: "The repository", summary: "x" },
      { id: "E2", title: "The terms", summary: "x" },
      { id: "E3", title: "The commit ledger", summary: "x" },
      { id: "E4", title: "Lines of real work", summary: "x" },
    ],
  };
}

test("citations of exhibits that do not exist are struck", () => {
  const r = checkCites(["E1", "e3", "[E4]", "E9", "Exhibit Z"], dossier({}));
  assert.deepEqual(r.kept, ["E1", "E3", "E4"]);
  assert.deepEqual(r.struck, ["E9", "EXHIBIT Z"]);
});

test("no work means the only possible verdict is default", () => {
  const d = dossier({});
  assert.deepEqual(allowedVerdicts(d), ["default"]);
  const c = clampVerdict("paid", d);
  assert.equal(c.verdict, "default");
  assert.match(c.overridden!, /can't be "kept it"/);
});

test("meeting the terms rules out default", () => {
  const d = dossier({ commits: 6, activeDays: 4, qualifyingLines: 400 });
  assert.equal(clampVerdict("default", d).verdict, "partial");
  assert.equal(clampVerdict("paid", d).overridden, null);
});

test("falling short rules out paid", () => {
  const d = dossier({ commits: 1, activeDays: 1, qualifyingLines: 900 });
  assert.equal(clampVerdict("paid", d).verdict, "partial");
});

test("lockfiles and whitespace-only commits do not count as real work", () => {
  const commits = [
    { sha: "a", author: { login: "octo" }, parents: [], commit: { message: "wip", author: { name: "o", date: "2026-11-21T10:00:00Z" } },
      files: [{ filename: "package-lock.json", additions: 5000, deletions: 0, status: "modified", patch: "+x" },
              { filename: "src/a.ts", additions: 10, deletions: 2, status: "modified", patch: "+const a = 1;\n-const b = 2;" }] },
    { sha: "b", author: { login: "octo" }, parents: [], commit: { message: "Reformat the parser", author: { name: "o", date: "2026-11-22T10:00:00Z" } },
      files: [{ filename: "src/b.ts", additions: 2, deletions: 2, status: "modified", patch: "+  foo();\n+bar();\n-foo();\n-  bar();" }] },
  ];
  const m = measure(commits, commits, 0, null);
  assert.equal(m.qualifyingLines, 12);
  assert.equal(m.excludedFiles, 1);
  assert.equal(m.whitespaceOnlyCommits, 1);
  assert.equal(m.lowEffortMessages, 1);
  assert.equal(m.activeDays, 2);
});

test("defendant input is parsed and validated", () => {
  assert.deepEqual(parseDefendant("https://github.com/octo/novel/"), { login: "octo", repo: "novel" });
  assert.deepEqual(parseDefendant("@octo"), { login: "octo", repo: undefined });
  assert.equal(parseDefendant("../etc/passwd"), null);
  assert.equal(parseDefendant("a b"), null);
});

test("a full stand-in trial runs every round in order", async () => {
  const events: CourtEvent[] = [];
  await runTrial(dossier({ commits: 2, activeDays: 1, qualifyingLines: 40, lowEffortMessages: 2 }), (e) => events.push(e));
  const types = events.map((e) => e.type);
  assert.equal(types.filter((t) => t === "opening").length, 3);
  assert.equal(types.filter((t) => t === "rebuttal").length, 3);
  assert.equal(types.filter((t) => t === "vote").length, 3);
  assert.ok(types.indexOf("ruling") > types.lastIndexOf("vote"));
  assert.equal(types.at(-1), "proclamation");
  const ruling = events.find((e) => e.type === "ruling");
  assert.ok(ruling && ruling.type === "ruling" && ruling.ruling.verdict !== "paid");
});

test("Dennis's junk output is replaced and the headline matches the ruling", async () => {
  const { tidyProclamation } = await import("../src/court/crier.ts");
  const fallback = { headline: "FOUND IN DEFAULT", proclamation: "fallback", roast: ["A fallback roast line here."], advice: ["A fallback piece of advice."] };
  const out = tidyProclamation(
    { headline: "AAAAAAAAAAAAAAAAAAAAA", proclamation: "Hear ye, hear ye! The court finds the debtor in default for want of any commits across the whole seven day term.", roast: ["github", "github"], advice: [] },
    fallback, "FOUND IN DEFAULT");
  assert.equal(out.headline, "FOUND IN DEFAULT");
  assert.deepEqual(out.roast, fallback.roast);
  assert.deepEqual(out.advice, fallback.advice);
  assert.match(out.proclamation, /^Hear ye/);
});

test("demo towns never text anyone and are marked as demo in the outbox", async () => {
  const { createDemoUser, isDemo } = await import("../src/accounts/accounts.ts");
  const { send, outboxFor } = await import("../src/messaging/imessage.ts");
  const u = createDemoUser();
  assert.ok(isDemo(u));
  assert.equal(await send(u.phone, "Hear ye!", { userId: u.id }), false);
  assert.equal(outboxFor(u.id)[0]?.status, "demo");
});

test("humanize strips the mechanical signs of machine writing", async () => {
  const { humanize, humanizeDeep } = await import("../src/lib/humanize.ts");
  assert.equal(humanize("Additionally, this commit serves as a testament to your effort — truly."), "This commit is proof of your effort, truly.");
  assert.equal(humanize("You did 3–5 days of work. I hope this helps!"), "You did 3-5 days of work.");
  assert.equal(humanize("He\u2019s showcasing \u201Creal\u201D work in order to delve into it."), "He's showing \"real\" work to dig into it.");
  assert.deepEqual(humanizeDeep({ position: "paid", reason: "Moreover, it underscores the gap." }), { position: "paid", reason: "It shows the gap." });
});

test("Dennis reminds once in the afternoon if you're behind, and stays quiet once you're caught up", async () => {
  const { createDemoUser } = await import("../src/accounts/accounts.ts");
  const { createPromise, currentDay, addProof, deadlineOf, remind } = await import("../src/loans/promises.ts");
  const { db } = await import("../src/lib/db.ts");
  const u = createDemoUser();
  const p = await createPromise(u, { title: "Gym", kind: "proof", amount: 2, days: 7, tz: "UTC", deadlineHour: 22, hiredPen: false });
  db.prepare("UPDATE promises SET created_at = ? WHERE id = ?").run("2000-01-01T00:00:00.000Z", p.id);
  const day = currentDay(p.id)!.day;
  const deadline = deadlineOf(p, day).getTime();
  assert.equal(await remind(p.id, new Date(deadline - 4 * 3_600_000)), null, "too early");
  const text = await remind(p.id, new Date(deadline - 2 * 3_600_000));
  assert.match(text ?? "", /Gym/);
  assert.equal(await remind(p.id, new Date(deadline - 1 * 3_600_000)), null, "only once a day");

  const q = await createPromise(u, { title: "Read", kind: "proof", amount: 1, days: 7, tz: "UTC", deadlineHour: 22, hiredPen: false });
  db.prepare("UPDATE promises SET created_at = ? WHERE id = ?").run("2000-01-01T00:00:00.000Z", q.id);
  addProof(q, "note", "read 20 pages");
  assert.equal(await remind(q.id, new Date(deadlineOf(q, currentDay(q.id)!.day).getTime() - 2 * 3_600_000)), null, "caught up");
});

test("a promise made after tonight's check time starts tomorrow, so proof sent now still counts", async () => {
  const { createDemoUser } = await import("../src/accounts/accounts.ts");
  const { createPromise, currentDay, addProof } = await import("../src/loans/promises.ts");
  const { addDays, localDay } = await import("../src/lib/time.ts");
  const u = createDemoUser();
  const hour = new Date().getUTCHours();
  const today = localDay(new Date(), "UTC");
  const late = await createPromise(u, { title: "Read 20 pages", kind: "proof", amount: 1, days: 7, tz: "UTC", deadlineHour: hour, hiredPen: false });
  assert.equal(currentDay(late.id)?.day, addDays(today, 1));
  assert.equal(addProof(late, "note", "read 22 pages")?.day, addDays(today, 1));
  if (hour < 23) {
    const early = await createPromise(u, { title: "Run", kind: "proof", amount: 1, days: 7, tz: "UTC", deadlineHour: hour + 1, hiredPen: false });
    assert.equal(currentDay(early.id)?.day, today);
  }
});
