import { JUDGES } from "../court/judges.js";
import type { CaseRow } from "../lib/db.js";
import { ICON_LINK, esc, layout } from "./views.js";

export function casePage(c: CaseRow, opts: { user?: { name: string } | null; owner: boolean; shareToken: string | null }): string {
  const judges = JUDGES.map((j) => ({ id: j.id, name: j.name, title: j.title, tint: { hale: "blush", mercy: "mint", ledger: "lav" }[j.id] }));
  const done = c.status !== "in_session";
  const notch = `<span class="seg on ${done ? "" : "live"}" id="state"><span class="live-dot"></span>${done ? "Done" : "Talking it over"}</span>`;
  const kindLabel = c.kind === "hearing" ? "An excuse" : c.kind === "promise" ? "Tonight's check" : "Anyone's GitHub";
  const back = opts.owner && c.promise_id ? `<a class="backlink" href="/promise/${esc(c.promise_id)}">← Back to the promise</a>` : "";
  return layout(`How did ${c.login} do? · Dennis`, notch, `
  <div class="case">
    <div class="case-main">
      <div class="stack-sm">
        ${back}
        <div class="statusbar" id="status" role="status" aria-live="polite"><span class="dots"><i></i><i></i><i></i></span>The family is sitting down.</div>
        <div id="errors"></div>
        <div class="skeleton" id="skeleton"><span class="dots"><i></i><i></i><i></i></span>Pulling up the receipts.</div>
      </div>
      <section id="proclamation-section" hidden aria-live="polite"><div id="proclamation"></div></section>
      <section id="ruling-section" hidden><div class="sec-head"><h2>Uncle Dennis's call</h2></div><div id="ruling"></div></section>
      <section id="bench-section" hidden><div class="sec-head"><h2>The family</h2><span class="sub" id="bench-sub">First take, comeback, final say</span></div><div class="bench" id="bench"></div></section>
      <section id="exhibits-section" hidden><div class="sec-head"><h2>The receipts</h2><span class="sub" id="window"></span></div><div class="table" id="exhibits"></div></section>
    </div>
    <aside class="case-side" aria-label="Who">
      <div class="tcard lav dcard" id="dcard">
        <div class="tcard-body">
          <div class="who" id="dwho"><span class="mono" aria-hidden="true">${esc((c.login[0] ?? "?").toUpperCase())}</span><div><b>${esc(c.login)}</b><span>${esc(c.repo ?? "")}</span></div></div>
          <div class="inset" id="drings" hidden></div>
          <div class="verdict-slot" id="dverdict"><div class="eyebrow">${esc(kindLabel)}</div><div class="pending">Waiting on Dennis</div></div>
        </div>
        <button class="corner dark" type="button" id="copy" aria-label="Copy the link to this page">${ICON_LINK}</button>
      </div>
      <p class="side-note" id="copied" aria-live="polite">${c.kind === "open" ? "Share it: the link replays the whole thing." : "This is private. Copy the link to share it with someone."}</p>
    </aside>
  </div>
  <script>window.CASE=${JSON.stringify({ id: c.id, judges, share: opts.shareToken }).replace(/</g, "\\u003c")};</script>
  <script>${CLIENT_JS}</script>`, opts.user);
}

// Renders a trial from its event stream. The same code replays a finished case.
const CLIENT_JS = String.raw`
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const LABEL = {paid: "Kept it", partial: "Not quite", default: "Owes Dennis", accepted: "Allowed", rejected: "Nice try"};
  const CLS = {paid: "paid", partial: "partial", default: "default", accepted: "paid", rejected: "default"};
  const TINT = {paid: "lav", partial: "sand", default: "blush", accepted: "lav", rejected: "blush"};
  const qs = CASE.share ? "?s=" + encodeURIComponent(CASE.share) : "";
  const judge = (id) => CASE.judges.find((j) => j.id === id) || {id: id, name: id, title: "", tint: "lav"};
  const SHORT = {paid: "Kept it", partial: "Not quite", default: "Owes", accepted: "Buys it", rejected: "Doesn't"};
  const pos = (p) => '<span class="pos ' + esc(CLS[p] || p) + '">' + esc(SHORT[p] || LABEL[p] || p) + '</span>';
  const tag = (e) => e.standin ? '<span class="tag">demo</span>' : '';
  const cites = (kept, struck) => {
    const k = (kept || []).map((c) => '<span>' + esc(c) + '</span>').join("");
    const s = (struck || []).map((c) => '<span class="struck" title="Thrown out: no receipt has that ID">' + esc(c) + '</span>').join("");
    return k || s ? '<div class="cites">' + k + s + '</div>' : '';
  };
  function ring(value, target, label) {
    const r = 26, c = 2 * Math.PI * r, pct = target > 0 ? Math.min(1, value / target) : 0;
    const shown = value >= 10000 ? Math.round(value / 1000) + "k" : value >= 1000 ? (value / 1000).toFixed(1) + "k" : String(value);
    return '<div class="ring" role="img" aria-label="' + esc(value + " " + label + " of " + target + " required") + '"><svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="26"/>' +
      (pct > 0 ? '<circle class="fill" cx="32" cy="32" r="26" stroke-dasharray="' + (pct * c).toFixed(1) + ' ' + c.toFixed(1) + '"/>' : '') +
      '</svg><div class="val"><b>' + esc(shown) + '</b><i>' + esc(label) + '</i></div></div>';
  }
  const seen = new Set();
  let verdict = null, audioFile = null;
  const show = (id) => { $(id).hidden = false; };

  function judgeCard(id) {
    let el = $("judge-" + id);
    if (!el) {
      const j = judge(id);
      el = document.createElement("div");
      el.className = "tcard " + j.tint; el.id = "judge-" + id;
      el.innerHTML = '<div class="tcard-body"><div class="judge-head"><div class="who nopad"><span class="mono" aria-hidden="true">' + esc((j.name.split(" ").pop() || "?")[0]) + '</span><div><b>' + esc(j.name) + '</b><span>' + esc(j.title) + '</span></div></div>' +
        '<span class="model" hidden></span></div><div class="inset rounds"><div class="waiting"><span class="dots"><i></i><i></i><i></i></span>Looking at the receipts</div></div></div>' +
        '<span class="corner initial" aria-hidden="true" id="jpos-' + esc(id) + '"></span>';
      $("bench").appendChild(el);
    }
    return el;
  }
  function addRound(id, label, position, html, e) {
    const card = judgeCard(id);
    const box = card.querySelector(".rounds");
    const w = box.querySelector(".waiting"); if (w) w.remove();
    if (e.model && !e.standin) { const m = card.querySelector(".model"); m.textContent = e.model; m.hidden = false; }
    const r = document.createElement("div"); r.className = "round";
    r.innerHTML = '<div class="lab"><span>' + label + '</span>' + pos(position) + '</div>' + html;
    box.appendChild(r);
    const corner = $("jpos-" + id);
    corner.textContent = (LABEL[position] || "?")[0];
    corner.title = "Right now: " + (LABEL[position] || position);
  }
  function setState(text, live) {
    const s = $("state");
    s.className = "seg on" + (live ? " live" : "");
    s.innerHTML = '<span class="live-dot"></span>' + esc(text);
  }
  function setVerdict(v, meta) {
    verdict = v;
    $("dcard").className = "tcard dcard " + (TINT[v] || "lav");
    $("dverdict").innerHTML = '<div class="eyebrow">Dennis says</div><div class="verdict ' + esc(CLS[v]) + '">' + esc(LABEL[v]) + '</div><div class="meta">' + esc(meta) + '</div>';
  }
  // Dennis's voice: a recorded voice note when ElevenLabs is connected, otherwise the browser's own speech voice.
  let spoken = "";
  function crierVoice() {
    const voices = speechSynthesis.getVoices().filter((v) => /^en(-|_|$)/i.test(v.lang));
    // Natural (neural) voices first: Edge's "Online (Natural)" voices, Apple's premium and enhanced voices.
    const natural = voices.filter((v) => /natural|neural|premium|enhanced/i.test(v.name));
    const pick = (list, res) => { for (const re of res) { const v = list.find((x) => re.test(x.name)); if (v) return v; } return null; };
    return pick(natural, [/ryan/i, /thomas/i, /guy/i, /christopher/i, /eric/i, /andrew/i, /brian/i, /daniel/i, /william/i])
      || natural.find((v) => /en-gb/i.test(v.lang)) || natural[0]
      || pick(voices, [/daniel/i, /arthur/i, /uk english male/i, /google uk english/i, /george/i, /ryan/i, /mark/i, /david/i])
      || voices[0] || null;
  }
  function placeAudio() {
    const slot = $("audio-slot");
    if (!slot) return;
    if (audioFile) { slot.innerHTML = '<audio controls preload="none" src="/audio/' + esc(CASE.id) + qs + '">Your browser cannot play audio.</audio>'; return; }
    if (!spoken || !("speechSynthesis" in window) || slot.childElementCount) return;
    slot.innerHTML = '<button class="btn small dark hear" type="button" aria-pressed="false">&#128264; Hear Dennis</button>';
    const btn = slot.querySelector("button");
    btn.addEventListener("click", () => {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
      const u = new SpeechSynthesisUtterance(spoken);
      const v = crierVoice(); if (v) u.voice = v;
      // Pitch-shifting makes synthetic voices sound worse, so keep it natural and just slow down a touch.
      u.rate = 0.95; u.pitch = 1;
      u.onstart = () => { btn.innerHTML = "&#9632; Stop"; btn.setAttribute("aria-pressed", "true"); };
      u.onend = u.onerror = () => { btn.innerHTML = "&#128264; Hear Dennis"; btn.setAttribute("aria-pressed", "false"); };
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    });
  }

  function handle(e) {
    switch (e.type) {
      case "status": $("status").innerHTML = '<span class="dots"><i></i><i></i><i></i></span>' + esc(e.text); break;
      case "error": $("errors").insertAdjacentHTML("beforeend", '<p class="error">' + esc(e.text) + '</p>'); break;
      case "dossier": {
        const d = e.dossier, m = d.metrics, t = d.terms;
        const sk = $("skeleton"); if (sk) sk.remove();
        const pic = d.defendant.avatarUrl
          ? '<img class="avatar" src="' + esc(d.defendant.avatarUrl) + (d.defendant.avatarUrl.indexOf("?") > -1 ? "&" : "?") + 's=96" alt="" width="38" height="38">'
          : '<span class="mono" aria-hidden="true">' + esc((d.defendant.login[0] || "?").toUpperCase()) + '</span>';
        const sub = d.repo.url ? '<a href="' + esc(d.repo.url) + '" target="_blank" rel="noopener">' + esc(d.repo.fullName) + '</a>' : esc(d.repo.fullName);
        $("dwho").innerHTML = pic + '<div><b>' + esc(d.defendant.login) + '</b><span>' + sub + '</span></div>';
        if (d.kind === "proof") {
          $("drings").innerHTML = '<div class="rings single">' + ring(d.proof.count, d.proof.required, "proofs") + '</div>';
          $("drings").hidden = false;
        } else if (d.kind !== "plea") {
          $("drings").innerHTML = '<div class="rings">' + ring(m.activeDays, t.minActiveDays, "days") + ring(m.qualifyingLines, t.minQualifyingLines, "lines") + ring(m.commits, Math.max(1, t.windowDays), "commits") + '</div>';
          $("drings").hidden = false;
        }
        const a = d.window.since.slice(0, 10), b = d.window.until.slice(0, 10);
        $("window").textContent = d.kind === "plea" ? "" : (a === b ? a : a + " to " + b);
        $("exhibits").innerHTML = d.exhibits.map((x) => '<div class="row"><span class="id">' + esc(x.id) + '</span><span class="t">' + esc(x.title) + '</span><span class="s">' + esc(x.summary) + '</span></div>').join("");
        if (d.kind === "plea") $("bench-sub").textContent = "Do they buy the excuse?";
        show("exhibits-section"); show("bench-section");
        CASE.judges.forEach((j) => judgeCard(j.id));
        break;
      }
      case "opening": addRound(e.judge, "First take", e.opening.position, '<p>' + esc(e.opening.argument) + '</p>' + cites(e.opening.cites, e.struck), e); break;
      case "rebuttal": addRound(e.judge, "To " + esc(judge(e.rebuttal.addressing).name), e.rebuttal.position, '<p>' + esc(e.rebuttal.rebuttal) + '</p>' + cites(e.rebuttal.cites, e.struck), e); break;
      case "vote": addRound(e.judge, "Final say", e.vote.position, '<p>' + esc(e.vote.reason) + '</p>', e); break;
      case "hearing_vote": addRound(e.judge, "On the excuse", e.vote.ruling, '<p>' + esc(e.vote.reason) + '</p>', e); break;
      case "ruling": {
        const r = e.ruling, t = e.tally;
        $("ruling").innerHTML = '<div class="ruling"><div class="eyebrow">Uncle Dennis ' + (e.standin ? tag(e) : "&middot; " + esc(e.model)) + '</div>' +
          '<div class="big ' + esc(r.verdict) + '">' + esc(LABEL[r.verdict]) + '</div>' +
          '<div class="tally"><span class="pill soft">Kept it ' + t.paid + '</span><span class="pill soft">Not quite ' + t.partial + '</span><span class="pill soft">Owes Dennis ' + t.default + '</span></div>' +
          '<p>' + esc(r.majorityReasoning) + '</p>' + (r.dissent ? '<p><b>Not everyone agreed.</b> ' + esc(r.dissent) + '</p>' : '') +
          (e.overridden ? '<div class="override"><b>Checked against the receipts.</b> ' + esc(e.overridden) + '</div>' : '') + '<div id="sentence"></div></div>';
        show("ruling-section");
        setVerdict(r.verdict, "The family: " + t.paid + " kept it, " + t.partial + " not quite, " + t.default + " owes");
        break;
      }
      case "hearing_ruling": {
        const r = e.ruling, t = e.tally;
        const majority = t.accepted > t.rejected ? "accepted" : t.rejected > t.accepted ? "rejected" : null;
        const overruled = majority && majority !== r.ruling
          ? '<p class="override">Uncle Dennis overruled the family. They went ' + Math.max(t.accepted, t.rejected) + ' to ' + Math.min(t.accepted, t.rejected) + ' for ' + (majority === "accepted" ? "letting it slide" : "saying no") + ', but the receipts say otherwise.</p>'
          : '';
        $("ruling").innerHTML = '<div class="ruling"><div class="eyebrow">Uncle Dennis ' + (e.standin ? tag(e) : "&middot; " + esc(e.model)) + '</div>' +
          '<div class="big ' + esc(CLS[r.ruling]) + '">' + esc(LABEL[r.ruling]) + '</div>' +
          '<div class="tally"><span class="pill soft">Buy it ' + t.accepted + '</span><span class="pill soft">Don\'t ' + t.rejected + '</span></div>' +
          overruled + '<p>' + esc(r.reason) + '</p><div id="sentence"></div></div>';
        show("ruling-section");
        setVerdict(r.ruling, "The family: " + t.accepted + " buy it, " + t.rejected + " don't");
        break;
      }
      case "sentence": {
        const s = $("sentence");
        if (s) s.innerHTML = '<div class="sentence"><div class="eyebrow">What happens now</div><ul>' + e.lines.map((l) => '<li>' + esc(l) + '</li>').join("") + '</ul></div>';
        break;
      }
      case "proclamation": {
        const p = e.proclamation;
        $("proclamation").innerHTML = '<div class="tcard procl ' + (TINT[verdict] || "sand") + '"><div class="tcard-body">' +
          '<div class="eyebrow">Uncle Dennis ' + tag(e) + '</div><div class="headline">' + esc(p.headline) + '</div>' +
          '<p class="text">' + esc(p.proclamation) + '</p><div id="audio-slot" class="audio-slot"></div>' +
          '<div class="cols"><div class="col"><div class="eyebrow">Just saying</div><ul>' + p.roast.map((x) => '<li>' + esc(x) + '</li>').join("") + '</ul></div>' +
          '<div class="col"><div class="eyebrow">My advice</div><ul>' + p.advice.map((x) => '<li>' + esc(x) + '</li>').join("") + '</ul></div></div>' +
          (p.saying ? '<div class="saying"><div class="eyebrow">Chew on this</div><p>' + esc(p.saying) + '</p></div>' : '') +
          (p.pepTalk ? '<div class="pep"><div class="eyebrow">Before you go</div><p>' + esc(p.pepTalk) + '</p></div>' : '') +
          '<div class="sig">Uncle Dennis</div></div><span class="corner dark" aria-hidden="true">D</span></div>';
        show("proclamation-section");
        spoken = [p.headline + ".", p.proclamation, p.roast[0] || "", p.saying || "", p.pepTalk || ""].join(" ");
        placeAudio();
        break;
      }
      case "audio": audioFile = e.file; placeAudio(); break;
      case "adjourned": {
        setState("Done", false);
        $("status").textContent = "That's it for tonight.";
        const sk = $("skeleton"); if (sk) sk.remove();
        src.close(); break;
      }
    }
  }

  $("copy").addEventListener("click", () => {
    const url = location.origin + location.pathname + qs;
    const done = () => { $("copied").textContent = "Link copied."; };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => { $("copied").textContent = url; });
    else $("copied").textContent = url;
  });

  // The live feed. The server pings every 15 seconds; if the line goes quiet for 25 seconds before
  // the night is over, reconnect. Events already shown are skipped, so the page picks up where it was.
  let src, lastHeard = Date.now(), finished = false;
  function connect() {
    src = new EventSource("/case/" + CASE.id + "/events" + qs);
    src.onmessage = (m) => { lastHeard = Date.now(); const x = JSON.parse(m.data); if (x.event.type === "adjourned") finished = true; if (seen.has(x.seq)) return; seen.add(x.seq); handle(x.event); };
    src.addEventListener("ping", () => { lastHeard = Date.now(); });
  }
  connect();
  const watchdog = setInterval(() => {
    if (finished) { clearInterval(watchdog); return; }
    if (Date.now() - lastHeard > 25000) { src.close(); lastHeard = Date.now(); connect(); }
  }, 5000);
})();
`;
