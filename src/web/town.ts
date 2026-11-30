// The private pages: sign in, your town, and a promise's ledger.

import { config } from "../config.js";
import { displayName, isDemo, type Friend, type User } from "../accounts/accounts.js";
import type { CaseRow } from "../lib/db.js";
import { prettyDay } from "../lib/time.js";
import { currentDay, deadlineOf, ledgerOf, proofsFor, unitWord, type LedgerRow, type ProofRow, type Promise_ } from "../loans/promises.js";
import type { OutboxRow } from "../messaging/imessage.js";
import { telegramUsername } from "../messaging/telegram.js";
import { ICON_ARROW, VERDICT_LABEL, VERDICT_TINT, ago, esc, layout, ring, COPY_JS } from "./views.js";

const LABEL: Record<string, string> = { ...VERDICT_LABEL, excused: "Let it slide" };
const TINT: Record<string, string> = { ...VERDICT_TINT, excused: "lav" };

function lineBlock(): string {
  return config.dennisLine
    ? `<div class="line"><span>${esc(config.dennisLine)}</span><button class="mini" type="button" data-copy="${esc(config.dennisLine)}">Copy</button></div>`
    : `<p class="muted">Dennis's iMessage number appears here once the line is connected.</p>`;
}

// ---------------------------------------------------------------- sign in

export function signinPage(opts: { sent?: boolean; error?: string; devLink?: string; joined?: string; joinError?: string } = {}): string {
  const notch = `<a class="seg" href="/">Make a promise</a><span class="seg on">Your page</span>`;
  const tg = telegramUsername();
  return layout("Sign in · Dennis", notch, `
  <section class="narrow">
    <h1 class="h-xl">Sign in by text</h1>
    <p class="lede">No passwords. Message Uncle Dennis and he sends you a link that signs you in.</p>
    ${tg ? `<div class="tcard lav">
      <div class="tcard-body stack">
        <div class="eyebrow">Anyone, any phone</div>
        <div class="big-line">Message Dennis on <b>Telegram</b></div>
        <div class="line"><span>@${esc(tg)}</span><a class="mini" href="https://t.me/${esc(tg)}" target="_blank" rel="noopener">Open</a></div>
        <p class="muted">Press Start and he'll set you up. Send proof, check what you owe and argue your excuses right there.</p>
      </div>
      <span class="corner dark" aria-hidden="true">${ICON_ARROW}</span>
    </div>` : ""}
    <div class="tcard sand">
      <div class="tcard-body stack">
        <div class="eyebrow">On an iPhone</div>
        <div class="big-line">Text <b>LOGIN</b> to Dennis</div>
        ${lineBlock()}
        <p class="muted">Dennis's iMessage line only answers numbers on his guest list. Add yours below first, then tap Text Dennis. Your number is only used to talk to you.</p>
      </div>
      <span class="corner dark" aria-hidden="true">${ICON_ARROW}</span>
    </div>
    ${config.dennisLine ? `<form class="panel stack" method="post" action="/imessage/join">
      <div class="eyebrow on-dark">First time on iMessage?</div>
      <label class="field"><span>Your iPhone number, with country code</span>
        <input name="phone" inputmode="tel" autocomplete="tel" placeholder="+1 415 555 0123" required maxlength="24"></label>
      <button class="btn" type="submit">Put me on the guest list</button>
      <p class="muted on-dark" style="margin:0;font-size:13px">The list holds ${config.photon.userLimit} numbers on Photon's free plan. If it's full, use Telegram or try it in the browser.</p>
      ${opts.joined ? `<div class="ok stack" role="status">
        <p style="margin:0">You're on the list. Tap the button on your iPhone and Messages opens with <b>LOGIN</b> ready to send.</p>
        <a class="btn" href="sms:${esc(opts.joined)}&amp;body=LOGIN">Text Dennis</a>
        <p style="margin:0;font-size:13px">Not on your phone? Text LOGIN to this number. It's the one Dennis's line set aside for you, so use it even if it's different from the number above.</p>
        <div class="line"><span>${esc(opts.joined)}</span><button class="mini" type="button" data-copy="${esc(opts.joined)}">Copy</button></div>
      </div>` : ""}
      ${opts.joinError ? `<p class="flash" role="alert">${esc(opts.joinError)}</p>` : ""}
    </form>` : ""}
    <form class="panel stack" method="post" action="/signin">
      <div class="eyebrow on-dark">Already texted Dennis before?</div>
      <label class="field"><span>Your number, with country code</span>
        <input id="phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="+234 801 234 5678" required maxlength="24"></label>
      <button class="btn" type="submit">Text me a link</button>
      ${opts.sent ? `<p class="ok" role="status">If that number has texted Dennis before, a sign-in link is on its way.</p>` : ""}
      ${opts.error ? `<p class="flash" role="alert">${esc(opts.error)}</p>` : ""}
      ${opts.devLink ? `<p class="devnote">Local only: iMessage isn't connected here, so this is the link Dennis would have texted: <a href="${esc(opts.devLink)}">${esc(opts.devLink)}</a></p>` : ""}
    </form>
    ${config.demoControls ? `<form class="panel stack" method="post" action="/demo">
      <div class="eyebrow on-dark">No iPhone handy?</div>
      <p class="muted on-dark">Try it in this browser. It works the same, and Dennis's texts land on this page.</p>
      <button class="btn" type="submit">Try it without a phone</button>
    </form>` : ""}
  </section>
  <script>${COPY_JS}</script>`);
}

// ---------------------------------------------------------------- your town

export interface TownData {
  user: User; promises: Promise_[]; friends: Friend[]; outbox: OutboxRow[]; cases: CaseRow[];
  flash?: string; error?: string;
}

function promiseStats(p: Promise_) {
  const rows = ledgerOf(p.id);
  const judged = rows.filter((r) => r.verdict);
  const kept = judged.filter((r) => r.verdict === "paid" || r.verdict === "excused").length;
  const today = currentDay(p.id);
  const last = judged.at(-1);
  return { rows, judged, kept, today, last };
}

function promiseCard(p: Promise_): string {
  const s = promiseStats(p);
  const tint = s.last?.verdict ? TINT[s.last.verdict] : "lav";
  const due = s.today ? deadlineOf(p, s.today.day) : null;
  const status = p.status === "active"
    ? (s.today ? `${prettyDay(s.today.day)} · Dennis checks at ${due!.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: p.tz })}` : "Waiting on Dennis")
    : p.status === "paid_off" ? "All square" : "Done";
  return `<article class="tcard ${tint}">
    <div class="tcard-body">
      <div class="who"><span class="mono" aria-hidden="true">${p.kind === "github" ? "G" : "P"}</span>
        <div><b>${esc(p.title)}</b><span>${p.kind === "github" ? esc(p.repo) : "Photo or note proof"}</span></div></div>
      <div class="inset"><div class="rings">
        ${ring(s.kept, p.days, "kept")}
        ${ring(s.today?.owed ?? 0, p.base_amount, p.unit === "lines" ? "owed" : "owed")}
        ${ring(s.judged.length, p.days, "days")}
      </div></div>
      <div class="foot">
        ${s.last?.verdict ? `<span class="pill ${esc(s.last.verdict === "excused" ? "soft" : s.last.verdict)}"><i></i>${esc(LABEL[s.last.verdict])}</span>` : `<span class="pill soft"><i></i>New</span>`}
        <span class="when">${esc(status)}</span>
      </div>
      <div class="actions">
        <a class="btn small dark" href="/promise/${esc(p.id)}">Open</a>
        ${config.demoControls && p.status === "active" && s.today ? `<form method="post" action="/promise/${esc(p.id)}/court" class="inline"><button class="btn small ghost" type="submit">Check now</button></form>` : ""}
      </div>
    </div>
    <a class="corner" href="/promise/${esc(p.id)}" aria-label="Open the ledger for ${esc(p.title)}">${ICON_ARROW}</a>
  </article>`;
}

export function townPage(d: TownData): string {
  const notch = `<a class="seg" href="/">Make a promise</a><span class="seg on">Your page</span>`;
  const name = displayName(d.user);
  const active = d.promises.filter((p) => p.status === "active");
  const friendsActive = d.friends.filter((f) => f.status === "active").length;
  return layout("Your page · Dennis", notch, `
  <section class="town-head">
    <div>
      <div class="kicker">Your page</div>
      <h1 class="h-xl">Hey ${esc(d.user.name ?? "kid")}.</h1>
      <p class="lede">${active.length ? `You owe Uncle Dennis on ${active.length} promise${active.length === 1 ? "" : "s"}. He checks every night.` : "You don't owe Dennis anything. He finds that suspicious."}</p>
    </div>
    <div class="stats">
      <div><b>${active.length}</b><span>promises</span></div>
      <div><b>${friendsActive}</b><span>friends listening</span></div>
      <div><b>${d.cases.length}</b><span>nights checked</span></div>
    </div>
  </section>
  ${d.flash ? `<p class="ok" role="status">${esc(d.flash)}</p>` : ""}
  ${d.error ? `<p class="flash" role="alert">${esc(d.error)}</p>` : ""}

  <section class="sec">
    <div class="sec-head"><h2>Your promises</h2><span class="sub">Your work is the collateral</span></div>
    <div class="promises">
      <div class="promise-grid">${d.promises.length ? d.promises.map(promiseCard).join("") : `<div class="empty">No promises yet. Make one on the right and Dennis checks tonight.</div>`}</div>
      <article class="tcard lav new-promise">
        <form class="tcard-body stack" method="post" action="/promises">
          <div class="eyebrow">New promise</div>
          <label class="field light"><span>What are you promising?</span>
            <input id="title" name="title" required maxlength="80" placeholder="Read 20 pages a night"></label>
          <fieldset class="seg-input">
            <legend class="sr">How Dennis checks it</legend>
            <label><input type="radio" name="kind" value="proof" checked><span>Photo or note</span></label>
            <label><input type="radio" name="kind" value="github"><span>GitHub commits</span></label>
          </fieldset>
          <label class="field light" data-for="github"><span>Repository</span>
            <input id="repo" name="repo" maxlength="140" placeholder="username/repo" autocapitalize="off" spellcheck="false"></label>
          <div class="row2">
            <label class="field light"><span data-unit>Proofs a day</span>
              <input id="amount" name="amount" type="number" min="1" max="5000" value="1" required></label>
            <label class="field light"><span>For how many days</span>
              <select id="days" name="days"><option>3</option><option>5</option><option selected>7</option><option>14</option><option>30</option></select></label>
          </div>
          <label class="field light"><span>Dennis checks at</span>
            <select id="hour" name="hour">${[18, 19, 20, 21, 22, 23].map((h) => `<option value="${h}"${h === 22 ? " selected" : ""}>${h - 12}pm</option>`).join("")}</select></label>
          <label class="check" data-for="github"><input type="checkbox" name="pen" value="1"><span>If I miss a day, let Dennis open a draft pull request with the work done for me</span></label>
          <input type="hidden" name="tz" id="tz" value="UTC">
          <button class="btn dark" type="submit">Make the promise</button>
          <p class="muted small">Miss a day and you owe him 20% extra. Your work goes into a vault on its own Sprite.</p>
        </form>
      </article>
    </div>
  </section>

  <section class="sec two-col">
    <div class="panel">
      <div class="sec-head tight"><h2>Who hears about it</h2></div>
      <p class="muted on-dark">Only people you invite hear how you're doing. Each one joins by texting Dennis their code, and can text STOP any time.</p>
      <ul class="list">
        ${d.friends.length ? d.friends.map((f) => `<li>
          <span class="mono sm" aria-hidden="true">${esc(f.name[0]?.toUpperCase() ?? "?")}</span>
          <div class="grow"><b>${esc(f.name)}</b><span>${f.status === "active" ? "Listening" : f.status === "stopped" ? "Stopped getting updates" : `Waiting: ask them to text <b>JOIN ${esc(f.code)}</b> to Dennis`}</span></div>
          ${f.status === "invited" ? `<button class="mini" type="button" data-copy="JOIN ${esc(f.code)}">Copy</button>` : `<span class="pill ${f.status === "active" ? "paid" : "soft"} small"><i></i>${f.status === "active" ? "Active" : "Stopped"}</span>`}
          <form method="post" action="/friends/${esc(f.id)}/remove" class="inline"><button class="iconbtn" type="submit" aria-label="Remove ${esc(f.name)}">×</button></form>
        </li>`).join("") : `<li class="empty-row">No one yet. Skipping a day is easier when nobody's watching.</li>`}
      </ul>
      <form class="inline-form" method="post" action="/friends">
        <label class="sr" for="fname">Friend's name</label>
        <input id="fname" name="name" required maxlength="40" placeholder="Friend's name">
        <button class="btn small" type="submit">Invite</button>
      </form>
      <div class="line-hint"><span class="muted on-dark">Dennis's number</span>${lineBlock()}</div>
    </div>

    <div class="panel">
      <div class="sec-head tight"><h2>What Dennis sent</h2></div>
      <ul class="list msgs">
        ${d.outbox.length ? d.outbox.map((m) => `<li>
          <div class="grow"><span class="msg">${esc(m.body)}</span>
          <span class="meta-line">${ago(m.created_at)} · ${m.status === "sent" ? "Delivered by iMessage" : m.status === "demo" ? "Demo: shown here instead of texted" : m.status === "failed" ? `Not delivered: ${esc(m.error ?? "")}` : "Logged (iMessage not connected)"}${m.media ? " · voice note" : ""}</span></div>
        </li>`).join("") : `<li class="empty-row">Nothing yet. Dennis texts you after every check.</li>`}
      </ul>
    </div>
  </section>

  <section class="sec">
    <div class="sec-head"><h2>Recent nights</h2><span class="sub">Private to you, unless you share a link</span></div>
    ${d.cases.length ? `<div class="table">${d.cases.map((c) => `<a class="row link" href="/case/${esc(c.id)}">
      <span class="pill ${esc(c.verdict ?? "soft")} small"><i></i>${esc(c.kind === "hearing" ? "Excuse" : LABEL[c.verdict ?? ""] ?? "-")}</span>
      <span class="t">${esc(c.repo ?? "")}</span>
      <span class="s">${esc(c.headline ?? "")} · ${c.day ? esc(prettyDay(c.day)) : ago(c.created_at)}</span></a>`).join("")}</div>`
      : `<div class="empty">Nothing yet. Make a promise and Dennis checks tonight.</div>`}
  </section>

  <section class="sec">
    <form class="inline-form wide" method="post" action="/me">
      <label class="muted on-dark" for="me-name">What should Dennis call you?</label>
      <input id="me-name" name="name" maxlength="40" value="${esc(d.user.name ?? "")}" placeholder="Your first name">
      <button class="btn small" type="submit">Save</button>
    </form>
  </section>
  <script>${COPY_JS}
  (() => {
    try { document.getElementById("tz").value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) {}
    const form = document.querySelector(".new-promise form");
    const sync = () => {
      const kind = form.querySelector("input[name=kind]:checked").value;
      form.querySelectorAll("[data-for=github]").forEach((el) => { el.hidden = kind !== "github"; });
      form.querySelector("#repo").required = kind === "github";
      form.querySelector("[data-unit]").textContent = kind === "github" ? "Lines a day" : "Proofs a day";
      const amt = form.querySelector("#amount");
      if (kind === "proof" && +amt.value > 5) amt.value = 1;
      if (kind === "github" && +amt.value < 10) amt.value = 100;
    };
    form.addEventListener("change", sync); sync();
  })();
  </script>`, { name });
}

// ---------------------------------------------------------------- a promise's ledger

export function promisePage(user: User, p: Promise_, opts: { flash?: string; error?: string; pleadable: LedgerRow | undefined; excuses: Array<{ day: string; text: string; ruling: string | null; reason: string | null; case_id: string | null }> }): string {
  const notch = `<a class="seg" href="/town">Your page</a><span class="seg on">Promise</span>`;
  const rows = ledgerOf(p.id);
  const today = currentDay(p.id);
  const proofs: ProofRow[] = proofsFor(p.id);
  const kept = rows.filter((r) => r.verdict === "paid" || r.verdict === "excused").length;
  const vault = p.vault === "simulated" ? (isDemo(user) ? "Pretend (demo)" : "Pretend (no Sprites API here)") : p.vault === "unavailable" ? "Couldn't be opened" : p.vault ?? "Opening";
  return layout(`${p.title} · Dennis`, notch, `
  <a class="backlink" href="/town">← Your page</a>
  <section class="promise-head">
    <div class="tcard ${rows.filter((r) => r.verdict).at(-1)?.verdict ? TINT[rows.filter((r) => r.verdict).at(-1)!.verdict!] : "lav"}">
      <div class="tcard-body">
        <div class="eyebrow">${p.kind === "github" ? `GitHub · ${esc(p.repo)}` : "Photo or note proof"}</div>
        <h1 class="h-lg ink">${esc(p.title)}</h1>
        <div class="inset"><div class="rings">
          ${ring(kept, p.days, "kept")}
          ${ring(today?.owed ?? 0, p.base_amount, "owed")}
          ${ring(rows.filter((r) => r.verdict).length, p.days, "days")}
        </div></div>
        <dl class="facts">
          <div><dt>Daily</dt><dd>${p.base_amount} ${unitWord(p, p.base_amount)}</dd></div>
          <div><dt>If you miss</dt><dd>${p.interest_pct}% extra</dd></div>
          <div><dt>Dennis checks</dt><dd>${p.deadline_hour - 12}pm, ${esc(p.tz)}</dd></div>
          <div><dt>Vault</dt><dd>${esc(vault)}</dd></div>
        </dl>
        ${config.demoControls && p.status === "active" && today ? `<form method="post" action="/promise/${esc(p.id)}/court" class="inline"><button class="btn dark" type="submit">Check ${esc(prettyDay(today.day))} now</button></form>
          <p class="muted small">Demo button: Dennis checks early, like skipping ahead to tonight.</p>` : ""}
      </div>
    </div>
    ${p.kind === "proof" && today ? `<form class="panel clean" method="post" action="/promise/${esc(p.id)}/proof" enctype="multipart/form-data">
      <h2>Send proof</h2>
      <p class="lede">Tell Dennis what you did for ${esc(prettyDay(today.day))}, or show him a photo. ${proofsFor(p.id, today.day).length} of ${today.owed} in so far.</p>
      <div class="clean-row">
        <label class="cfield"><span>What you did</span><input id="note" name="note" maxlength="300" placeholder="Read pages 40 to 60"></label>
        <label class="cfield"><span>Or a photo</span>
          <input id="photo" name="photo" type="file" accept="image/*" class="pick-input">
          <span class="pick" aria-hidden="true"><b>Choose photo</b><i data-pick-name>None yet</i></span>
        </label>
      </div>
      <button class="btn" type="submit">Send it to Dennis</button>
      <p class="foot">You can also text him a photo. He checks at ${((p.deadline_hour + 11) % 12) + 1}${p.deadline_hour < 12 ? "am" : "pm"}.</p>
    </form>
    <script>document.querySelectorAll(".pick-input").forEach(function(i){i.addEventListener("change",function(){var n=i.parentNode.querySelector("[data-pick-name]");n.textContent=i.files&&i.files[0]?i.files[0].name:"None yet";i.parentNode.classList.toggle("picked",!!(i.files&&i.files[0]))})})</script>` : ""}
    ${opts.pleadable ? `<form class="panel clean" method="post" action="/promise/${esc(p.id)}/excuse">
      <h2>Got an excuse?</h2>
      <p class="lede">The family will hear you out about ${esc(prettyDay(opts.pleadable.day))}. If they buy it, that day costs nothing extra.</p>
      <label class="cfield"><span>Your excuse</span><textarea id="excuse" name="excuse" required maxlength="600" rows="2" placeholder="The power was out from 6pm"></textarea></label>
      <button class="btn" type="submit">Tell Dennis</button>
      <p class="foot">One a week. You can also just text it to him.</p>
    </form>` : ""}
  </section>
  ${opts.flash ? `<p class="ok" role="status">${esc(opts.flash)}</p>` : ""}
  ${opts.error ? `<p class="flash" role="alert">${esc(opts.error)}</p>` : ""}

  <section class="sec">
    <div class="sec-head"><h2>Every night so far</h2><span class="sub">The numbers update after every check</span></div>
    <div class="table scroll"><table class="ledger">
      <thead><tr><th scope="col">Day</th><th scope="col">Owed</th><th scope="col">Done</th><th scope="col">Dennis said</th><th scope="col">Extra</th><th scope="col">Vault</th><th scope="col"><span class="sr">Details</span></th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td>${esc(prettyDay(r.day))}</td>
        <td class="num">${r.owed}</td>
        <td class="num">${r.verdict ? r.paid : "—"}</td>
        <td>${r.verdict ? `<span class="pill ${esc(r.verdict === "excused" ? "soft" : r.verdict)} small"><i></i>${esc(LABEL[r.verdict])}</span>` : r.case_id ? `<span class="pill soft small"><i></i>Checking</span>` : `<span class="on-dark">Open</span>`}</td>
        <td class="num">${r.interest ? `+${r.interest}` : "—"}</td>
        <td>${r.checkpoint ? `Saved at ${esc(r.checkpoint)}` : r.restored_to ? `Rolled back to ${esc(r.restored_to)}` : "-"}${r.pen_url ? ` · <a href="${esc(r.pen_url)}" target="_blank" rel="noopener">done for you</a>` : ""}</td>
        <td>${r.case_id ? `<a class="mini-link" href="/case/${esc(r.case_id)}">See it</a>` : ""}</td>
      </tr>`).join("")}</tbody>
    </table></div>
  </section>

  ${proofs.length ? `<section class="sec">
    <div class="sec-head"><h2>What you sent</h2></div>
    <div class="table">${proofs.map((x) => `<div class="row"><span class="id">${x.kind === "photo" ? "IMG" : "TXT"}</span><span class="t">${esc(prettyDay(x.day))}</span><span class="s">${esc(x.text)}</span></div>`).join("")}</div>
  </section>` : ""}

  ${opts.excuses.length ? `<section class="sec">
    <div class="sec-head"><h2>Your excuses</h2></div>
    <div class="table">${opts.excuses.map((x) => `<div class="row"><span class="pill ${x.ruling === "accepted" ? "paid" : x.ruling === "rejected" ? "default" : "soft"} small"><i></i>${esc(x.ruling ? (x.ruling === "accepted" ? "Allowed" : "Nice try") : "Hearing")}</span><span class="t">${esc(prettyDay(x.day))}</span><span class="s">"${esc(x.text)}"${x.case_id ? ` · <a class="mini-link" href="/case/${esc(x.case_id)}">Hearing</a>` : ""}</span></div>`).join("")}</div>
  </section>` : ""}`, { name: displayName(user) });
}
