// People, sign-in links, sessions and friends.
// A phone number is verified by the fact that its owner texted Dennis from it.

import { randomBytes } from "node:crypto";
import { db, newId, now } from "../lib/db.js";

export interface User { id: string; phone: string; name: string | null; created_at: string }
export interface Friend { id: string; user_id: string; name: string; code: string; phone: string | null; status: string; created_at: string }

const LINK_MINUTES = 20;
const SESSION_DAYS = 30;

/** Accepts "+15551234567", "+44 7700 900123", or an iMessage email. Returns null if it isn't one. */
export function normalizeHandle(input: string): string | null {
  const s = input.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s.toLowerCase();
  const digits = s.replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** "+234 •••• 4821" so numbers never appear in full on shared pages. */
export function maskHandle(h: string): string {
  if (h.startsWith("tg:")) return "Telegram";
  if (h.includes("@")) return h.replace(/^(.).*(@.*)$/, "$1•••$2");
  return `${h.slice(0, 4)} •••• ${h.slice(-4)}`;
}

export function userByPhone(phone: string): User | undefined {
  return db.prepare("SELECT * FROM users WHERE phone = ?").get(phone) as User | undefined;
}
export function userById(id: string): User | undefined {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as User | undefined;
}
export function findOrCreateUser(phone: string): { user: User; created: boolean } {
  const existing = userByPhone(phone);
  if (existing) return { user: existing, created: false };
  const id = newId();
  db.prepare("INSERT INTO users (id, phone, created_at) VALUES (?, ?, ?)").run(id, phone, now());
  return { user: userById(id)!, created: true };
}
export function setName(userId: string, name: string): void {
  db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name.trim().slice(0, 40), userId);
}
export const displayName = (u: User) => u.name || "The debtor";

/** Demo towns let anyone try Dennis without iMessage. Their handle is "demo:<random>", so nothing is ever texted. */
export const isDemoHandle = (handle: string) => handle.startsWith("demo:");
export const isDemo = (u: User) => isDemoHandle(u.phone);
export function createDemoUser(): User {
  const { user } = findOrCreateUser(`demo:${randomBytes(9).toString("base64url")}`);
  setName(user.id, "Visitor");
  return userById(user.id)!;
}

export function createLoginLink(userId: string): string {
  const token = randomBytes(24).toString("base64url");
  db.prepare("INSERT INTO login_links (token, user_id, expires_at) VALUES (?, ?, ?)")
    .run(token, userId, new Date(Date.now() + LINK_MINUTES * 60000).toISOString());
  return token;
}

/** Trades a one-time link for a session. Returns the session token, or null if the link is used or expired. */
export function redeemLoginLink(token: string): string | null {
  const row = db.prepare("SELECT * FROM login_links WHERE token = ?").get(token) as { user_id: string; expires_at: string; used: number } | undefined;
  if (!row || row.used || Date.parse(row.expires_at) < Date.now()) return null;
  db.prepare("UPDATE login_links SET used = 1 WHERE token = ?").run(token);
  return startSession(row.user_id);
}

export function startSession(userId: string): string {
  const session = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .run(session, userId, new Date(Date.now() + SESSION_DAYS * 86400000).toISOString());
  return session;
}

export function sessionUser(token: string | undefined): User | undefined {
  if (!token) return undefined;
  const row = db.prepare("SELECT user_id, expires_at FROM sessions WHERE token = ?").get(token) as { user_id: string; expires_at: string } | undefined;
  if (!row || Date.parse(row.expires_at) < Date.now()) return undefined;
  return userById(row.user_id);
}
export function endSession(token: string | undefined): void {
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

// ---------------------------------------------------------------- friends (opt-in by text)

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function joinCode(): string {
  const b = randomBytes(5);
  return Array.from(b, (x) => CODE_ALPHABET[x % CODE_ALPHABET.length]).join("");
}

export function inviteFriend(userId: string, name: string): Friend {
  const id = newId();
  db.prepare("INSERT INTO friends (id, user_id, name, code, status, created_at) VALUES (?, ?, ?, ?, 'invited', ?)")
    .run(id, userId, name.trim().slice(0, 40), joinCode(), now());
  return db.prepare("SELECT * FROM friends WHERE id = ?").get(id) as unknown as Friend;
}
export function friendsOf(userId: string): Friend[] {
  return db.prepare("SELECT * FROM friends WHERE user_id = ? AND status != 'removed' ORDER BY created_at").all(userId) as unknown as Friend[];
}
export function activeFriendsOf(userId: string): Friend[] {
  return db.prepare("SELECT * FROM friends WHERE user_id = ? AND status = 'active' AND phone IS NOT NULL").all(userId) as unknown as Friend[];
}
export function removeFriend(userId: string, friendId: string): void {
  db.prepare("UPDATE friends SET status = 'removed' WHERE id = ? AND user_id = ?").run(friendId, userId);
}
/** A friend texted "JOIN <code>". */
export function acceptInvite(code: string, phone: string): Friend | undefined {
  const f = db.prepare("SELECT * FROM friends WHERE code = ? AND status IN ('invited', 'stopped')").get(code.toUpperCase()) as Friend | undefined;
  if (!f) return undefined;
  db.prepare("UPDATE friends SET status = 'active', phone = ? WHERE id = ?").run(phone, f.id);
  return { ...f, status: "active", phone };
}
/** Someone texted STOP. Returns how many towns they left. */
export function stopAll(phone: string): number {
  return Number(db.prepare("UPDATE friends SET status = 'stopped' WHERE phone = ? AND status = 'active'").run(phone).changes);
}
