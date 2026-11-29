// Dennis's iMessage line, through Photon Spectrum.
//
// Every message Dennis sends is also written to the outbox table, so the site can show
// what was sent. Without Photon credentials, messages are only logged there.

import { readFileSync } from "node:fs";
import { Spectrum, text, voice } from "spectrum-ts";
import { imessage } from "@spectrum-ts/imessage";
import { config } from "../config.js";
import { db, now } from "../lib/db.js";
import { isTelegramHandle, sendTelegram } from "./telegram.js";

export interface Inbound {
  from: string; // E.164 phone or iMessage email
  text: string | null;
  attachment: { name: string; mimeType: string; read: () => Promise<Buffer> } | null;
}

type Handler = (m: Inbound, reply: (body: string) => Promise<void>) => Promise<void>;

// The SDK's generic types are deep; we only use this small surface.
interface SpaceLike { send: (...content: unknown[]) => Promise<unknown> }
interface ImLike { space: { create: (user: string) => Promise<SpaceLike> } }

let im: ImLike | null = null;
const spaces = new Map<string, SpaceLike>();

export const messagingEnabled = () => Boolean(config.photon.projectId && config.photon.projectSecret);
export const messagingLive = () => im !== null;

export async function startMessaging(handle: Handler): Promise<void> {
  if (!messagingEnabled()) {
    console.log("[imessage] Photon is not configured. Messages are logged to the outbox only.");
    return;
  }
  let delay = 2000;
  for (;;) {
    try {
      const app = await Spectrum({
        projectId: config.photon.projectId,
        projectSecret: config.photon.projectSecret,
        providers: [imessage.config()],
      });
      im = imessage(app) as unknown as ImLike;
      console.log("[imessage] Connected to Photon.");
      delay = 2000;
      for await (const [space, message] of app.messages) {
        const m = message as unknown as {
          direction?: string;
          sender?: { id?: string };
          content: { type: string; text?: string; name?: string; mimeType?: string; read?: () => Promise<Buffer> };
        };
        if (m.direction === "outbound") continue;
        const from = m.sender?.id;
        if (!from) continue;
        spaces.set(from, space as unknown as SpaceLike);
        const inbound: Inbound = {
          from,
          text: m.content.type === "text" ? (m.content.text ?? "") : null,
          attachment: m.content.type === "attachment" && m.content.read
            ? { name: m.content.name ?? "photo", mimeType: m.content.mimeType ?? "application/octet-stream", read: m.content.read }
            : null,
        };
        handle(inbound, async (body) => { await send(from, body); }).catch((e) => console.error("[imessage] handler failed:", e));
      }
    } catch (e) {
      im = null;
      console.error(`[imessage] Connection lost (${e instanceof Error ? e.message : e}). Retrying in ${delay / 1000}s.`);
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 60000);
    }
  }
}

/** Sends a text (and optionally a voice note) and records it in the outbox. Telegram handles ("tg:...") go to Telegram. */
export async function send(to: string, body: string, opts: { userId?: string | null; audioFile?: string | null } = {}): Promise<boolean> {
  const row = db.prepare("INSERT INTO outbox (user_id, to_phone, body, media, status, created_at) VALUES (?, ?, ?, ?, 'logged', ?)")
    .run(opts.userId ?? null, to, body, opts.audioFile ?? null, now());
  const id = Number(row.lastInsertRowid);
  if (to.startsWith("demo:")) { db.prepare("UPDATE outbox SET status = 'demo' WHERE id = ?").run(id); return false; }
  if (isTelegramHandle(to)) {
    try {
      await sendTelegram(to, body, opts.audioFile);
      db.prepare("UPDATE outbox SET status = 'sent' WHERE id = ?").run(id);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      db.prepare("UPDATE outbox SET status = 'failed', error = ? WHERE id = ?").run(msg.slice(0, 300), id);
      console.error(`[telegram] Could not send: ${msg}`);
      return false;
    }
  }
  if (!im) return false;
  try {
    let space = spaces.get(to);
    if (!space) { space = await im.space.create(to); spaces.set(to, space); }
    await space.send(text(body));
    if (opts.audioFile) await space.send(voice(readFileSync(opts.audioFile), { mimeType: "audio/mpeg", name: "dennis.mp3" }));
    db.prepare("UPDATE outbox SET status = 'sent' WHERE id = ?").run(id);
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    db.prepare("UPDATE outbox SET status = 'failed', error = ? WHERE id = ?").run(msg.slice(0, 300), id);
    console.error(`[imessage] Could not send to ${to.slice(0, 4)}…: ${msg}`);
    return false;
  }
}

export interface OutboxRow { id: number; to_phone: string; body: string; media: string | null; status: string; error: string | null; created_at: string }
export function outboxFor(userId: string, limit = 12): OutboxRow[] {
  return db.prepare("SELECT * FROM outbox WHERE user_id = ? ORDER BY id DESC LIMIT ?").all(userId, limit) as unknown as OutboxRow[];
}
