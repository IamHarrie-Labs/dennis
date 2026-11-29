// Dennis on Telegram.
//
// Anyone can message a Telegram bot, with no guest list, so this is the easy way in for people who
// aren't on iMessage. A Telegram chat is a person's handle here, written "tg:<chat id>", and it goes
// through the same commands as iMessage: /start (or LOGIN), STATUS, DONE, EXCUSE, photos, and so on.
//
// The bot token comes from @BotFather and lives in the Sprite's private service settings, like the
// Photon secret. Telegram puts the token in the URL path, so it can't go through a Sprites connector.
// Dennis asks Telegram for new messages with long polling, so no webhook or open port is needed.

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { config } from "../config.js";
import type { Inbound } from "./imessage.js";

type Handler = (m: Inbound, reply: (body: string) => Promise<void>) => Promise<void>;

let username: string | null = null;
export const telegramEnabled = () => Boolean(config.telegram.token);
export const telegramLive = () => username !== null;
/** The bot's @name, once connected. */
export const telegramUsername = () => username ?? (config.telegram.username || null);
export const isTelegramHandle = (h: string) => h.startsWith("tg:");

const api = (method: string) => `https://api.telegram.org/bot${config.telegram.token}/${method}`;

async function call<T>(method: string, body?: unknown): Promise<T> {
  const res = await fetch(api(method), body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description ?? res.status}`);
  return j.result;
}

interface TgMessage {
  chat: { id: number; type: string };
  text?: string;
  caption?: string;
  photo?: Array<{ file_id: string; file_size?: number; width: number }>;
  document?: { file_id: string; mime_type?: string; file_name?: string };
}

/** "/start" and "/login" mean LOGIN; any other "/command" is read without its slash. */
function readText(t: string): string {
  const s = t.trim();
  if (/^\/(start|login)(@\w+)?(\s|$)/i.test(s)) return "LOGIN";
  return s.replace(/^\/(\w+)(@\w+)?/, "$1");
}

async function download(fileId: string): Promise<Buffer> {
  const f = await call<{ file_path: string }>("getFile", { file_id: fileId });
  const res = await fetch(`https://api.telegram.org/file/bot${config.telegram.token}/${f.file_path}`);
  if (!res.ok) throw new Error(`Telegram file ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function startTelegram(handle: Handler): Promise<void> {
  if (!telegramEnabled()) { console.log("[telegram] No bot token. Telegram is off."); return; }
  let offset = 0;
  let delay = 2000;
  for (;;) {
    try {
      if (!username) {
        username = (await call<{ username: string }>("getMe")).username;
        console.log(`[telegram] Connected as @${username}.`);
      }
      const updates = await call<Array<{ update_id: number; message?: TgMessage }>>("getUpdates", { offset, timeout: 50, allowed_updates: ["message"] });
      delay = 2000;
      for (const u of updates) {
        offset = u.update_id + 1;
        const m = u.message;
        if (!m || m.chat.type !== "private") continue;
        const from = `tg:${m.chat.id}`;
        const photo = m.photo?.length ? m.photo.reduce((a, b) => (b.width > a.width ? b : a)) : null;
        const image = !photo && m.document?.mime_type?.startsWith("image/") ? m.document : null;
        const fileId = photo?.file_id ?? image?.file_id;
        const inbound: Inbound = {
          from,
          text: fileId ? null : readText(m.text ?? ""),
          attachment: fileId
            ? { name: image?.file_name ?? "photo.jpg", mimeType: image?.mime_type ?? "image/jpeg", read: () => download(fileId) }
            : null,
        };
        if (!inbound.text && !inbound.attachment) continue;
        handle(inbound, async (body) => { await sendTelegram(from, body); }).catch((e) => console.error("[telegram] handler failed:", e));
      }
    } catch (e) {
      username = null;
      console.error(`[telegram] ${e instanceof Error ? e.message : e}. Retrying in ${delay / 1000}s.`);
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 60000);
    }
  }
}

/** Sends a message (and optionally Dennis's voice note) to a "tg:<chat id>" handle. Throws on failure. */
export async function sendTelegram(to: string, body: string, audioFile?: string | null): Promise<void> {
  const chatId = to.slice(3);
  await call("sendMessage", { chat_id: chatId, text: body, link_preview_options: { is_disabled: true } });
  if (audioFile) {
    // A voice note shows up like one a friend recorded (play button and waveform), in Dennis's own voice.
    // Some people block voice messages in their privacy settings, so fall back to a plain audio file.
    const voice = await upload("sendVoice", "voice", chatId, audioFile);
    if (!voice.ok) {
      const audio = await upload("sendAudio", "audio", chatId, audioFile);
      if (!audio.ok) throw new Error(`Telegram voice note: ${audio.description ?? voice.description}`);
    }
  }
}

async function upload(method: string, field: string, chatId: string, file: string): Promise<{ ok: boolean; description?: string }> {
  const form = new FormData();
  form.set("chat_id", chatId);
  if (method === "sendAudio") form.set("title", "Uncle Dennis");
  form.set(field, new Blob([readFileSync(file)], { type: "audio/mpeg" }), basename(file));
  const res = await fetch(api(method), { method: "POST", body: form });
  return (await res.json()) as { ok: boolean; description?: string };
}
