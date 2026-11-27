// The bailiff collects evidence from GitHub. No AI, no opinions: only numbers and facts.

import { connectorJson } from "../lib/connectors.js";
import type { Dossier, Exhibit, Metrics, Terms } from "./types.js";

interface GhUser { login: string; name: string | null; avatar_url: string; html_url: string }
interface GhRepo {
  full_name: string; html_url: string; description: string | null; language: string | null;
  stargazers_count: number; fork: boolean; archived: boolean; pushed_at: string | null;
}
interface GhCommitListItem {
  sha: string;
  author: { login: string } | null;
  commit: { message: string; author: { name: string; date: string } | null };
  parents: Array<{ sha: string }>;
}
interface GhFile { filename: string; additions: number; deletions: number; status: string; patch?: string }
interface GhCommit extends GhCommitListItem { files?: GhFile[] }

const MAX_COMMITS_INSPECTED = 25;

const EXCLUDED = [
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|go\.sum|Gemfile\.lock|composer\.lock|uv\.lock)$/,
  /(^|\/)(dist|build|out|vendor|node_modules|\.next|coverage)\//,
  /\.(min\.js|min\.css|map|snap)$/,
  /\.(png|jpe?g|gif|webp|ico|pdf|zip|woff2?|ttf|mp3|mp4)$/i,
];
const TEST_FILE = /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[a-z]+$/i;
const DOC_FILE = /\.(md|mdx|rst|txt)$/i;
const LOW_EFFORT = /^(wip|fix(es|ed)?|update[sd]?|changes?|stuff|asdf+|test(ing)?|tmp|minor|misc|commit|save|done|ok|final|\.+|-+)\b.{0,12}$/i;

export class EvidenceError extends Error {}

export async function gatherEvidence(
  login: string, repoName: string | undefined, terms: Terms,
  window: { since: Date; until: Date } = { since: new Date(Date.now() - terms.windowDays * 86_400_000), until: new Date() },
): Promise<Dossier> {
  const now = window.until;
  const user = await connectorJson<GhUser>("github", `/users/${encodeURIComponent(login)}`).catch(() => {
    throw new EvidenceError(`No GitHub user called "${login}".`);
  });

  let repo: GhRepo;
  if (repoName) {
    repo = await connectorJson<GhRepo>("github", `/repos/${encodeURIComponent(user.login)}/${encodeURIComponent(repoName)}`).catch(() => {
      throw new EvidenceError(`No public repo "${user.login}/${repoName}".`);
    });
  } else {
    const repos = await connectorJson<GhRepo[]>("github", `/users/${encodeURIComponent(user.login)}/repos?sort=pushed&per_page=30&type=owner`);
    const pick = repos.find((r) => !r.fork && !r.archived);
    if (!pick) throw new EvidenceError(`${user.login} has no public repos of their own to put on trial.`);
    repo = pick;
  }

  const since = window.since;
  let list: GhCommitListItem[] = [];
  try {
    list = await connectorJson<GhCommitListItem[]>(
      "github",
      `/repos/${repo.full_name}/commits?since=${since.toISOString()}&until=${now.toISOString()}&per_page=100`,
    );
  } catch (e) {
    if (!String(e).includes("409")) throw e; // 409 = empty repository
  }

  const byDefendant = list.filter((c) => c.author?.login?.toLowerCase() === user.login.toLowerCase());
  // A merge brings in other people's work, so it never counts as the defendant's payment.
  const merges = byDefendant.filter((c) => c.parents.length > 1).length;
  const mine = byDefendant.filter((c) => c.parents.length <= 1);
  const others = list.length - byDefendant.length;
  const inspected = await Promise.all(
    mine.slice(0, MAX_COMMITS_INSPECTED).map((c) => connectorJson<GhCommit>("github", `/repos/${repo.full_name}/commits/${c.sha}`)),
  );

  const metrics = { ...measure(inspected, mine, others, repo.pushed_at), merges };
  const dossier: Dossier = {
    kind: "github",
    defendant: { login: user.login, name: user.name, avatarUrl: user.avatar_url, profileUrl: user.html_url },
    repo: {
      fullName: repo.full_name, url: repo.html_url, description: repo.description,
      language: repo.language, stars: repo.stargazers_count,
    },
    window: { since: since.toISOString(), until: now.toISOString() },
    terms,
    metrics,
    exhibits: [],
  };
  dossier.exhibits = buildExhibits(dossier, inspected, mine.length > MAX_COMMITS_INSPECTED);
  return dossier;
}

function isWhitespaceOnly(files: GhFile[]): boolean {
  const added: string[] = [];
  const removed: string[] = [];
  for (const f of files) {
    if (f.patch === undefined) return false; // binary or too large: can't tell, so don't accuse
    for (const line of f.patch.split("\n")) {
      if (line.startsWith("+") && !line.startsWith("+++")) added.push(line.slice(1).replace(/\s+/g, ""));
      if (line.startsWith("-") && !line.startsWith("---")) removed.push(line.slice(1).replace(/\s+/g, ""));
    }
  }
  if (added.length + removed.length === 0) return false;
  const a = added.filter(Boolean).sort().join("\n");
  const r = removed.filter(Boolean).sort().join("\n");
  return a === r;
}

export function measure(inspected: GhCommit[], mine: GhCommitListItem[], others: number, lastPushAt: string | null): Metrics {
  const days = new Set<string>();
  for (const c of mine) if (c.commit.author?.date) days.add(c.commit.author.date.slice(0, 10));

  let raw = 0, qualifying = 0, excluded = 0, whitespace = 0, reverts = 0;
  let tests = false, docs = false;
  const files = new Set<string>();
  for (const c of inspected) {
    const cf = c.files ?? [];
    const ws = isWhitespaceOnly(cf);
    if (ws) whitespace++;
    if (/^revert/i.test(c.commit.message)) reverts++;
    for (const f of cf) {
      files.add(f.filename);
      const lines = f.additions + f.deletions;
      raw += lines;
      if (EXCLUDED.some((re) => re.test(f.filename))) { excluded++; continue; }
      if (TEST_FILE.test(f.filename)) tests = true;
      if (DOC_FILE.test(f.filename)) docs = true;
      if (!ws) qualifying += lines;
    }
  }
  return {
    commits: mine.length,
    activeDays: days.size,
    activeDayList: [...days].sort(),
    rawLines: raw,
    qualifyingLines: qualifying,
    excludedFiles: excluded,
    filesChanged: files.size,
    lowEffortMessages: mine.filter((c) => LOW_EFFORT.test(c.commit.message.split("\n")[0].trim()) || c.commit.message.trim().length < 6).length,
    whitespaceOnlyCommits: whitespace,
    reverts,
    testsTouched: tests,
    docsTouched: docs,
    othersCommits: others,
    merges: 0,
    lastPushAt,
  };
}

function buildExhibits(d: Dossier, inspected: GhCommit[], truncated: boolean): Exhibit[] {
  const m = d.metrics;
  const t = d.terms;
  const ex: Exhibit[] = [];
  const add = (title: string, summary: string) => ex.push({ id: `E${ex.length + 1}`, title, summary });

  add("The repository",
    `${d.repo.fullName}${d.repo.language ? `, written mostly in ${d.repo.language}` : ""}, ${d.repo.stars} stars. ` +
    `${d.repo.description ? `Described as: "${d.repo.description}".` : "It has no description."}`);

  add("The terms",
    t.windowDays === 1
      ? `The defendant owed ${t.label}: at least ${t.minQualifyingLines} lines of real changes on this day.`
      : `The defendant owed ${t.label}: activity on at least ${t.minActiveDays} of the last ${t.windowDays} days and at least ${t.minQualifyingLines} lines of real changes.`);

  add("The commit ledger",
    m.commits === 0
      ? `No commits by ${d.defendant.login} ${t.windowDays === 1 ? "on the day in question" : `in the last ${t.windowDays} days`}. Last push to the repo: ${m.lastPushAt ? m.lastPushAt.slice(0, 10) : "never"}.`
      : `${m.commits} commit${m.commits === 1 ? "" : "s"} by ${d.defendant.login} on ${m.activeDays} different day${m.activeDays === 1 ? "" : "s"} ` +
        `(${m.activeDayList.join(", ")}). Required: ${t.minActiveDays} days.`);

  add("Lines of real work",
    `${m.qualifyingLines} qualifying lines changed, out of ${m.rawLines} raw lines. ` +
    `${m.excludedFiles} file change${m.excludedFiles === 1 ? "" : "s"} excluded as lockfiles, build output or binaries. Required: ${t.minQualifyingLines}.` +
    (truncated ? ` Only the first ${inspected.length} commits were inspected in detail.` : ""));

  if (m.commits === 0 && m.merges) add("Suspicious activity", `The only activity was ${m.merges} merge commit${m.merges === 1 ? "" : "s"}, which bring in other people's work and do not count.`);
  if (m.commits > 0) {
    const msgs = inspected.slice(0, 12).map((c) => `"${c.commit.message.split("\n")[0].slice(0, 70)}"`);
    add("The commit messages",
      `${msgs.join("; ")}. ${m.lowEffortMessages} of ${m.commits} messages are low-effort (like "wip" or "fix").`);

    add("What was touched",
      `${m.filesChanged} distinct files. Tests ${m.testsTouched ? "were" : "were not"} touched. Documentation ${m.docsTouched ? "was" : "was not"} touched.`);

    const flags: string[] = [];
    if (m.whitespaceOnlyCommits) flags.push(`${m.whitespaceOnlyCommits} commit${m.whitespaceOnlyCommits === 1 ? " changes" : "s change"} only whitespace or reorder lines`);
    if (m.reverts) flags.push(`${m.reverts} revert${m.reverts === 1 ? "" : "s"}`);
    if (m.merges) flags.push(`${m.merges} merge commit${m.merges === 1 ? " was" : "s were"} left out, because merges bring in other people's work`);
    if (m.othersCommits) flags.push(`${m.othersCommits} commit${m.othersCommits === 1 ? " was" : "s were"} made by someone else and do not count`);
    add("Suspicious activity", flags.length ? `${flags.join("; ")}.` : "Nothing suspicious found.");
  }
  return ex;
}
