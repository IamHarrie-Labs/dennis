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
  /** github: commits are the evidence. proof: photos and notes you texted in. */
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
  argument: z.string().describe("Your first take, 40-90 words, in your own voice."),
  cites: z.array(z.string()).describe("Receipt IDs you rely on, e.g. [\"E3\", \"E4\"]. Only ones that exist."),
});
export type Opening = z.infer<typeof OpeningSchema>;

export const RebuttalSchema = z.object({
  addressing: z.string().describe("Who you are answering: hale, mercy or ledger (not yourself)."),
  rebuttal: z.string().describe("Your comeback to them, 30-70 words, in your own voice."),
  position: PositionSchema.describe("Where you stand now. You can change your mind."),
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
  majorityReasoning: z.string().describe("Your call in your own words, 40-90 words, pointing to receipts by ID."),
  cites: z.array(z.string()),
  dissent: z.string().nullable().describe("If anyone at the table disagreed, one sentence on what they said; otherwise null."),
});
export type Ruling = z.infer<typeof RulingSchema>;

export const ProclamationSchema = z.object({
  headline: z.string().describe("A few words, e.g. \"YOU OWE ME\"."),
  proclamation: z.string().describe("Your message to them, 40-80 words, the way you'd text family. Start with their name or something like \"Alright, kid.\""),
  roast: z.array(z.string()).describe("2 or 3 lines teasing the work and the receipts, never who they are."),
  advice: z.array(z.string()).describe("2 or 3 specific things they could do tomorrow, based on the receipts."),
  saying: z.string().describe("One odd saying, the kind an old uncle drops like a proverb. It sounds wise and nearly makes sense, then doesn't. Plain everyday things: fruit, goats, kettles, slippers, rain, generators, palm trees. 8-22 words. Don't explain it and don't tie it back to them."),
  pepTalk: z.string().describe("Your last words to fire them up for tomorrow, 15-35 words. You're in their corner now, like an uncle in the gym before a fight: loud, warm, a bit of swagger. Point at tomorrow's task and tonight's numbers. Talk to them, not about them."),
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
  reason: z.string().describe("One or two sentences, under 40 words, pointing to receipts by ID."),
});
export type HearingVote = z.infer<typeof HearingVoteSchema>;
