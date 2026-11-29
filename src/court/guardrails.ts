// The model proposes; code decides. These checks run on every opinion and ruling.

import type { Dossier, Position } from "./types.js";
import { SAY } from "./judges.js";

/** Splits citations into ones that exist and ones that are thrown out because the receipt doesn't exist. */
export function checkCites(cites: string[], d: Dossier): { kept: string[]; struck: string[] } {
  const ids = new Set(d.exhibits.map((e) => e.id));
  const norm = cites.map((c) => c.trim().toUpperCase().replace(/^\[|\]$/g, ""));
  return {
    kept: [...new Set(norm.filter((c) => ids.has(c)))],
    struck: [...new Set(norm.filter((c) => !ids.has(c)))],
  };
}

/** Verdicts the evidence allows. A model can argue anything, but not past these bounds. */
export function allowedVerdicts(d: Dossier): Position[] {
  if (d.kind === "proof") {
    const pr = d.proof ?? { count: 0, required: 1 };
    if (pr.count === 0) return ["default"];
    // Judges may still reject weak proof, but cannot call it paid without enough of it.
    return pr.count >= pr.required ? ["paid", "partial", "default"] : ["partial", "default"];
  }
  const m = d.metrics;
  const meetsDays = m.activeDays >= d.terms.minActiveDays;
  const meetsLines = m.qualifyingLines >= d.terms.minQualifyingLines;
  if (m.qualifyingLines === 0) return ["default"];
  if (meetsDays && meetsLines) return ["paid", "partial"];
  return ["partial", "default"];
}

/** Moves a verdict to the nearest one the evidence allows. Returns the reason if it had to. */
export function clampVerdict(v: Position, d: Dossier): { verdict: Position; overridden: string | null } {
  const allowed = allowedVerdicts(d);
  if (allowed.includes(v)) return { verdict: v, overridden: null };
  const order: Position[] = ["default", "partial", "paid"];
  const nearest = allowed.slice().sort((a, b) => Math.abs(order.indexOf(a) - order.indexOf(v)) - Math.abs(order.indexOf(b) - order.indexOf(v)))[0];
  const m = d.metrics;
  if (d.kind === "proof") {
    const pr = d.proof ?? { count: 0, required: 1 };
    return { verdict: nearest, overridden: `That can't be "${SAY[v]}": only ${pr.count} of ${pr.required} proofs came in. Changed to "${SAY[nearest]}".` };
  }
  const why =
    v === "paid"
      ? `That can't be "kept it": the receipts show ${m.activeDays} days of work and ${m.qualifyingLines} lines that count, and the deal was ${d.terms.minActiveDays} days and ${d.terms.minQualifyingLines} lines.`
      : `That can't be "owes Dennis": the receipts show the deal was met (${m.activeDays} days of work, ${m.qualifyingLines} lines that count).`;
  return { verdict: nearest, overridden: `${why} Changed to "${SAY[nearest]}".` };
}
