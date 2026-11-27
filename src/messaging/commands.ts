// What Dennis does with each text he receives.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config.js";
import { acceptInvite, createLoginLink, displayName, findOrCreateUser, setName, stopAll, userById, userByPhone } from "../accounts/accounts.js";
import { holdHearing, pleadableDay } from "../court/hearing.js";
import { newId } from "../lib/db.js";
import { prettyDay } from "../lib/time.js";
import { activePromisesOf, addProof, currentDay, unitWord, type Promise_ } from "../loans/promises.js";
import { storeProof } from "../loans/vault.js";
import { describePhoto } from "../services/extras.js";
import { send, type Inbound } from "./imessage.js";

export type Command =
  | { kind: "help" } | { kind: "login" } | { kind: "status" } | { kind: "stop" }
  | { kind: "join"; code: string } | { kind: "proof"; text: string } | { kind: "excuse"; text: string }
  | { kind: "name"; name: string } | { kind: "other"; text: string };

/** Reads a text message. Plain words, forgiving about case and punctuation. */
export function parseCommand(raw: string): Command {
  const t = raw.trim();
  const w = t.toLowerCase().replace(/[.!?]+$/, "");
  if (/^(help|\?|commands)$/.test(w)) return { kind: "help" };
  if (/^(login|log in|sign ?in|link)$/.test(w)) return { kind: "login" };
  if (/^(status|balance|owe|what do i owe)$/.test(w)) return { kind: "status" };
  if (/^(stop|unsubscribe|leave)$/.test(w)) return { kind: "stop" };
  let m = t.match(/^join\s+([a-z0-9]{4,8})$/i);
  if (m) return { kind: "join", code: m[1].toUpperCase() };
  m = t.match(/^(?:done|proof|did it)[:\s-]+([\s\S]+)$/i);
  if (m) return { kind: "proof", text: m[1].trim() };
  m = t.match(/^(?:excuse|plea|because)[:\s-]+([\s\S]+)$/i);
  if (m) return { kind: "excuse", text: m[1].trim() };
  m = t.match(/^(?:my name is|call me|name)[:\s]+(.{1,40})$/i);
  if (m) return { kind: "name", name: m[1].trim() };
  return { kind: "other", text: t };
}

const HELP = [
  "I'm Dennis, the town crier of the Debtors' Court.",
  "LOGIN: get a link to your town",
  "STATUS: what you owe today",
  "DONE <what you did>: send a note as proof (or just send a photo)",
  "EXCUSE <why>: plead a bad day before the bench",
  "STOP: stop hearing about someone else's town",
].join("\n");

const loginText = (userId: string) => `Your link to your town (works once, for 20 minutes):\n${config.publicUrl}/auth/${createLoginLink(userId)}`;

export async function handleInbound(m: Inbound, reply: (body: string) => Promise<void>): Promise<void> {
  const existing = userByPhone(m.from);

  if (m.attachment) {
    if (!existing) { await reply(`Hear ye! I'm Dennis. Text LOGIN to start your own town first.`); return; }
    const p = proofPromise(existing.id);
    if (!p) { await reply("You have no promise that takes photo proof. Make one in your town first. Text LOGIN for a link."); return; }
    const bytes = await m.attachment.read();
    const ext = (m.attachment.mimeType.split("/")[1] ?? "bin").replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
    const name = `${newId()}.${ext}`;
    const dir = join(config.dbPath, "..", "proofs");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), bytes);
    const description = await describePhoto(bytes, m.attachment.mimeType, p.title).catch(() => "A photo was submitted. The clerk could not examine it.");
    const r = addProof(p, "photo", description, { path: join(dir, name), mime: m.attachment.mimeType });
    await storeProof(p.id, name, bytes).catch((e) => console.error("[vault] proof", e));
    if (r) await reply(`Exhibit received for "${p.title}" on ${prettyDay(r.day)}: ${r.count} of ${r.owed} ${unitWord(p, r.owed)}.\nThe clerk notes: ${description}`);
    return;
  }

  const cmd = parseCommand(m.text ?? "");

  if (cmd.kind === "join") {
    const f = acceptInvite(cmd.code, m.from);
    if (!f) { await reply("That code doesn't match any town. Check it with the person who invited you."); return; }
    const owner = userById(f.user_id);
    await reply(`Welcome to ${owner ? displayName(owner) : "their"} town, ${f.name}. You'll hear every verdict. Reply STOP to leave.`);
    if (owner) await send(owner.phone, `${f.name} joined your town. They'll hear every verdict from now on.`, { userId: owner.id });
    return;
  }
  if (cmd.kind === "stop") {
    const n = stopAll(m.from);
    await reply(n ? "You've left. You won't hear any more verdicts." : "You weren't following anyone's town. Nothing to stop.");
    return;
  }

  // Everything else belongs to debtors. Texting Dennis is how you sign up.
  const { user, created } = existing ? { user: existing, created: false } : findOrCreateUser(m.from);
  if (created) {
    await reply(`Hear ye! I'm Dennis, the town crier. Make a promise, and three judges will check every night whether you kept it. I'll tell your friends.\n\nWhat should I call you? Reply "call me" and your first name.\n\n${loginText(user.id)}`);
    return;
  }

  switch (cmd.kind) {
    case "help": await reply(HELP); return;
    case "login": await reply(loginText(user.id)); return;
    case "name": {
      setName(user.id, cmd.name);
      await reply(`Noted. The town will know you as ${cmd.name.slice(0, 40)}.`);
      return;
    }
    case "status": {
      const ps = activePromisesOf(user.id);
      if (!ps.length) { await reply("You owe nothing. Suspicious. Text LOGIN to make a promise."); return; }
      await reply(ps.map((p) => {
        const d = currentDay(p.id);
        return d ? `"${p.title}": ${d.owed} ${unitWord(p, d.owed)} due ${prettyDay(d.day)}.` : `"${p.title}": nothing due.`;
      }).join("\n"));
      return;
    }
    case "proof": {
      const p = proofPromise(user.id);
      if (!p) { await reply("You have no promise that takes notes as proof. GitHub promises are checked from your commits."); return; }
      const r = addProof(p, "note", cmd.text);
      if (r) await reply(`Noted for "${p.title}" on ${prettyDay(r.day)}: ${r.count} of ${r.owed} ${unitWord(p, r.owed)}.`);
      return;
    }
    case "excuse":
    case "other": {
      for (const p of activePromisesOf(user.id)) {
        const day = pleadableDay(p);
        if (day) {
          holdHearing(p, user, day, cmd.text);
          await reply(`The bench will hear your excuse for ${prettyDay(day.day)}. Dennis will text you the ruling.`);
          return;
        }
      }
      await reply(cmd.kind === "excuse" ? "There's no recent bad day to plead. Save it for when you need it." : HELP);
      return;
    }
  }
}

function proofPromise(userId: string): Promise_ | undefined {
  return activePromisesOf(userId).find((p) => p.kind === "proof");
}
