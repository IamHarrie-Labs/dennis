import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { request } from "node:http";
import { serve } from "@hono/node-server";
import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { streamSSE } from "hono/streaming";
import { config, IN_SPRITE } from "./config.js";
import {
  createDemoUser, createLoginLink, endSession, findOrCreateUser, startSession, friendsOf, inviteFriend, normalizeHandle, redeemLoginLink,
  removeFriend, sessionUser, setName, userByPhone, type User,
} from "./accounts/accounts.js";
import { holdHearing, pleadableDay } from "./court/hearing.js";
import { openCourt, parseDefendant } from "./court/session.js";
import type { CourtEvent } from "./court/types.js";
import { connectorJson } from "./lib/connectors.js";
import { caseEvents, db, getCase, newId, subscribe, userCases, type CaseRow } from "./lib/db.js";
import { isValidTz } from "./lib/time.js";
import { addProof, createPromise, getPromise, holdCourt, promisesOf, startClock } from "./loans/promises.js";
import { storeProof } from "./loans/vault.js";
import { handleInbound } from "./messaging/commands.js";
import { messagingEnabled, messagingLive, outboxFor, send, startMessaging } from "./messaging/imessage.js";
import { joinGuestList } from "./messaging/guestlist.js";
import { startTelegram, telegramLive } from "./messaging/telegram.js";
import { describePhoto } from "./services/extras.js";
import { casePage } from "./web/casePage.js";
import { promisePage, signinPage, townPage } from "./web/town.js";
import { landing } from "./web/landing.js";

const app = new Hono();
const COOKIE = "dennis_session";
const DATA = join(config.dbPath, "..");

const FLASH: Record<string, string> = {
  signed: "Deal. Dennis checks tonight.",
  proof: "Got it. Dennis has your proof.",
  invited: "Done. Send your friend the code.",
  removed: "Removed.",
  saved: "Saved.",
  demo: "You're in. This page is private to this browser, and Dennis's texts show up under \"What Dennis sent\" instead of on a phone.",
};
const ERRORS: Record<string, string> = {
  title: "Give your promise a short name.",
  repo: "Dennis couldn't find that repo on GitHub. Use username/repo for a public one.",
  amount: "Choose a daily amount between 1 and 5000 lines, or 1 and 10 proofs.",
  nothing: "Nothing for Dennis to check yet.",
  busy: "Dennis is already checking this one.",
  empty: "Add a note or a photo.",
  photo: "Photos must be images under 10 MB.",
  plea: "You haven't missed a day lately. Save the excuse.",
  name: "Enter a name.",
};

function currentUser(c: Context): User | undefined {
  return sessionUser(getCookie(c, COOKIE));
}
const userView = (u: User | undefined) => (u ? { name: u.name ?? "you" } : null);

// ---------------------------------------------------------------- public

app.get("/", (c) => c.html(landing(undefined, userView(currentUser(c)))));

app.post("/trial", async (c) => {
  const form = await c.req.parseBody();
  const who = parseDefendant(String(form.who ?? ""));
  if (!who) return c.html(landing("That doesn't look like a GitHub username or username/repo.", userView(currentUser(c))), 400);
  return c.redirect(`/case/${openCourt(who.login, who.repo)}`, 303);
});

// ---------------------------------------------------------------- sign in by iMessage

app.get("/signin", (c) => (currentUser(c) ? c.redirect("/town") : c.html(signinPage())));

app.post("/signin", async (c) => {
  const form = await c.req.parseBody();
  const phone = normalizeHandle(String(form.phone ?? ""));
  if (!phone) return c.html(signinPage({ error: "Enter your number with its country code, like +2348012345678." }), 400);
  // Locally, without iMessage, show the link instead of texting it, so the app can be tried end to end.
  if (!messagingEnabled() && !IN_SPRITE) {
    const { user } = findOrCreateUser(phone);
    return c.html(signinPage({ devLink: `${config.publicUrl}/auth/${createLoginLink(user.id)}` }));
  }
  const user = userByPhone(phone);
  if (user) await send(user.phone, `Tap this to open your page. It only works once, so use it in the next 20 minutes:\n${config.publicUrl}/auth/${createLoginLink(user.id)}`, { userId: user.id });
  return c.html(signinPage({ sent: true }));
});

// Puts a number on Dennis's iMessage guest list (Photon's shared line only answers listed numbers).
app.post("/imessage/join", async (c) => {
  const form = await c.req.parseBody();
  const phone = normalizeHandle(String(form.phone ?? ""));
  if (!phone || phone.includes("@")) return c.html(signinPage({ joinError: "Enter your iPhone number with its country code, like +14155550123." }), 400);
  const who = c.req.header("fly-client-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const r = await joinGuestList(phone, who);
  if (r.ok) return c.html(signinPage({ joined: r.line }));
  const why = {
    off: "iMessage isn't connected on this copy of Dennis.",
    full: `Dennis's iMessage guest list is full. Photon's free plan only lets his line talk to ${config.photon.userLimit} numbers. Message him on Telegram instead, or try it in this browser.`,
    busy: "That's a few tries already. Give it an hour, or use Telegram or the browser.",
    error: "Photon didn't take that number. Check it and try again, or use Telegram or the browser.",
  }[r.reason];
  return c.html(signinPage({ joinError: why }), r.reason === "full" ? 200 : 400);
});

// Anyone can try a private demo town without iMessage.
app.post("/demo", (c) => {
  if (!config.demoControls) return c.notFound();
  const user = createDemoUser();
  setCookie(c, COOKIE, startSession(user.id), {
    httpOnly: true, sameSite: "Lax", path: "/", maxAge: 7 * 86400, secure: config.publicUrl.startsWith("https"),
  });
  return c.redirect("/town?ok=demo", 303);
});

app.get("/auth/:token", (c) => {
  const session = redeemLoginLink(c.req.param("token"));
  if (!session) return c.html(signinPage({ error: "That link has expired or was already used. Text LOGIN to Dennis for a new one." }), 400);
  setCookie(c, COOKIE, session, {
    httpOnly: true, sameSite: "Lax", path: "/", maxAge: 30 * 86400, secure: config.publicUrl.startsWith("https"),
  });
  return c.redirect("/town", 303);
});

app.post("/signout", (c) => {
  endSession(getCookie(c, COOKIE));
  deleteCookie(c, COOKIE, { path: "/" });
  return c.redirect("/", 303);
});

// ---------------------------------------------------------------- your town

function requireUser(c: Context): User | Response {
  return currentUser(c) ?? c.redirect("/signin", 303);
}
const flashOf = (c: Context) => ({ flash: FLASH[c.req.query("ok") ?? ""], error: ERRORS[c.req.query("err") ?? ""] });

app.get("/town", (c) => {
  const u = requireUser(c);
  if (u instanceof Response) return u;
  return c.html(townPage({ user: u, promises: promisesOf(u.id), friends: friendsOf(u.id), outbox: outboxFor(u.id), cases: userCases(u.id, 12), ...flashOf(c) }));
});

app.post("/me", async (c) => {
  const u = requireUser(c);
  if (u instanceof Response) return u;
  const name = String((await c.req.parseBody()).name ?? "").trim();
  if (!name) return c.redirect("/town?err=name", 303);
  setName(u.id, name);
  return c.redirect("/town?ok=saved", 303);
});

app.post("/friends", async (c) => {
  const u = requireUser(c);
  if (u instanceof Response) return u;
  const name = String((await c.req.parseBody()).name ?? "").trim();
  if (!name) return c.redirect("/town?err=name", 303);
  inviteFriend(u.id, name);
  return c.redirect("/town?ok=invited", 303);
});

app.post("/friends/:id/remove", (c) => {
  const u = requireUser(c);
  if (u instanceof Response) return u;
  removeFriend(u.id, c.req.param("id"));
  return c.redirect("/town?ok=removed", 303);
});

const REPO = /^([a-z\d](?:[a-z\d-]{0,38}))\/([\w.-]{1,100})$/i;

app.post("/promises", async (c) => {
  const u = requireUser(c);
  if (u instanceof Response) return u;
  const f = await c.req.parseBody();
  const title = String(f.title ?? "").trim().slice(0, 80);
  const kind = f.kind === "proof" ? "proof" : "github";
  const amount = Math.floor(Number(f.amount));
  const days = [3, 5, 7, 14, 30].includes(Number(f.days)) ? Number(f.days) : 7;
  const hour = Math.min(23, Math.max(18, Math.floor(Number(f.hour)) || 22));
  const tz = isValidTz(String(f.tz ?? "")) ? String(f.tz) : "UTC";
  if (!title) return c.redirect("/town?err=title", 303);
  if (!Number.isFinite(amount) || amount < 1 || amount > (kind === "github" ? 5000 : 10)) return c.redirect("/town?err=amount", 303);
  let repo: string | undefined, githubLogin: string | undefined;
  if (kind === "github") {
    const m = String(f.repo ?? "").trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, "").match(REPO);
    if (!m) return c.redirect("/town?err=repo", 303);
    try {
      const r = await connectorJson<{ full_name: string; owner: { login: string } }>("github", `/repos/${m[1]}/${m[2]}`);
      repo = r.full_name; githubLogin = r.owner.login;
    } catch { return c.redirect("/town?err=repo", 303); }
  }
  const p = await createPromise(u, { title, kind, repo, githubLogin, amount, days, tz, deadlineHour: hour, hiredPen: f.pen === "1" });
  return c.redirect(`/promise/${p.id}?ok=signed`, 303);
});

type Owned = { res: Response } | { res?: undefined; u: User; p: NonNullable<ReturnType<typeof getPromise>> };
function ownPromise(c: Context): Owned {
  const u = requireUser(c);
  if (u instanceof Response) return { res: u };
  const p = getPromise(c.req.param("id") ?? "");
  if (!p || p.user_id !== u.id) return { res: c.html(townPage({ user: u, promises: promisesOf(u.id), friends: friendsOf(u.id), outbox: outboxFor(u.id), cases: userCases(u.id, 12), error: "No such promise." }), 404) };
  return { u, p };
}

app.get("/promise/:id", (c) => {
  const r = ownPromise(c);
  if (r.res) return r.res;
  const excuses = db.prepare("SELECT day, text, ruling, reason, case_id FROM excuses WHERE promise_id = ? ORDER BY created_at DESC").all(r.p.id) as Array<{ day: string; text: string; ruling: string | null; reason: string | null; case_id: string | null }>;
  return c.html(promisePage(r.u, r.p, { ...flashOf(c), pleadable: pleadableDay(r.p), excuses }));
});

app.post("/promise/:id/court", (c) => {
  const r = ownPromise(c);
  if (r.res) return r.res;
  if (!config.demoControls) return c.redirect(`/promise/${r.p.id}`, 303);
  const caseId = holdCourt(r.p.id, { early: true });
  return c.redirect(caseId ? `/case/${caseId}` : `/promise/${r.p.id}?err=busy`, 303);
});

app.post("/promise/:id/proof", async (c) => {
  const r = ownPromise(c);
  if (r.res) return r.res;
  if (r.p.kind !== "proof") return c.redirect(`/promise/${r.p.id}`, 303);
  const f = await c.req.parseBody();
  const note = String(f.note ?? "").trim();
  const photo = f.photo instanceof File && f.photo.size > 0 ? f.photo : null;
  if (!note && !photo) return c.redirect(`/promise/${r.p.id}?err=empty`, 303);
  if (photo) {
    if (!photo.type.startsWith("image/") || photo.size > 10 * 1024 * 1024) return c.redirect(`/promise/${r.p.id}?err=photo`, 303);
    const bytes = Buffer.from(await photo.arrayBuffer());
    const name = `${newId()}.${(photo.type.split("/")[1] ?? "img").replace(/[^a-z0-9]/g, "").slice(0, 5)}`;
    mkdirSync(join(DATA, "proofs"), { recursive: true });
    writeFileSync(join(DATA, "proofs", name), bytes);
    const description = await describePhoto(bytes, photo.type, r.p.title).catch(() => "A photo was submitted. The clerk could not examine it.");
    addProof(r.p, "photo", note ? `${description} The debtor adds: "${note}"` : description, { path: join(DATA, "proofs", name), mime: photo.type });
    await storeProof(r.p.id, name, bytes).catch((e) => console.error("[vault] proof", e));
  } else {
    addProof(r.p, "note", note);
  }
  return c.redirect(`/promise/${r.p.id}?ok=proof`, 303);
});

app.post("/promise/:id/excuse", async (c) => {
  const r = ownPromise(c);
  if (r.res) return r.res;
  const text = String((await c.req.parseBody()).excuse ?? "").trim();
  const day = pleadableDay(r.p);
  if (!text || !day) return c.redirect(`/promise/${r.p.id}?err=plea`, 303);
  return c.redirect(`/case/${holdHearing(r.p, r.u, day, text)}`, 303);
});

// ---------------------------------------------------------------- trials

/** Open-court trials are unlisted but public. Private trials need the owner's session or the share link. */
function access(c: Context, row: CaseRow): { ok: boolean; owner: boolean; share: string | null } {
  const u = currentUser(c);
  const owner = Boolean(u && row.user_id === u.id);
  if (row.kind === "open") return { ok: true, owner, share: null };
  const s = c.req.query("s");
  const viaLink = Boolean(s && row.share_token && s === row.share_token);
  return { ok: owner || viaLink, owner, share: owner || viaLink ? row.share_token : null };
}

app.get("/case/:id", (c) => {
  const row = getCase(c.req.param("id"));
  const a = row ? access(c, row) : null;
  if (!row || !a?.ok) return c.html(landing("That trial doesn't exist, or it's private.", userView(currentUser(c))), 404);
  return c.html(casePage(row, { user: userView(currentUser(c)), owner: a.owner, shareToken: a.share }));
});

// Replays every stored event, then streams new ones live until the night is over.
app.get("/case/:id/events", (c) => {
  const id = c.req.param("id");
  const row = getCase(id);
  if (!row || !access(c, row).ok) return c.notFound();
  return streamSSE(c, async (stream) => {
    const queue: Array<{ seq: number; event: CourtEvent }> = [];
    let wake: (() => void) | null = null;
    const unsubscribe = subscribe(id, (seq, event) => { queue.push({ seq, event }); wake?.(); });
    stream.onAbort(unsubscribe);
    try {
      let last = 0;
      for (const item of caseEvents(id)) {
        await stream.writeSSE({ data: JSON.stringify(item) });
        last = item.seq;
        if (item.event.type === "adjourned") return;
      }
      while (!stream.aborted) {
        if (!queue.length) {
          await new Promise<void>((r) => { wake = r; setTimeout(r, 15000); });
          wake = null;
          if (!queue.length) { await stream.writeSSE({ event: "ping", data: "" }); continue; }
        }
        const item = queue.shift()!;
        if (item.seq <= last) continue;
        last = item.seq;
        await stream.writeSSE({ data: JSON.stringify(item) });
        if (item.event.type === "adjourned") return;
      }
    } finally {
      unsubscribe();
    }
  });
});

app.get("/audio/:id", (c) => {
  const row = getCase(c.req.param("id"));
  if (!row || !row.audio || !access(c, row).ok || !existsSync(row.audio)) return c.notFound();
  return c.body(readFileSync(row.audio), 200, { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" });
});

app.get("/healthz", (c) => c.json({ ok: true, mode: config.mode, imessage: messagingLive(), telegram: telegramLive() }));

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Dennis is listening on http://localhost:${info.port} (mode: ${config.mode})`);
});
startMessaging(handleInbound);
startTelegram(handleInbound);
startClock();
stayAwake();

/** Sprites pause after about 30 idle seconds, which freezes the nightly clock and makes the first
 *  visitor after a nap wait (or see a 502). A Sprites "task" holds the Sprite awake while it lives,
 *  so Dennis keeps a 5-minute task and renews it every minute. If Dennis stops, the task runs out on
 *  its own and the Sprite is free to pause again. Docs: docs.fly.io/sprites/keeping-sprites-running */
function stayAwake(): void {
  if (!IN_SPRITE || !existsSync("/.sprite/api.sock")) return;
  const renew = () => {
    const body = JSON.stringify({ expire: "5m" });
    const req = request({ socketPath: "/.sprite/api.sock", host: "sprite", method: "PUT", path: "/v1/tasks/dennis-awake",
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, (res) => {
      res.resume();
      if (res.statusCode !== 200 && res.statusCode !== 201) console.warn(`[awake] task renew returned ${res.statusCode}`);
    });
    req.on("error", (e) => console.warn(`[awake] task renew failed: ${e.message}`));
    req.end(body);
  };
  renew();
  setInterval(renew, 60_000);
}
