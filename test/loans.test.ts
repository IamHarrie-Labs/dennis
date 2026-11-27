process.env.COURT_MODE = "standin";
process.env.DB_PATH = "data/test.db";

import { test } from "node:test";
import assert from "node:assert/strict";
import { creditedUnits, graceLeft, nextOwed } from "../src/loans/terms.ts";
import { addDays, dayBounds, localDay, localTime } from "../src/lib/time.ts";
import { parseCommand } from "../src/messaging/commands.ts";
import { maskHandle, normalizeHandle } from "../src/accounts/accounts.ts";
import { allowedVerdicts, clampVerdict } from "../src/court/guardrails.ts";
import { OPEN_COURT_TERMS, type Dossier } from "../src/court/types.ts";

test("a paid day credits everything owed; a default credits nothing", () => {
  assert.equal(creditedUnits("paid", 100, 30), 100);
  assert.equal(creditedUnits("default", 100, 300), 0);
  assert.equal(creditedUnits("excused", 100, 300), 0);
});

test("a partial day credits the evidence but never a full payment", () => {
  assert.equal(creditedUnits("partial", 100, 40), 40);
  assert.equal(creditedUnits("partial", 100, 400), 99);
  assert.equal(creditedUnits("partial", 1, 1), 0);
});

test("missed work carries over with 20% interest", () => {
  assert.deepEqual(nextOwed(100, 100, 0, "default", 20), { next: 220, interest: 20 });
  assert.deepEqual(nextOwed(100, 100, 60, "partial", 20), { next: 148, interest: 8 });
  assert.deepEqual(nextOwed(100, 100, 100, "paid", 20), { next: 100, interest: 0 });
});

test("an excused day carries over without interest", () => {
  assert.deepEqual(nextOwed(100, 100, 0, "excused", 20), { next: 200, interest: 0 });
});

test("the debt is capped at three times the base", () => {
  const r = nextOwed(100, 300, 0, "default", 20);
  assert.equal(r.next, 300);
  assert.ok(r.interest >= 0);
  assert.deepEqual(nextOwed(1, 3, 0, "default", 20), { next: 3, interest: 0 });
});

test("one excuse a week", () => {
  assert.equal(graceLeft(0), 1);
  assert.equal(graceLeft(1), 0);
});

test("local days follow the debtor's timezone", () => {
  const instant = new Date("2026-11-28T02:30:00Z");
  assert.equal(localDay(instant, "UTC"), "2026-11-28");
  assert.equal(localDay(instant, "America/Los_Angeles"), "2026-11-27");
  assert.equal(localDay(instant, "Africa/Lagos"), "2026-11-28");
  const b = dayBounds("2026-11-27", "Africa/Lagos");
  assert.equal(b.since.toISOString(), "2026-11-26T23:00:00.000Z");
  assert.equal(b.until.toISOString(), "2026-11-27T23:00:00.000Z");
  assert.equal(localTime("2026-11-27", 22, "America/New_York").toISOString(), "2026-11-28T03:00:00.000Z");
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
});

test("text commands are read forgivingly", () => {
  assert.deepEqual(parseCommand("LOGIN"), { kind: "login" });
  assert.deepEqual(parseCommand("sign in"), { kind: "login" });
  assert.deepEqual(parseCommand("join k7q2x"), { kind: "join", code: "K7Q2X" });
  assert.deepEqual(parseCommand("Done: ran 5km"), { kind: "proof", text: "ran 5km" });
  assert.deepEqual(parseCommand("excuse the power was out"), { kind: "excuse", text: "the power was out" });
  assert.deepEqual(parseCommand("Stop."), { kind: "stop" });
  assert.deepEqual(parseCommand("call me Stanley"), { kind: "name", name: "Stanley" });
  assert.equal(parseCommand("my dog ate the laptop").kind, "other");
});

test("phone numbers are normalised and masked", () => {
  assert.equal(normalizeHandle("+234 801 234 5678"), "+2348012345678");
  assert.equal(normalizeHandle("08012345678"), null);
  assert.equal(normalizeHandle("Me@iCloud.com"), "me@icloud.com");
  assert.equal(maskHandle("+2348012345678"), "+234 •••• 5678");
});

function proofDossier(count: number, required: number): Dossier {
  return {
    kind: "proof", proof: { count, required, items: [] },
    defendant: { login: "s", name: null, avatarUrl: "", profileUrl: "" },
    repo: { fullName: "Gym", url: "", description: null, language: null, stars: 0 },
    window: { since: "2026-11-27", until: "2026-11-28" }, terms: OPEN_COURT_TERMS,
    metrics: { commits: 0, activeDays: 0, activeDayList: [], rawLines: 0, qualifyingLines: 0, excludedFiles: 0, filesChanged: 0,
      lowEffortMessages: 0, whitespaceOnlyCommits: 0, reverts: 0, testsTouched: false, docsTouched: false, othersCommits: 0, merges: 0, lastPushAt: null },
    exhibits: [],
  };
}

test("no proof can only be a default; enough proof still lets judges reject it", () => {
  assert.deepEqual(allowedVerdicts(proofDossier(0, 1)), ["default"]);
  assert.equal(clampVerdict("paid", proofDossier(0, 1)).verdict, "default");
  assert.deepEqual(allowedVerdicts(proofDossier(1, 1)), ["paid", "partial", "default"]);
  assert.equal(clampVerdict("paid", proofDossier(1, 2)).verdict, "partial");
});
