import { caseEvents, newCase, recordEvent } from "../lib/db.js";
import { speak } from "../services/extras.js";
import { EvidenceError, gatherEvidence } from "./bailiff.js";
import { runTrial } from "./trial.js";
import { OPEN_COURT_TERMS } from "./types.js";

const LOGIN = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
const REPO = /^[\w.-]{1,100}$/;

export function parseDefendant(input: string): { login: string; repo?: string } | null {
  const s = input.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/^@/, "").replace(/\/+$/, "");
  const [login, repo] = s.split("/");
  if (!login || !LOGIN.test(login)) return null;
  if (repo !== undefined && !REPO.test(repo)) return null;
  return { login, repo };
}

/** Opens an open-court case and runs it in the background. Returns the case id at once. */
export function openCourt(login: string, repo?: string): string {
  const id = newCase("open", login, repo ?? null);
  const emit = (e: Parameters<typeof recordEvent>[1]) => recordEvent(id, e);
  (async () => {
    try {
      emit({ type: "status", text: `Pulling up ${login}'s GitHub.` });
      const dossier = await gatherEvidence(login, repo, OPEN_COURT_TERMS);
      await runTrial(dossier, emit);
      const last = caseEvents(id).map((r) => r.event).reverse().find((ev) => ev.type === "proclamation");
      if (last && last.type === "proclamation") {
        emit({ type: "status", text: "Uncle Dennis is recording a voice note." });
        const audio = await speak(id, `${last.proclamation.proclamation} ${last.proclamation.roast[0] ?? ""} ${last.proclamation.pepTalk ?? ""}`).catch((err) => { console.error("[voice]", err); return null; });
        if (audio) emit({ type: "audio", file: audio });
      }
    } catch (e) {
      const msg = e instanceof EvidenceError ? e.message : `${e instanceof Error ? e.message : e}`;
      emit({ type: "error", text: `Something went wrong: ${msg.slice(0, 300)}` });
      if (!(e instanceof EvidenceError)) console.error(`[case ${id}]`, e);
    } finally {
      emit({ type: "adjourned" });
    }
  })();
  return id;
}
