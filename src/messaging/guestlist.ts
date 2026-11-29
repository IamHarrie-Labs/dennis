// Dennis's iMessage guest list.
//
// Photon's shared iMessage line (Free and Pro plans) only delivers to numbers registered as users of
// the project. Anyone else gets "Target not allowed for this project". This lets people add their own
// number from the sign-in page, so they don't have to wait for someone to add them in Photon's dashboard.
//
// The shared plans use a pool of iMessage numbers, and Photon assigns each person to one line in the
// pool. A person has to text the line they were assigned, or Photon replies that it doesn't know them.
// So after joining, the page shows each person their own line.
//
// Photon's free plan allows 10 numbers and Pro allows 100. Once the list is full, people are pointed to
// Telegram or the browser instead. A dedicated line (Photon's Business plan) has no list at all.

import { config } from "../config.js";

const API = "https://spectrum.photon.codes";

export type JoinResult =
  | { ok: true; already: boolean; line: string }
  | { ok: false; reason: "off" | "full" | "busy" | "error" };

const auth = () => "Basic " + Buffer.from(`${config.photon.projectId}:${config.photon.projectSecret}`).toString("base64");
const usersPath = () => `/projects/${encodeURIComponent(config.photon.projectId)}/users/`;

interface PhotonUser { phoneNumber: string; assignedPhoneNumber?: string | null }
interface UsersPage { succeed: boolean; data: { users: PhotonUser[]; total: number } }

async function listUsers(): Promise<UsersPage["data"]> {
  const res = await fetch(`${API}${usersPath()}?limit=200`, { headers: { Authorization: auth() } });
  if (!res.ok) throw new Error(`Photon users ${res.status}`);
  return ((await res.json()) as UsersPage).data;
}

// A few tries per visitor per hour, so nobody can fill the list with junk numbers.
const tries = new Map<string, number[]>();
function allowed(who: string): boolean {
  const hourAgo = Date.now() - 3600_000;
  const recent = (tries.get(who) ?? []).filter((t) => t > hourAgo);
  if (recent.length >= 3) return false;
  recent.push(Date.now());
  tries.set(who, recent);
  return true;
}

/** How many places are left on the list, or null if Photon isn't set up or can't be reached. */
export async function placesLeft(): Promise<number | null> {
  if (!config.photon.projectId || !config.photon.projectSecret) return null;
  try { return Math.max(0, config.photon.userLimit - (await listUsers()).total); } catch { return null; }
}

/** Adds an E.164 phone number to the guest list. `who` identifies the visitor for the rate limit. */
export async function joinGuestList(phone: string, who: string): Promise<JoinResult> {
  if (!config.photon.projectId || !config.photon.projectSecret) return { ok: false, reason: "off" };
  if (!allowed(who)) return { ok: false, reason: "busy" };
  try {
    const list = await listUsers();
    const found = list.users.find((u) => u.phoneNumber === phone);
    if (found) return { ok: true, already: true, line: found.assignedPhoneNumber || config.dennisLine };
    if (list.total >= config.photon.userLimit) return { ok: false, reason: "full" };
    const res = await fetch(`${API}${usersPath()}`, {
      method: "POST",
      headers: { Authorization: auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ type: "shared", phoneNumber: phone }),
    });
    if (res.ok) {
      const made = ((await res.json()) as { data?: PhotonUser }).data;
      return { ok: true, already: false, line: made?.assignedPhoneNumber || config.dennisLine };
    }
    const text = (await res.text()).slice(0, 300);
    if (/limit|maximum|quota|exceed/i.test(text)) return { ok: false, reason: "full" };
    if (/exist|duplicate|already/i.test(text)) {
      const again = (await listUsers()).users.find((u) => u.phoneNumber === phone);
      return { ok: true, already: true, line: again?.assignedPhoneNumber || config.dennisLine };
    }
    console.error(`[guestlist] Photon said ${res.status}: ${text.replace(/\+?\d{7,}/g, "<number>")}`);
    return { ok: false, reason: "error" };
  } catch (e) {
    console.error(`[guestlist] ${e instanceof Error ? e.message : e}`);
    return { ok: false, reason: "error" };
  }
}
