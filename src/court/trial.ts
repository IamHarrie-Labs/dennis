// A full court session: evidence, opening opinions, rebuttals, votes, ruling, proclamation.

import { config } from "../config.js";
import { ask } from "../lib/llm.js";
import { proclaim } from "./crier.js";
import { checkCites, clampVerdict } from "./guardrails.js";
import { COURT_RULES, JUDGES, evidentiaryPosition, exhibitsText, judgeById, shift, type Judge } from "./judges.js";
import {
  OpeningSchema, RebuttalSchema, RulingSchema, VoteSchema,
  type CourtEvent, type Dossier, type Opening, type Position, type Rebuttal, type Vote,
} from "./types.js";

export type Emit = (e: CourtEvent) => void;

const system = (j: Judge) => `${j.temperament}\n\n${COURT_RULES}`;

export async function runTrial(dossier: Dossier, emit: Emit): Promise<void> {
  emit({ type: "dossier", dossier });
  const evidence = exhibitsText(dossier);
  const fair = evidentiaryPosition(dossier);
  const present: Judge[] = [];

  // Round 1: opening opinions, all judges at once.
  emit({ type: "status", text: "The judges are reading the exhibits." });
  const openings = new Map<string, Opening>();
  await Promise.all(JUDGES.map(async (j) => {
    try {
      const r = await ask({
        provider: j.provider, model: j.model(), system: system(j), schema: OpeningSchema,
        prompt: `${evidence}\n\nGive your opening opinion: did ${dossier.defendant.login} pay?`,
        standin: () => standinOpening(j, dossier, fair),
      });
      const { kept, struck } = checkCites(r.value.cites, dossier);
      const opening = { ...r.value, cites: kept };
      openings.set(j.id, opening);
      present.push(j);
      emit({ type: "opening", judge: j.id, opening, struck, model: r.model, standin: r.standin });
    } catch (e) {
      emit({ type: "error", text: `${j.name} is absent from the bench (${shortError(e)}).` });
    }
  }));
  if (present.length === 0) throw new Error("No judges could attend. Check the model connectors.");

  // Round 2: rebuttals. Each judge sees every opening and answers one colleague.
  if (present.length > 1) {
    emit({ type: "status", text: "The judges are arguing." });
    const openingsText = present.map((j) => `${j.name} (${j.id}) argued "${openings.get(j.id)!.position}": ${openings.get(j.id)!.argument}`).join("\n\n");
    await Promise.all(present.map(async (j) => {
      try {
        const r = await ask({
          provider: j.provider, model: j.model(), system: system(j), schema: RebuttalSchema,
          prompt: `${evidence}\n\nOpening opinions:\n\n${openingsText}\n\nAnswer the colleague you most disagree with. You may change your position.`,
          standin: () => standinRebuttal(j, present, openings, dossier),
        });
        const { kept, struck } = checkCites(r.value.cites, dossier);
        const rebuttal: Rebuttal = {
          ...r.value,
          cites: kept,
          addressing: present.some((p) => p.id === r.value.addressing && p.id !== j.id) ? r.value.addressing : present.find((p) => p.id !== j.id)!.id,
        };
        openings.set(j.id, { ...openings.get(j.id)!, position: rebuttal.position });
        emit({ type: "rebuttal", judge: j.id, rebuttal, struck, model: r.model, standin: r.standin });
      } catch (e) {
        emit({ type: "error", text: `${j.name} declined to rebut (${shortError(e)}).` });
      }
    }));
  }

  // Round 3: final votes.
  emit({ type: "status", text: "The judges are voting." });
  const votes: Array<{ judge: string; vote: Vote }> = [];
  const debate = present.map((j) => `${j.name} (${j.id}) now holds "${openings.get(j.id)!.position}".`).join("\n");
  await Promise.all(present.map(async (j) => {
    try {
      const r = await ask({
        provider: j.provider, model: j.model(), system: system(j), schema: VoteSchema,
        prompt: `${evidence}\n\nWhere the bench stands:\n${debate}\n\nCast your final vote.`,
        standin: () => ({ position: openings.get(j.id)!.position, reason: standinReason(j, openings.get(j.id)!.position) }),
      });
      votes.push({ judge: j.id, vote: r.value });
      emit({ type: "vote", judge: j.id, vote: r.value, model: r.model, standin: r.standin });
    } catch (e) {
      const position = openings.get(j.id)!.position;
      votes.push({ judge: j.id, vote: { position, reason: "Vote recorded from the judge's last stated position." } });
      emit({ type: "error", text: `${j.name}'s vote was taken from their last position (${shortError(e)}).` });
    }
  }));

  const tally: Record<Position, number> = { paid: 0, partial: 0, default: 0 };
  for (const v of votes) tally[v.vote.position]++;

  // The Chief Justice reads the whole debate and rules. Code then checks the ruling against the evidence.
  emit({ type: "status", text: "The Chief Justice is writing the ruling." });
  const transcript = present.map((j) => {
    const o = openings.get(j.id)!;
    const v = votes.find((x) => x.judge === j.id)?.vote;
    return `${j.name}: final vote "${v?.position ?? o.position}". ${o.argument} ${v ? `Closing: ${v.reason}` : ""}`;
  }).join("\n\n");
  const r = await ask({
    provider: config.models.chiefProvider, model: config.models.chief, schema: RulingSchema,
    system:
      "You are the Chief Justice of the Debtors' Court. You do not argue; you read the debate and the exhibits and issue the binding ruling. " +
      "Follow the majority unless the exhibits clearly contradict it, and say so if you do.\n\n" + COURT_RULES,
    prompt: `${evidence}\n\nThe debate:\n\n${transcript}\n\nVote tally: ${JSON.stringify(tally)}.\n\nIssue the ruling.`,
    standin: () => standinRuling(dossier, votes, tally),
  });
  const { verdict, overridden } = clampVerdict(r.value.verdict, dossier);
  const ruling = { ...r.value, verdict, cites: checkCites(r.value.cites, dossier).kept };
  emit({ type: "ruling", ruling, tally, overridden, model: r.model, standin: r.standin });

  // Dennis, the town crier, announces it.
  emit({ type: "status", text: "Dennis is climbing onto the box." });
  const p = await proclaim(dossier, ruling, votes);
  emit({ type: "proclamation", proclamation: p.value, model: p.model, standin: p.standin });
}

function shortError(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 140);
}

// ---- Stand-in answers: deterministic, built from the evidence, clearly labelled on the page ----

function standinOpening(j: Judge, d: Dossier, fair: Position): Opening {
  const m = d.metrics;
  const position = shift(fair, j.lean);
  const facts = d.kind === "proof"
    ? `${d.proof?.count ?? 0} of ${d.proof?.required ?? 1} required proofs`
    : `${m.commits} commits on ${m.activeDays} days, ${m.qualifyingLines} qualifying lines`;
  const argument = {
    hale: fair === "paid"
      ? `The exhibits show ${facts}. Annoyingly, that meets the terms. I will look for padding before I let anyone off this easily.`
      : `The exhibits show ${facts}. Terms are terms, and this court does not grade on a curve.`,
    mercy: `I read ${facts}. That is a person who sat down and tried. The court should weigh effort, not only arithmetic.`,
    ledger: `The record: ${facts}. ${d.kind === "proof" ? "" : `The terms were ${d.terms.minActiveDays} days and ${d.terms.minQualifyingLines} lines. `}The numbers decide this, and only the numbers.`,
  }[j.id];
  return { position, argument, cites: ["E2", "E3"].filter((c) => d.exhibits.some((e) => e.id === c)) };
}

function standinRebuttal(j: Judge, present: Judge[], openings: Map<string, Opening>, d: Dossier): Rebuttal {
  const target = present.find((p) => p.id !== j.id && openings.get(p.id)!.position !== openings.get(j.id)!.position) ?? present.find((p) => p.id !== j.id)!;
  const text = {
    hale: `${target.name} mistakes sympathy for evidence. Exhibit E4 is the whole story.`,
    mercy: `${target.name} counts lines like a miser counts coins. Exhibit E3 shows a person who kept coming back.`,
    ledger: `${target.name} is arguing from mood. I will stay with the figures in E3 and E4.`,
  }[j.id];
  return { addressing: target.id, rebuttal: text, position: openings.get(j.id)!.position, cites: ["E3", "E4"].filter((c) => d.exhibits.some((e) => e.id === c)) };
}

function standinReason(j: Judge, p: Position): string {
  return { hale: `I vote ${p}, and I sleep well.`, mercy: `I vote ${p}, with hope for next week.`, ledger: `${p}: the arithmetic permits nothing else.` }[j.id];
}

function standinRuling(d: Dossier, votes: Array<{ judge: string; vote: Vote }>, tally: Record<Position, number>) {
  // Majority wins; a tie goes to what the plain numbers say.
  const fair = evidentiaryPosition(d);
  const verdict = (Object.entries(tally) as Array<[Position, number]>)
    .sort((a, b) => b[1] - a[1] || (a[0] === fair ? -1 : b[0] === fair ? 1 : 0))[0][0];
  const dissenters = votes.filter((v) => v.vote.position !== verdict);
  return {
    verdict,
    majorityReasoning: d.kind === "proof"
      ? `On the evidence of E2 and E3, ${d.proof?.count ?? 0} of ${d.proof?.required ?? 1} required proofs, the court finds the debt ${verdict}.`
      : `On the evidence of E3 and E4, ${d.metrics.commits} commits across ${d.metrics.activeDays} days and ${d.metrics.qualifyingLines} qualifying lines, against the terms in E2, the court finds the debt ${verdict}.`,
    cites: ["E2", "E3", "E4"],
    dissent: dissenters.length ? dissenters.map((v) => `${judgeById(v.judge)?.name ?? v.judge} would have found "${v.vote.position}"`).join("; ") + "." : null,
  };
}
