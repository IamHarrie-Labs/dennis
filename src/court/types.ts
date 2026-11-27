import { z } from "zod";

/** What the defendant owes for this session. Open court uses an implied "honest week". */
export interface Terms {
  label: string;
  windowDays: number;
  minActiveDays: number;
  minQualifyingLines: number;
}

export const OPEN_COURT_TERMS: Terms = {
  label: "a week of honest work",
  windowDays: 7,
  minActiveDays: 3,
  minQualifyingLines: 150,
};

export interface Exhibit {
  id: string; // "E1", "E2", ...
  title: string;
  summary: string; // plain words the judges and the public read
}

export interface Metrics {
  commits: number;
  activeDays: number;
  activeDayList: string[];
  rawLines: number;
  qualifyingLines: number;
  excludedFiles: number;
  filesChanged: number;
  lowEffortMessages: number;
  whitespaceOnlyCommits: number;
  reverts: number;
  testsTouched: boolean;
  docsTouched: boolean;
  othersCommits: number;
  merges: number;
  lastPushAt: string | null;
}

export interface ProofItem { at: string; kind: "photo" | "note"; text: string }

export interface Dossier {
  /** github: commits are the evidence. proof: photos and notes the debtor texted in. */
  kind?: "github" | "proof" | "plea";
  proof?: { count: number; required: number; items: ProofItem[] };
  defendant: { login: string; name: string | null; avatarUrl: string; profileUrl: string };
  repo: { fullName: string; url: string; description: string | null; language: string | null; stars: number };
  window: { since: string; until: string };
  terms: Terms;
  metrics: Metrics;
  exhibits: Exhibit[];
}

export const POSITIONS = ["paid", "partial", "default"] as const;
export type Position = (typeof POSITIONS)[number];

export const PositionSchema = z.enum(POSITIONS);

export const OpeningSchema = z.object({
  position: PositionSchema,
  argument: z.string().describe("Your opening argument to the court, 40-90 words, in your own voice."),
  cites: z.array(z.string()).describe("Exhibit IDs you rely on, e.g. [\"E3\", \"E4\"]. Only cite exhibits that exist."),
});
export type Opening = z.infer<typeof OpeningSchema>;

export const RebuttalSchema = z.object({
  addressing: z.string().describe("The id of the judge you are answering: hale, mercy or ledger (not yourself)."),
  rebuttal: z.string().describe("Your rebuttal to that judge, 30-70 words, in your own voice."),
  position: PositionSchema.describe("Your position after hearing the others. You may change it."),
  cites: z.array(z.string()),
});
export type Rebuttal = z.infer<typeof RebuttalSchema>;

export const VoteSchema = z.object({
  position: PositionSchema,
  reason: z.string().describe("One sentence, under 25 words."),
});
export type Vote = z.infer<typeof VoteSchema>;

export const RulingSchema = z.object({
  verdict: PositionSchema,
  majorityReasoning: z.string().describe("The court's reasoning, 50-100 words, citing exhibits by ID."),
  cites: z.array(z.string()),
  dissent: z.string().nullable().describe("If any judge voted differently, one sentence summarising their dissent; otherwise null."),
});
export type Ruling = z.infer<typeof RulingSchema>;

export const ProclamationSchema = z.object({
  headline: z.string().describe("A short all-caps headline, e.g. \"FOUND IN DEFAULT\"."),
  proclamation: z.string().describe("The formal announcement, beginning 'Hear ye, hear ye!', 50-90 words."),
  roast: z.array(z.string()).describe("2 or 3 roast lines about the work and the evidence, never about the person's identity, looks, or background."),
  advice: z.array(z.string()).describe("2 or 3 specific, actionable pieces of advice drawn from the evidence."),
});
export type Proclamation = z.infer<typeof ProclamationSchema>;

/** Everything that happens in a trial, in order. Stored and streamed to the page. */
export type CourtEvent =
  | { type: "status"; text: string }
  | { type: "dossier"; dossier: Dossier }
  | { type: "opening"; judge: string; opening: Opening; struck: string[]; model: string; standin: boolean }
  | { type: "rebuttal"; judge: string; rebuttal: Rebuttal; struck: string[]; model: string; standin: boolean }
  | { type: "vote"; judge: string; vote: Vote; model: string; standin: boolean }
  | { type: "ruling"; ruling: Ruling; tally: Record<Position, number>; overridden: string | null; model: string; standin: boolean }
  | { type: "proclamation"; proclamation: Proclamation; model: string; standin: boolean }
  | { type: "audio"; file: string }
  | { type: "hearing_vote"; judge: string; vote: HearingVote; model: string; standin: boolean }
  | { type: "hearing_ruling"; ruling: HearingVote; tally: { accepted: number; rejected: number }; model: string; standin: boolean }
  | { type: "sentence"; lines: string[] }
  | { type: "error"; text: string }
  | { type: "adjourned" };

export const HearingVoteSchema = z.object({
  ruling: z.enum(["accepted", "rejected"]),
  reason: z.string().describe("One or two sentences, under 40 words, citing exhibits by ID."),
});
export type HearingVote = z.infer<typeof HearingVoteSchema>;
