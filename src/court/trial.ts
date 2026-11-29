// A full court session: evidence, opening opinions, rebuttals, votes, ruling, proclamation.

import { config } from "../config.js";
import { ask } from "../lib/llm.js";
import { DENNIS, proclaim } from "./crier.js";
import { checkCites, clampVerdict } from "./guardrails.js";
import { COURT_RULES, JUDGES, SAY, evidentiaryPosition, exhibitsText, judgeById, shift, type Judge } from "./judges.js";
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
  emit({ type: "status", text: "The family is looking at the receipts." });
  const openings = new Map<string, Opening>();
  await Promise.all(JUDGES.map(async (j) => {
    try {
      const r = await ask({
        provider: j.provider, model: j.model(), system: system(j), schema: OpeningSchema,
        prompt: `${evidence}\n\nYour first take: did ${dossier.defendant.login} keep the promise?`,
        standin: () => standinOpening(j, dossier, fair),
      });
      const { kept, struck } = checkCites(r.value.cites, dossier);
      // A one-word "opinion" isn't a take. Use the scripted one, and label it as such.
      const tooShort = wordCount(r.value.argument) < 8;
      const opening = { ...r.value, cites: kept, argument: tooShort ? standinOpening(j, dossier, r.value.position).argument : r.value.argument };
      if (tooShort) r.standin = true;
      openings.set(j.id, opening);
      present.push(j);
      emit({ type: "opening", judge: j.id, opening, struck, model: r.model, standin: r.standin });
    } catch (e) {
      emit({ type: "error", text: `${j.name} didn't make it to the table (${shortError(e)}).` });
    }
  }));
  if (present.length === 0) throw new Error("Nobody made it to the table. Check the model connectors.");

  // Round 2: rebuttals. Each judge sees every opening and answers one colleague.
  if (present.length > 1) {
    emit({ type: "status", text: "The family is arguing about it." });
    const openingsText = present.map((j) => `${j.name} (${j.id}) argued "${openings.get(j.id)!.position}": ${openings.get(j.id)!.argument}`).join("\n\n");
    await Promise.all(present.map(async (j) => {
      try {
        const r = await ask({
          provider: j.provider, model: j.model(), system: system(j), schema: RebuttalSchema,
          prompt: `${evidence}\n\nWhat everyone said first:\n\n${openingsText}\n\nAnswer the one you disagree with most. You can change your mind.`,
          standin: () => standinRebuttal(j, present, openings, dossier),
        });
        const { kept, struck } = checkCites(r.value.cites, dossier);
        let rebuttal: Rebuttal = {
          ...r.value,
          cites: kept,
          addressing: present.some((p) => p.id === r.value.addressing && p.id !== j.id) ? r.value.addressing : present.find((p) => p.id !== j.id)!.id,
        };
        // A one-word comeback isn't a comeback. Use the scripted one, and label it as such.
        if (wordCount(rebuttal.rebuttal) < 6) {
          const s = standinRebuttal(j, present, openings, dossier);
          rebuttal = { ...rebuttal, rebuttal: s.rebuttal, addressing: s.addressing };
          r.standin = true;
        }
        openings.set(j.id, { ...openings.get(j.id)!, position: rebuttal.position });
        emit({ type: "rebuttal", judge: j.id, rebuttal, struck, model: r.model, standin: r.standin });
      } catch (e) {
        emit({ type: "error", text: `${j.name} kept quiet this round (${shortError(e)}).` });
      }
    }));
  }

  // Round 3: final votes.
  emit({ type: "status", text: "Everyone's having their final say." });
  const votes: Array<{ judge: string; vote: Vote }> = [];
  const debate = present.map((j) => `${j.name} (${j.id}) now holds "${openings.get(j.id)!.position}".`).join("\n");
  await Promise.all(present.map(async (j) => {
    try {
      const r = await ask({
        provider: j.provider, model: j.model(), system: system(j), schema: VoteSchema,
        prompt: `${evidence}\n\nWhere everyone stands:\n${debate}\n\nGive your final say.`,
        standin: () => ({ position: openings.get(j.id)!.position, reason: standinReason(j, openings.get(j.id)!.position) }),
      });
      if (wordCount(r.value.reason) < 4) { r.value = { ...r.value, reason: standinReason(j, r.value.position) }; r.standin = true; }
      votes.push({ judge: j.id, vote: r.value });
      emit({ type: "vote", judge: j.id, vote: r.value, model: r.model, standin: r.standin });
    } catch (e) {
      const position = openings.get(j.id)!.position;
      votes.push({ judge: j.id, vote: { position, reason: "Going with what they said earlier." } });
      emit({ type: "error", text: `${j.name}'s final say was taken from what they said earlier (${shortError(e)}).` });
    }
  }));

  const tally: Record<Position, number> = { paid: 0, partial: 0, default: 0 };
  for (const v of votes) tally[v.vote.position]++;

  // The Chief Justice reads the whole debate and rules. Code then checks the ruling against the evidence.
  emit({ type: "status", text: "Uncle Dennis is making the call." });
  const transcript = present.map((j) => {
    const o = openings.get(j.id)!;
    const v = votes.find((x) => x.judge === j.id)?.vote;
    return `${j.name}: final vote "${v?.position ?? o.position}". ${o.argument} ${v ? `Closing: ${v.reason}` : ""}`;
  }).join("\n\n");
  const r = await ask({
    provider: config.models.chiefProvider, model: config.models.chief, schema: RulingSchema,
    system:
      `${DENNIS}\n\nThe family has argued about it and now you make the call. Go with the majority unless the receipts clearly say otherwise, and if you overrule them, say so and say why.\n\n` + COURT_RULES,
    prompt: `${evidence}\n\nWhat the family said:\n\n${transcript}\n\nThe count: ${JSON.stringify(tally)}.\n\nMake your call.`,
    standin: () => standinRuling(dossier, votes, tally),
  });
  const { verdict, overridden } = clampVerdict(r.value.verdict, dossier);
  const ruling = { ...r.value, verdict, cites: checkCites(r.value.cites, dossier).kept };
  emit({ type: "ruling", ruling, tally, overridden, model: r.model, standin: r.standin });

  // Uncle Dennis tells them how it went.
  emit({ type: "status", text: "Uncle Dennis is typing..." });
  const p = await proclaim(dossier, ruling, votes);
  emit({ type: "proclamation", proclamation: p.value, model: p.model, standin: p.standin });
}

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function shortError(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 140);
}

// ---- Stand-in answers: deterministic, built from the evidence, clearly labelled on the page ----

function standinOpening(j: Judge, d: Dossier, fair: Position): Opening {
  const m = d.metrics;
  const position = shift(fair, j.lean);
  const facts = d.kind === "proof"
    ? `${d.proof?.count ?? 0} of ${d.proof?.required ?? 1} required proofs`
    : `${m.commits} commits on ${m.activeDays} days, ${m.qualifyingLines} lines that count`;
  const argument = {
    hale: fair === "paid"
      ? `I see ${facts}. Fine, that meets the deal. I'm still checking for padding before anyone gets a pat on the back.`
      : `I see ${facts}. A deal is a deal, and I don't grade on a curve.`,
    mercy: `I see ${facts}. That's somebody who sat down and tried. Effort counts in this house, not just arithmetic.`,
    ledger: `Numbers: ${facts}. ${d.kind === "proof" ? "" : `The deal was ${d.terms.minActiveDays} days and ${d.terms.minQualifyingLines} lines. `}That's all I need to know.`,
  }[j.id];
  return { position, argument, cites: ["E2", "E3"].filter((c) => d.exhibits.some((e) => e.id === c)) };
}

function standinRebuttal(j: Judge, present: Judge[], openings: Map<string, Opening>, d: Dossier): Rebuttal {
  const target = present.find((p) => p.id !== j.id && openings.get(p.id)!.position !== openings.get(j.id)!.position) ?? present.find((p) => p.id !== j.id)!;
  const text = {
    hale: `${target.name}, feeling sorry for them isn't proof. Look at E4.`,
    mercy: `${target.name}, you count lines like you're counting change. E3 shows they kept coming back.`,
    ledger: `${target.name}, that's a feeling, not a number. I'm sticking with E3 and E4.`,
  }[j.id];
  return { addressing: target.id, rebuttal: text, position: openings.get(j.id)!.position, cites: ["E3", "E4"].filter((c) => d.exhibits.some((e) => e.id === c)) };
}

function standinReason(j: Judge, p: Position): string {
  const said = SAY[p][0].toUpperCase() + SAY[p].slice(1);
  return { hale: `${said}. And I'll sleep fine tonight.`, mercy: `${said}, and I'm hoping for better next week.`, ledger: `${said}. The maths doesn't leave room for anything else.` }[j.id];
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
      ? `E2 and E3 say ${d.proof?.count ?? 0} of ${d.proof?.required ?? 1} proofs came in. I'm calling it ${SAY[verdict]}.`
      : `E3 and E4 say ${d.metrics.commits} commits over ${d.metrics.activeDays} days and ${d.metrics.qualifyingLines} lines that count, against the deal in E2. I'm calling it ${SAY[verdict]}.`,
    cites: ["E2", "E3", "E4"],
    dissent: dissenters.length ? dissenters.map((v) => `${judgeById(v.judge)?.name ?? v.judge} said ${SAY[v.vote.position]}`).join("; ") + "." : null,
  };
}
