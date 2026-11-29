// The vault: each promise's work lives on its own Sprite, separate from Dennis's Sprite,
// so rolling the vault back never touches Dennis's records.
//
//   kept it     (paid)    -> the vault takes a checkpoint; that day is saved
//   you owe me  (default) -> the vault is restored to the last good checkpoint; the day is taken back
//
// Your real work is never touched. Only the vault copy is checkpointed and restored.
// Without access to the Sprites API (local development), the vault is simulated and says so.

import { available, connectorFetch } from "../lib/connectors.js";
import { db } from "../lib/db.js";

export interface VaultOutcome { simulated: boolean; checkpoint: string | null; note: string }

export const vaultName = (promiseId: string) => `dennis-vault-${promiseId}`;

/** Demo towns get a simulated vault, so visitors can't use up the account's Sprites. */
function isDemoPromise(promiseId: string): boolean {
  const row = db.prepare("SELECT u.phone FROM promises p JOIN users u ON u.id = p.user_id WHERE p.id = ?").get(promiseId) as { phone: string } | undefined;
  return Boolean(row?.phone.startsWith("demo:"));
}

export async function vaultIsReal(promiseId?: string): Promise<boolean> {
  if (promiseId && isDemoPromise(promiseId)) return false;
  return available("sprites");
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await connectorFetch("sprites", path, init);
  if (!res.ok) throw new Error(`Sprites API ${init.method ?? "GET"} ${path} -> ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

/** Runs a shell script inside the vault Sprite. */
async function exec(name: string, script: string, stdin?: Buffer): Promise<string> {
  const q = new URLSearchParams();
  q.append("cmd", "bash");
  q.append("cmd", "-lc");
  q.append("cmd", script);
  if (stdin) q.set("stdin", "true");
  const res = await api(`/v1/sprites/${name}/exec?${q}`, {
    method: "POST",
    ...(stdin ? { body: new Uint8Array(stdin), headers: { "Content-Type": "application/octet-stream" } } : {}),
  });
  return res.text();
}

/** Reads an NDJSON progress stream and returns the final message, or throws on an error event. */
async function streamResult(res: Response): Promise<string> {
  let last = "";
  for (const line of (await res.text()).split("\n")) {
    if (!line.trim()) continue;
    const ev = JSON.parse(line) as { type: string; data?: string; error?: string };
    if (ev.type === "error") throw new Error(ev.error ?? "checkpoint failed");
    if (ev.type === "complete" || ev.type === "info") last = ev.data ?? last;
  }
  return last;
}

async function checkpoint(name: string, comment: string): Promise<string> {
  const msg = await streamResult(await api(`/v1/sprites/${name}/checkpoint`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ comment }),
  }));
  const m = msg.match(/\b(v\d+)\b/);
  if (m) return m[1];
  const list = (await (await api(`/v1/sprites/${name}/checkpoints`)).json()) as Array<{ id: string; create_time: string }>;
  return list.sort((a, b) => b.create_time.localeCompare(a.create_time))[0]?.id ?? "unknown";
}

const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Creates the vault Sprite and locks the collateral. */
export async function openVault(promiseId: string, repo: string | null): Promise<VaultOutcome> {
  if (!(await vaultIsReal(promiseId))) return { simulated: true, checkpoint: "v0", note: isDemoPromise(promiseId) ? "Demo: your vault is pretend." : "Your vault is pretend here: the Sprites API isn't connected." };
  const name = vaultName(promiseId);
  await api("/v1/sprites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
  await exec(name, repo
    ? `mkdir -p /vault/proofs && git clone --quiet https://github.com/${shellQuote(repo).slice(1, -1)}.git /vault/repo`
    : "mkdir -p /vault/proofs");
  const id = await checkpoint(name, "Collateral locked");
  return { simulated: false, checkpoint: id, note: `Your work is locked in your vault (${name}, checkpoint ${id}).` };
}

/** A paid day: bring the vault copy up to date and keep it with a checkpoint. */
export async function keepDay(promiseId: string, repo: string | null, day: string, simIndex: number): Promise<VaultOutcome> {
  if (!(await vaultIsReal(promiseId))) return { simulated: true, checkpoint: `v${simIndex}`, note: `Saved ${day} in your vault (pretend checkpoint v${simIndex}).` };
  const name = vaultName(promiseId);
  if (repo) await exec(name, "cd /vault/repo && git pull --quiet --ff-only");
  const id = await checkpoint(name, `Paid ${day}`);
  return { simulated: false, checkpoint: id, note: `Saved ${day} in your vault (checkpoint ${id}).` };
}

/** A default: restore the vault to the last paid checkpoint. */
export async function repossess(promiseId: string, to: string, day: string): Promise<VaultOutcome> {
  if (!(await vaultIsReal(promiseId))) return { simulated: true, checkpoint: to, note: `I took ${day} back. Your vault is rolled back to ${to} (pretend vault).` };
  const name = vaultName(promiseId);
  await streamResult(await api(`/v1/sprites/${name}/checkpoints/${encodeURIComponent(to)}/restore`, { method: "POST" }));
  return { simulated: false, checkpoint: to, note: `I took ${day} back. Your vault is rolled back to checkpoint ${to}.` };
}

/** Files a photo proof into the vault, so it rises and falls with the checkpoints. */
export async function storeProof(promiseId: string, file: string, bytes: Buffer): Promise<void> {
  if (!(await vaultIsReal(promiseId))) return;
  await exec(vaultName(promiseId), `cat > /vault/proofs/${shellQuote(file)}`, bytes);
}
