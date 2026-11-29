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
  "It's your Uncle Dennis. Here's what you can text me:",
  "LOGIN: a link to your page",
  "STATUS: what you owe me today",
  "DONE <what you did>: send proof as a note (or just send a photo)",
  "EXCUSE <why>: tell me why you missed a day",
  "STOP: stop getting updates about someone else",
].join("\n");

const loginText = (userId: string) => `Here's your link. It works once, for 20 minutes:\n${config.publicUrl}/auth/${createLoginLink(userId)}`;

export async function handleInbound(m: Inbound, reply: (body: string) => Promise<void>): Promise<void> {
  const existing = userByPhone(m.from);

  if (m.attachment) {
    if (!existing) { await reply(`Hey, it's Uncle Dennis. Text LOGIN first so I know who you are.`); return; }
    const p = proofPromise(existing.id);
    if (!p) { await reply("You haven't made me a promise that takes photos yet. Text LOGIN and set one up."); return; }
    const bytes = await m.attachment.read();
    const ext = (m.attachment.mimeType.split("/")[1] ?? "bin").replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
    const name = `${newId()}.${ext}`;
    const dir = join(config.dbPath, "..", "proofs");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), bytes);
    const description = await describePhoto(bytes, m.attachment.mimeType, p.title).catch(() => "A photo came in, but I couldn't get a good look at it.");
    const r = addProof(p, "photo", description, { path: join(dir, name), mime: m.attachment.mimeType });
    await storeProof(p.id, name, bytes).catch((e) => console.error("[vault] proof", e));
    if (r) await reply(`Got it. "${p.title}", ${prettyDay(r.day)}: that's ${r.count} of ${r.owed} ${unitWord(p, r.owed)}.\nWhat I see: ${description}`);
    return;
  }

  const cmd = parseCommand(m.text ?? "");

  if (cmd.kind === "join") {
    const f = acceptInvite(cmd.code, m.from);
    if (!f) { await reply("That code doesn't match anyone. Check it with whoever sent it to you."); return; }
    const owner = userById(f.user_id);
    await reply(`Hey ${f.name}, it's Uncle Dennis. I'll keep you posted on ${owner ? displayName(owner) : "them"}. Text STOP any time to stop.`);
    if (owner) await send(owner.phone, `${f.name} is in. They'll hear how you're doing from now on.`, { userId: owner.id });
    return;
  }
  if (cmd.kind === "stop") {
    const n = stopAll(m.from);
    await reply(n ? "Done. You won't hear from me about them anymore." : "You weren't getting updates about anyone. Nothing to stop.");
    return;
  }

  // Everything else is for people with promises. Texting Dennis is how you sign up.
  const { user, created } = existing ? { user: existing, created: false } : findOrCreateUser(m.from);
  if (created) {
    await reply(`Hey, it's your Uncle Dennis. Make me a promise and I'll check every night that you kept it. The family will have opinions, trust me.\n\nWhat should I call you? Reply "call me" and your first name.\n\n${loginText(user.id)}`);
    return;
  }

  switch (cmd.kind) {
    case "help": await reply(HELP); return;
    case "login": await reply(loginText(user.id)); return;
    case "name": {
      setName(user.id, cmd.name);
      await reply(`Got it, ${cmd.name.slice(0, 40)}.`);
      return;
    }
    case "status": {
      const ps = activePromisesOf(user.id);
      if (!ps.length) { await reply("You don't owe me anything. Suspicious. Text LOGIN to make a promise."); return; }
      await reply(ps.map((p) => {
        const d = currentDay(p.id);
        return d ? `"${p.title}": you owe me ${d.owed} ${unitWord(p, d.owed)} by ${prettyDay(d.day)}.` : `"${p.title}": nothing due.`;
      }).join("\n"));
      return;
    }
    case "proof": {
      const p = proofPromise(user.id);
      if (!p) { await reply("None of your promises take notes. For GitHub ones I just check your commits."); return; }
      const r = addProof(p, "note", cmd.text);
      if (r) await reply(`Got it. "${p.title}", ${prettyDay(r.day)}: ${r.count} of ${r.owed} ${unitWord(p, r.owed)}.`);
      return;
    }
    case "excuse":
    case "other": {
      for (const p of activePromisesOf(user.id)) {
        const day = pleadableDay(p);
        if (day) {
          holdHearing(p, user, day, cmd.text);
          await reply(`Alright, I'll run your excuse for ${prettyDay(day.day)} past the family. I'll text you what we decide.`);
          return;
        }
      }
      await reply(cmd.kind === "excuse" ? "You haven't missed anything lately. Save the excuse for when you need it." : HELP);
      return;
    }
  }
}

function proofPromise(userId: string): Promise_ | undefined {
  return activePromisesOf(userId).find((p) => p.kind === "proof");
}
