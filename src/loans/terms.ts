// Dennis's arithmetic: credit, the 20% extra and the cap. Pure functions, so every number on the ledger can be tested.

import type { Position } from "../court/types.js";

export type DayVerdict = Position | "excused";

/** Units credited for a day, given the ruling and what the evidence showed. */
export function creditedUnits(verdict: DayVerdict, owed: number, evidenceUnits: number): number {
  if (verdict === "paid") return owed;
  if (verdict === "default" || verdict === "excused") return 0;
  // Partial: what the evidence shows, but never a full payment and never negative.
  return Math.max(0, Math.min(Math.floor(evidenceUnits), owed - 1));
}

/**
 * What the next day owes. Unpaid units carry over with interest; an excused day carries over without it.
 * The total is capped at three times the base, so the debt never becomes hopeless.
 */
export function nextOwed(base: number, owed: number, paid: number, verdict: DayVerdict, interestPct: number): { next: number; interest: number } {
  const remaining = Math.max(0, owed - paid);
  const carry = verdict === "excused" ? remaining : Math.round(remaining * (1 + interestPct / 100));
  const cap = base * 3;
  const next = Math.min(cap, base + carry);
  const interest = Math.max(0, Math.min(carry - remaining, next - base - remaining));
  return { next, interest };
}

/** How many excuses can still be accepted this week (one per rolling seven days). */
export function graceLeft(acceptedInLastWeek: number): number {
  return Math.max(0, 1 - acceptedInLastWeek);
}
