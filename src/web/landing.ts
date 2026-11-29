import { config } from "../config.js";
import { esc, layout, COPY_JS, ICON_ARROW } from "./views.js";
import { telegramUsername } from "../messaging/telegram.js";

/* ---------------------------------------------------------------------------------------------
   The home page. It leads with the promise, not with GitHub: Dennis holds anything you can prove.

   One card style only, the sand "Text LOGIN" card: an uppercase eyebrow, one big line in the
   display face, tinted inset rows, dark buttons, and the dark corner circle. No coloured pills.
   The dark aubergine shell and the coral accent are the only other colours.

   Sections, top to bottom: hero (phone plus two card stacks that give way as you scroll), what
   you can promise, the family, one night start to finish (sticky card), excuses, Sprites,
   anyone's GitHub, sign up.
   --------------------------------------------------------------------------------------------- */

const CSS = `
html,body{overflow-x:clip}
.js [data-reveal]{opacity:0;transform:translateY(22px);transition:opacity .7s cubic-bezier(.2,.7,.2,1),transform .7s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d,0s)}
.js [data-reveal].in{opacity:1;transform:none}
.w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.1em;margin-bottom:-.1em}
.w>span{display:inline-block;transform:translateY(110%);transition:transform .9s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--d,0s) + .1s + var(--i,0) * 55ms)}
.in .w>span{transform:none}
.L-sec{margin-top:clamp(88px,11vw,140px)}
.L-head{text-align:center;max-width:720px;margin:0 auto 40px}
.L-head p{color:var(--on-shell-2);font-size:17px;margin:14px auto 0;max-width:54ch}

/* The one card */
.card{position:relative;color:var(--card-ink)}
.card-in{background:var(--sand);border-radius:var(--r-card);padding:26px;display:flex;flex-direction:column;gap:14px;height:100%;
  -webkit-mask:radial-gradient(circle 34px at calc(100% - 24px) 24px,#0000 33px,#000 34px);mask:radial-gradient(circle 34px at calc(100% - 24px) 24px,#0000 33px,#000 34px)}
.card.lilac .card-in{background:var(--lav)}.card.peach .card-in{background:var(--blush)}.card.white .card-in{background:var(--white)}
.scenes-card .card-in{transition:background .45s ease}
.card .eyebrow{padding-right:56px}
.card .big{font:600 clamp(22px,2.4vw,28px)/1.15 var(--display);margin:0;text-wrap:balance}
.card .say{margin:0;color:var(--card-ink-2);font-size:15px;line-height:1.55}
.card .corner{background:var(--shell);color:var(--white)}
.card .corner.initial{font:600 17px/1 var(--display)}
.rows{display:grid;gap:8px}
.r{display:flex;align-items:baseline;justify-content:space-between;gap:12px;background:#2a21310f;border-radius:16px;padding:12px 16px;font-size:14.5px;min-width:0}
.r span{min-width:0;overflow-wrap:anywhere}
.r b{font:600 15px/1.2 var(--display);white-space:nowrap;text-align:right}
.r.off{color:var(--card-ink-2)}.r.off span{text-decoration:line-through}.r.off b{font:500 13px/1.2 var(--body);color:var(--card-ink-2)}
.r.q{flex-direction:column;align-items:stretch;gap:6px}
.r.q div{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.r.q p{margin:0;color:var(--card-ink-2);font-size:14px;line-height:1.45}
.r.msg{font-size:16px;line-height:1.55;display:block}

/* Hero */
.lh{text-align:center;padding-top:52px}
.lh-badge{display:inline-flex;align-items:center;gap:10px;padding:8px 16px 8px 10px;border-radius:var(--r-pill);background:var(--panel);border:1px solid var(--panel-line);font:500 13px/1 var(--body);color:var(--on-shell-2)}
.lh-badge b{background:#ff9d8a;color:var(--card-ink);border-radius:var(--r-pill);padding:5px 9px;font:600 11px/1 var(--body);letter-spacing:.04em}
.lh h1{font:700 clamp(36px,7vw,82px)/.98 var(--display);text-transform:uppercase;letter-spacing:-.015em;margin:12px auto 0;max-width:12ch;text-wrap:balance}
.lh h1 em{font-style:normal;color:#ff9d8a}
.lh .lede{margin:22px auto 0;font-size:18px;max-width:52ch}
.lh-cta{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:30px}
.lh-cta form{margin:0}
.btn.line-btn{background:transparent;color:var(--on-shell);box-shadow:inset 0 0 0 1.5px var(--panel-line)}
.btn.line-btn:hover{background:var(--panel)}
.lh-proof{margin-top:16px;color:var(--on-shell-2);font-size:13px}

button.vn{appearance:none;border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:0;width:100%;text-align:left}
.stage{position:relative;text-align:left;height:650px;margin:56px auto 0;max-width:1080px;--p:0}
.phone{position:absolute;left:50%;top:0;transform:translateX(-50%);width:300px;height:620px;background:#17111d;border-radius:46px;padding:11px;box-shadow:0 50px 90px -40px #0009,inset 0 0 0 2px #5a4b68;z-index:3}
.phone-scr{position:relative;height:100%;background:#fbf9fd;border-radius:36px;overflow:hidden;display:flex;flex-direction:column;color:var(--card-ink)}
.phone-scr::before{content:"";position:absolute;top:9px;left:50%;transform:translateX(-50%);width:92px;height:26px;border-radius:20px;background:#17111d;z-index:2}
.chat-top{padding:46px 14px 10px;text-align:center;background:#f2eef7;border-bottom:1px solid #e3dcea}
.chat-avs{display:flex;justify-content:center}
.chat-avs span{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:600 11px/1 var(--display);color:#fff;background:var(--shell);border:2px solid #f2eef7;margin-left:-7px}
.chat-avs span:first-child{margin-left:0}
.chat-top b{display:block;font:600 12px/1.2 var(--body);margin-top:5px}
.chat-top small{font-size:10.5px;color:var(--card-ink-2)}
.chat{flex:1;display:flex;flex-direction:column;justify-content:flex-end;gap:3px;padding:12px 10px 16px;overflow:hidden}
.msg{display:flex;flex-direction:column;max-width:82%;animation:pop .35s cubic-bezier(.2,.8,.3,1.2) both}
.msg.l{align-self:flex-start}.msg.rt{align-self:flex-end;align-items:flex-end}
.msg .nm{font-size:10.5px;color:var(--card-ink-2);margin:7px 0 2px 11px}
.msg.rt .nm{margin:7px 11px 2px 0}
.bub{padding:8px 12px;border-radius:18px;font-size:13px;line-height:1.38;background:#ebe6f0}
.msg.rt .bub{background:var(--shell);color:#fff}
.bub.typing{display:inline-flex;gap:3px;padding:11px 13px}
.bub.typing i{width:6px;height:6px;border-radius:50%;background:#9d93a8;animation:blink 1.1s infinite both}
.bub.typing i:nth-child(2){animation-delay:.15s}.bub.typing i:nth-child(3){animation-delay:.3s}
.note{align-self:center;text-align:center;font-size:10.5px;color:var(--card-ink-2);margin:8px 0;animation:pop .35s ease both;max-width:92%}
.note b{display:block;font:700 15px/1.1 var(--display);color:var(--card-ink);letter-spacing:.02em;margin-top:2px}
.vn{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11px}
.vn i{width:22px;height:22px;border-radius:50%;background:#fff;color:var(--shell);display:grid;place-items:center;font-style:normal;font-size:9px}
.vn s{flex:1;height:14px;min-width:80px;background:repeating-linear-gradient(90deg,#ffffffaa 0 2px,transparent 2px 5px);border-radius:2px;text-decoration:none}
@keyframes pop{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}

/* Two stacks on one line, one each side of the phone. As you scroll, the front card slides
   away and the one behind it comes forward. --p goes 0 to 1 with scroll, --s mirrors the sides. */
.stack{position:absolute;top:150px;width:300px;height:290px;z-index:2;animation:bob 7s ease-in-out infinite}
.stack.left{left:0;--s:1}.stack.right{right:0;--s:-1;animation-delay:-3.5s}
.stack .card{position:absolute;inset:0 0 auto 0;will-change:transform,opacity}
.stack .card-in{box-shadow:0 30px 60px -30px #0009}
.stack .front{z-index:2;opacity:calc(1 - max(0, var(--p) - .55) * 2.3);
  transform:translate(calc(var(--s) * var(--p) * -240px),calc(var(--p) * 90px)) rotate(calc(var(--s) * (-5deg - var(--p) * 16deg)))}
.stack .back{z-index:1;
  transform:translate(calc(var(--s) * (22px - var(--p) * 22px)),calc(30px - var(--p) * 30px)) scale(calc(.93 + var(--p) * .07)) rotate(calc(var(--s) * (5deg - var(--p) * 8deg)))}
.stack .back .card-in{filter:brightness(calc(.9 + var(--p) * .1))}
@keyframes bob{0%,100%{translate:0 0}50%{translate:0 -10px}}

/* Ticker */
.ticker{position:relative;overflow:hidden;margin:0 calc(-1 * clamp(18px,4vw,48px));-webkit-mask:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
.ticker-row{display:flex;gap:18px;width:max-content;animation:slide 52s linear infinite;padding:10px 0 18px}
.ticker:hover .ticker-row{animation-play-state:paused}
.pcard{width:280px;flex:none}
.pcard .card-in{min-height:200px}
.pcard .r{margin-top:auto;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:4px}
.pcard .r span{font-size:11.5px;text-transform:uppercase;letter-spacing:.09em;color:var(--card-ink-2)}
.pcard .r b{white-space:normal;text-align:left;font-size:16px}
@keyframes slide{to{transform:translateX(calc(-50% - 9px))}}

/* Family */
.fam{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}
.fam .r{margin-top:auto;flex-direction:column;align-items:flex-start;gap:4px}
.fam .r span{font-size:12px;color:var(--card-ink-2);text-transform:uppercase;letter-spacing:.08em}

/* Night story */
.story{display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:56px;align-items:start}
.st{min-height:50vh;display:flex;flex-direction:column;justify-content:center;padding:24px 0;opacity:.35;transition:opacity .4s}
.st.on{opacity:1}
.st .n{width:40px;height:40px;border-radius:50%;background:var(--panel);border:1px solid var(--panel-line);display:grid;place-items:center;font:600 14px/1 var(--display);transition:background .3s,color .3s}
.st.on .n{background:var(--on-shell);color:var(--shell)}
.st h3{font:600 clamp(26px,3.4vw,40px)/1.08 var(--display);margin:18px 0 12px;text-wrap:balance}
.st p.d{margin:0;color:var(--on-shell-2);font-size:17px;max-width:46ch}
.st .card{display:none;margin-top:22px}
.sticky{position:sticky;top:calc(50vh - 250px)}
.scenes{display:grid}
.scene{grid-area:1/1;display:flex;flex-direction:column;gap:14px;opacity:0;transform:translateY(14px);transition:opacity .45s ease,transform .45s ease;pointer-events:none}
.scene.on{opacity:1;transform:none;pointer-events:auto}
.verdict-word{font:800 clamp(32px,3.4vw,44px)/1.02 var(--display);margin:0;text-transform:uppercase}
.dots-step{display:flex;gap:6px;margin-top:auto;padding-top:6px}
.dots-step i{width:22px;height:4px;border-radius:2px;background:#2a21311f}
.dots-step i.on{background:var(--card-ink)}

/* Sprites */
.sprites{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.sp{background:var(--panel);border:1px solid var(--panel-line);border-radius:28px;padding:26px}
.sp:nth-child(1) b{color:var(--blush)}.sp:nth-child(2) b{color:var(--lav)}.sp:nth-child(3) b{color:var(--sand)}
.sp b{display:block;font:700 clamp(40px,5vw,58px)/1 var(--display);letter-spacing:-.03em}
.sp h3{font:600 17px/1.25 var(--display);margin:14px 0 8px}
.sp p{margin:0;color:var(--on-shell-2);font-size:14.5px}
.conn{text-align:center;margin-top:26px;color:var(--on-shell-2);font-size:14px}

/* GitHub demo */
.gh{background:var(--panel);border:1px solid var(--panel-line);border-radius:36px;padding:clamp(26px,5vw,52px);text-align:center}
.gh .summon{background:var(--shell)}

/* Final */
.final .card-in{padding:clamp(26px,5vw,52px);display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:28px;align-items:center}
.final h2{font:700 clamp(30px,4.6vw,54px)/1.02 var(--display);margin:12px 0 0;text-transform:uppercase;text-wrap:balance}
.final .side{display:grid;gap:14px}

@media (max-width:1180px){.stack{width:270px}.stack.left{left:-10px}.stack.right{right:-10px}}
@media (max-width:1000px){.fam{grid-template-columns:1fr 1fr}.story{grid-template-columns:1fr;gap:0}.sticky{display:none}
  .st{min-height:0;opacity:1;padding:28px 0}.st .card{display:block}.sprites{grid-template-columns:1fr}.final .card-in{grid-template-columns:1fr}}
@media (max-width:900px){.stack{display:none}.stage{height:auto}.phone{position:relative;left:auto;transform:none;margin:0 auto}}
@media (max-width:640px){.stage{margin-top:40px}.phone{width:min(290px,100%);height:580px}.fam{grid-template-columns:1fr}.lh{padding-top:40px}
  .ticker{margin:0 -16px}.pcard{width:270px}.L-head{margin-bottom:28px}.card-in{padding:22px}.r{padding:11px 14px}
  .lh-cta .btn,.lh-cta form{width:100%}.lh-cta .btn{justify-content:center}.gh .summon{border-radius:24px}}
@media (prefers-reduced-motion:reduce){.ticker-row{animation:none;flex-wrap:wrap;width:auto}.stack{animation:none}.js [data-reveal]{opacity:1;transform:none}.w>span{transform:none;transition:none}}
`;

type Line = { w: "H" | "M" | "T" | "D"; t: string; v?: boolean } | { note: string; big?: string };

// A real night from the live site (gaearon's GitHub, Sat 28 Nov, case 53828a9988): the family on
// Claude Haiku, Dennis on Claude Sonnet. Sentences are quoted word for word, only picked out to fit
// a phone. The voice note bubble plays that night's real recording.
export const SHOWCASE_CASE = "53828a9988";
const NIGHT: Line[] = [
  { note: "Dennis pulled gaearon's receipts", big: "0 COMMITS IN 7 DAYS" },
  { w: "H", t: "Zero commits from gaearon in the window. The promise was three active days and 150 lines of real changes, and the count is 0 lines. Dennis is owed the full week and gaearon knows it." },
  { w: "M", t: "I'd love to hear if life got in the way, because that happens, but the work itself isn't there." },
  { w: "H", t: "Mercy, I'll grant that life happens, but nobody has shown me any life." },
  { w: "T", t: "Hale, I agree with the zero, but drop the 'gaearon knows it' part. Nobody can read what someone knows from a commit log." },
  { w: "M", t: "Hale, I'm with you on the call, but 'gaearon knows it' is a guess, and no receipt backs it up." },
  { note: "Uncle Dennis made the call, 3 to 0", big: "YOU OWE ME" },
  { w: "D", t: "Alright, kid. Week of November 21st to 28th came and went, and I've got nothing to look at. If something came up, tell me, I'm not heartless.", v: true },
];

const PROMISES = [
  ["Ship 100 lines a day", "Your commits"],
  ["Gym four times a week", "A gym photo"],
  ["Read 20 pages a night", "A photo of the page"],
  ["Write 500 words of my thesis", "Your word count"],
  ["Practice guitar for 30 minutes", "A note or a photo"],
  ["Apply to two jobs a day", "A screenshot"],
  ["Finish the Spanish lesson", "Your app streak"],
  ["Cook instead of ordering in", "A photo of the plate"],
];

const corner = (inner = ICON_ARROW, cls = "") => `<span class="corner ${cls}" aria-hidden="true">${inner}</span>`;
const card = (body: string, cls = "", cornerHtml = corner()) => `<div class="card ${cls}"><div class="card-in">${body}</div>${cornerHtml}</div>`;
const row = (left: string, right: string, cls = "") => `<div class="r ${cls}"><span>${left}</span><b>${right}</b></div>`;

function heroStage(): string {
  const hale = card(`<div class="eyebrow">Aunt Hale</div><p class="big">"Zero commits and zero lines is zero."</p>${row("Her call", "Owes Dennis")}`, "front peach", corner("H", "initial"));
  const tim = card(`<div class="eyebrow">Cousin Tim</div><p class="big">"No mind-reading needed."</p>${row("His call", "Owes Dennis")}`, "back lilac", corner("T", "initial"));
  const mercy = card(`<div class="eyebrow">Grandma Mercy</div><p class="big">"If they come back with a real reason, I'll listen."</p>${row("Her call", "Owes Dennis")}`, "front", corner("M", "initial"));
  const vault = card(`<div class="eyebrow">Your vault</div><p class="big">Friday, taken back.</p>${row("Rolled back to", "Thursday")}`, "back lilac");
  return `<div class="stage" id="stage">
    <div class="stack left" aria-hidden="true">${hale}${tim}</div>
    <div class="stack right" aria-hidden="true">${mercy}${vault}</div>
    <div class="phone"><div class="phone-scr">
      <div class="chat-top">
        <div class="chat-avs"><span>H</span><span>M</span><span>T</span><span>D</span></div>
        <b>The family</b><small>Sat 28 Nov, 11:29 PM UTC</small>
      </div>
      <div class="chat" id="chat" aria-label="A real night: the family arguing over gaearon's week"></div>
    </div></div>
  </div>`;
}

const STEPS = [
  { h: "Dennis pulls the receipts", p: "Your commits from GitHub, or the photos and notes you texted him. Lockfiles, merges and whitespace don't count, so padding the numbers doesn't work." },
  { h: "The family argues", p: "Three rounds: a first take, a comeback at whoever they disagree with, and a final say. Hale is strict, Mercy is soft, Tim only trusts numbers." },
  { h: "Dennis makes the call", p: "Kept it, not quite, or you owe me. Then code checks his call against the receipts, and changes it on the page if the numbers don't back him up." },
  { h: "Your vault is saved or rolled back", p: "Each promise has its own vault on a Fly.io Sprite. A kept day becomes a checkpoint. A missed day gets rolled back, and what you skipped carries over with 20% extra." },
  { h: "He texts you how it went", p: "A bit of teasing about the work, never about you, and advice you can use tomorrow. Plus a voice note. The friends you picked get a short version." },
];

const SCENE_TINT = ["", "", "white", "lilac", "white"];
const dots = (i: number) => `<div class="dots-step">${STEPS.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div>`;

const SCENES = [
  `<div class="eyebrow">Tonight's receipts</div><p class="big">2 lines that count.</p>
   <div class="rows">${row("E1, Fix typo in README", "+2")}${row("E2, Bump package-lock.json", "doesn't count", "off")}${row("E3, Merge branch main", "doesn't count", "off")}</div>
   <p class="say">The deal was 100 lines a day.</p>`,
  `<div class="eyebrow">The family argues</div><p class="big">Two against one.</p>
   <div class="rows">
     <div class="r q"><div><span>Aunt Hale</span><b>Owes Dennis</b></div><p>"The deal was 100 lines. This is two."</p></div>
     <div class="r q"><div><span>Grandma Mercy</span><b>Not quite</b></div><p>"Hale, they showed up. Be fair."</p></div>
     <div class="r q"><div><span>Cousin Tim</span><b>Owes Dennis</b></div><p>"2% of the target. That isn't trying, that's a typo."</p></div>
   </div>`,
  `<div class="eyebrow">Uncle Dennis's call</div><p class="verdict-word">You owe me.</p>
   <div class="rows">${row("The family voted", "2 to 1")}${row("The receipts agree", "Yes")}</div>
   <p class="say">Code checks the call against the receipts before anything happens.</p>`,
  `<div class="eyebrow">Your vault, on its own Sprite</div><p class="big">Friday, taken back.</p>
   <div class="rows">${row("Wed, checkpoint v2", "Saved")}${row("Thu, checkpoint v3", "Restored")}${row("Fri, today's work", "taken back", "off")}</div>
   <p class="say">Tomorrow you owe 120 lines: today's 100 plus 20%.</p>`,
  `<div class="eyebrow">Text from Uncle Dennis</div><p class="big">"Two lines, kid?"</p>
   <div class="r msg">Two lines, kid? I've seen longer grocery lists. Do 30 minutes before lunch tomorrow and we're square.</div>
   <div class="btn-row"><span class="btn dark small">▶ Voice note, 0:12</span></div>
   <p class="say">Your friends get the short version.</p>`,
];

export function landing(error?: string, user?: { name: string } | null): string {
  const notch = `<a class="seg on" href="/">Make a promise</a><a class="seg" href="${user ? "/town" : "/signin"}">Your page</a>`;
  const line = config.dennisLine;
  const home = user ? "/town" : "/signin";
  const demoBtn = !user && config.demoControls
    ? `<form method="post" action="/demo" class="inline"><button class="btn" type="submit">Try it without a phone</button></form>`
    : `<a class="btn" href="${home}">${user ? "Open your page" : "Sign in"}</a>`;
  const examples = ["torvalds", "sindresorhus", "gaearon"];
  const ticker = PROMISES.map(([t, p], k) => card(`<div class="eyebrow">I promise to</div><p class="big">${esc(t)}</p>${row("Proof", esc(p))}`, "pcard " + ["", "lilac", "peach"][k % 3])).join("");
  const fam = [
    ["peach", "H", "The strict one", "Aunt Hale", "You said 100 lines. I counted. Don't make me count again.", "Owes Dennis"],
    ["", "M", "The soft one", "Grandma Mercy", "Life happens, sweetheart. Did you at least try?", "Not quite"],
    ["lilac", "T", "The numbers one", "Cousin Tim", "Feelings aren't receipts. 38 of 100 lines is 38%.", "The math"],
    ["white", "D", "Makes the call", "Uncle Dennis", "I listen to all of them. Then I decide. Then I text you.", "The last word"],
  ];

  return layout("Dennis", notch, `
  <script>document.documentElement.classList.add("js")</script>
  <style>${CSS}</style>
  ${error ? `<p class="flash" role="alert" style="text-align:center;margin-top:24px">${esc(error)} <a href="#github">Try another</a></p>` : ""}

  <section class="lh">
    <h1 data-reveal style="--d:.08s">Make your uncle a <em>promise.</em></h1>
    <p class="lede" data-reveal style="--d:.16s">Put your work up as collateral. Every night his family argues over whether you kept your word, and Uncle Dennis texts you the verdict.</p>
    <div class="lh-cta" data-reveal style="--d:.24s">${demoBtn}<a class="btn line-btn" href="/case/${SHOWCASE_CASE}">See a real night</a></div>
    ${heroStage()}
  </section>

  <section class="L-sec" id="promise">
    <div class="L-head" data-reveal><div class="kicker">What you can promise</div><h2 class="h-xl">If you can prove it, he'll hold you to it.</h2>
      <p>Push code and Dennis reads the commits. Anything else, text him a photo or a note and he counts it.</p></div>
    <div class="ticker" data-reveal><div class="ticker-row">${ticker}<div class="ticker-dup" aria-hidden="true" style="display:contents">${ticker}</div></div></div>
  </section>

  <section class="L-sec" id="family">
    <div class="L-head" data-reveal><div class="kicker">Who's at the table</div><h2 class="h-xl">Meet the family.</h2>
      <p>They don't agree on much. That's the point.</p></div>
    <div class="fam">${fam.map(([tint, i, role, name, quote, says], k) => `<div data-reveal style="--d:${(k * 0.08).toFixed(2)}s;height:100%">${card(
      `<div class="eyebrow">${role}</div><p class="big">${name}</p><p class="say">"${esc(quote)}"</p><div class="r"><span>Usually says</span><b>${says}</b></div>`, tint, corner(i, "initial"))}</div>`).join("")}</div>
  </section>

  <section class="L-sec" id="night">
    <div class="L-head" data-reveal><div class="kicker">How it works</div><h2 class="h-xl">One night, start to finish.</h2></div>
    <div class="story">
      <div>${STEPS.map((s, i) => `<div class="st${i === 0 ? " on" : ""}" data-step="${i}"><span class="n">${i + 1}</span><h3>${esc(s.h)}</h3><p class="d">${esc(s.p)}</p>${card(SCENES[i] + dots(i), SCENE_TINT[i])}</div>`).join("")}</div>
      <div class="sticky" aria-hidden="true" id="stickyCard">${card(`<div class="scenes">${SCENES.map((s, i) => `<div class="scene${i === 0 ? " on" : ""}" data-scene="${i}">${s}${dots(i)}</div>`).join("")}</div>`, "scenes-card")}</div>
    </div>
  </section>

  <section class="L-sec split" id="excuse">
    <div data-reveal>
      <div class="kicker">Got an excuse?</div>
      <h2 class="h-xl">Tell him. He'll check.</h2>
      <p class="lede">Text Dennis your excuse and the family hears it out. They see every excuse you've used before, and Dennis looks it up on the web. If they buy it, the day costs you nothing extra. You get one a week.</p>
      <p class="fineprint">This one really happened. The outage was real. Google Docs wasn't affected.</p>
    </div>
    <div data-reveal style="--d:.1s">${card(`<div class="eyebrow">The excuse</div><p class="big">"Google Docs was down because of the Cloudflare outage."</p>
      <div class="rows">${row("Was there a Cloudflare outage?", "Yes")}${row("Was Google Docs affected?", "No")}${row("The family", "2 believed it")}</div>
      ${row("Dennis overruled them", "Nice try")}`)}</div>
  </section>

  <section class="L-sec" id="sprites">
    <div class="L-head" data-reveal><div class="kicker">Built on Fly.io Sprites</div><h2 class="h-xl">Your work really is the collateral.</h2>
      <p>This isn't a points system. Dennis keeps a real copy of your work and acts on it every night.</p></div>
    <div class="sprites">
      <div class="sp" data-reveal style="--d:0s"><b>1</b><h3>Sprite per promise</h3><p>Every promise gets its own vault: a small computer with your work cloned in.</p></div>
      <div class="sp" data-reveal style="--d:.08s"><b>↺</b><h3>Checkpoint or restore</h3><p>A kept day is saved as a checkpoint. A missed day rolls the vault back to the last good one.</p></div>
      <div class="sp" data-reveal style="--d:.16s"><b>0</b><h3>AI or data keys on the box</h3><p>GitHub, Claude, Pinecone, Apify and the voice all go through Sprites connectors.</p></div>
    </div>
    <p class="conn" data-reveal>GitHub, Anthropic, Pinecone, Apify, Fish Audio and OpenRouter, all through Sprites connectors.</p>
  </section>

  <section class="L-sec" id="github">
    <div class="gh" data-reveal>
      <div class="kicker">Want to see it right now?</div>
      <h2 class="h-lg">Put anyone's GitHub on the table.</h2>
      <p class="lede" style="margin-inline:auto">Type a username. The family looks at their last seven days and argues it out live, in about 20 seconds.</p>
      <form class="summon" method="post" action="/trial">
        <label for="who" class="sr">GitHub username, or username/repo</label>
        <input id="who" name="who" placeholder="GitHub username" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="140">
        <button class="btn" type="submit">Ask Dennis</button>
      </form>
      <div class="try"><span>Try</span>${examples.map((e) => `<form method="post" action="/trial" class="inline"><input type="hidden" name="who" value="${esc(e)}"><button class="chip" type="submit">${esc(e)}</button></form>`).join("")}</div>
      <p class="fineprint">These pages aren't listed anywhere. Only people with the link can see them. Or <a href="/case/${SHOWCASE_CASE}">open a finished one</a>.</p>
    </div>
  </section>

  <section class="L-sec final" id="start">
    <div data-reveal>${card(`
      <div><div class="eyebrow">Start tonight</div><h2>Make him a promise.</h2>
        <p class="say" style="margin-top:14px;font-size:16px;max-width:44ch">Start in your browser: you get your own private page, and Dennis's texts show up right on it. No password, no phone needed.</p></div>
      <div class="side">
        <div class="btn-row">
          ${user ? `<a class="btn dark" href="/town">Open your page</a>`
            : config.demoControls ? `<form method="post" action="/demo" class="inline"><button class="btn dark" type="submit">Try it without a phone</button></form><a class="btn ghost" href="/signin">Sign in</a>`
            : `<a class="btn dark" href="/signin">Sign in</a>`}
        </div>
        ${telegramUsername() ? `<p class="say small" style="margin:0">On Telegram? Message <a href="https://t.me/${esc(telegramUsername()!)}" target="_blank" rel="noopener"><b>@${esc(telegramUsername()!)}</b></a> and press Start.</p>` : ""}
        ${line ? `<p class="say small" style="margin:0">On iMessage? <a href="/signin"><b>Add your number to his guest list</b></a>, then text LOGIN to <b>${esc(line)}</b>.</p>` : ""}
      </div>`)}</div>
  </section>

  <script>${COPY_JS}</script>
  <script>${clientJs()}</script>`, user);
}

function clientJs(): string {
  return `(function(){
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Headings rise in word by word once their block is revealed.
  document.querySelectorAll("h1[data-reveal],[data-reveal] h1,[data-reveal] h2,[data-reveal] .big").forEach(function(h){
    var i = 0, walk = function(n){ Array.prototype.slice.call(n.childNodes).forEach(function(c){
      if (c.nodeType === 1) return walk(c);
      if (c.nodeType !== 3 || !c.textContent.trim()) return;
      var frag = document.createDocumentFragment();
      c.textContent.split(/(\\s+)/).forEach(function(part){
        if (!part) return;
        if (/^\\s+$/.test(part)) return frag.appendChild(document.createTextNode(part));
        var w = document.createElement("span"); w.className = "w"; var inner = document.createElement("span");
        inner.textContent = part; inner.style.setProperty("--i", i++); w.appendChild(inner); frag.appendChild(w);
      });
      c.parentNode.replaceChild(frag, c);
    }); };
    walk(h);
  });
  var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { threshold: 0.12 });
  document.querySelectorAll("[data-reveal]").forEach(function(el){ if (el.getBoundingClientRect().top < innerHeight) el.classList.add("in"); else io.observe(el); });

  var TINTS = ["","","white","lilac","white"];
  var steps = document.querySelectorAll("[data-step]"), scenes = document.querySelectorAll("[data-scene]");
  var sio = new IntersectionObserver(function(es){ es.forEach(function(e){ if (!e.isIntersecting) return; var i = e.target.getAttribute("data-step");
    steps.forEach(function(s){ s.classList.toggle("on", s.getAttribute("data-step") === i); });
    scenes.forEach(function(s){ s.classList.toggle("on", s.getAttribute("data-scene") === i); });
    var sc = document.querySelector(".scenes-card"); if (sc) { sc.classList.remove("lilac", "white", "peach"); var t = TINTS[+i]; if (t) sc.classList.add(t); } }); }, { rootMargin: "-45% 0px -45% 0px" });
  steps.forEach(function(s){ sio.observe(s); });

  var stage = document.getElementById("stage"), ticking = false;
  function stack(){ ticking = false; if (!stage) return;
    var top = stage.getBoundingClientRect().top, p = (innerHeight * 0.6 - top) / 380;
    stage.style.setProperty("--p", reduce ? 0 : Math.max(0, Math.min(1, p)).toFixed(3)); }
  addEventListener("scroll", function(){ if (!ticking) { ticking = true; requestAnimationFrame(stack); } }, { passive: true });
  stack();

  var player = null;
  document.addEventListener("click", function(e){ var b = e.target.closest("[data-audio]"); if (!b) return;
    if (player && !player.paused) { player.pause(); return; }
    player = new Audio(b.getAttribute("data-audio")); player.play().catch(function(){}); });
  var NIGHT = ${JSON.stringify(NIGHT)};
  var WHO = { H: ["Aunt Hale", "l"], M: ["Grandma Mercy", "l"], T: ["Cousin Tim", "l"], D: ["Uncle Dennis", "rt"] };
  var chat = document.getElementById("chat"); if (!chat) return;
  var i = 0, last = "", timer = null, running = false;
  function el(tag, cls, html){ var d = document.createElement(tag); d.className = cls; if (html != null) d.innerHTML = html; return d; }
  function esc(s){ return String(s).replace(/[&<>]/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function trim(){ while (chat.children.length > 7) chat.removeChild(chat.firstChild); }
  function step(){
    if (!running) return;
    if (i >= NIGHT.length) { timer = setTimeout(function(){ chat.innerHTML = ""; i = 0; last = ""; step(); }, 4200); return; }
    var s = NIGHT[i++];
    if (s.note) { chat.appendChild(el("div", "note", esc(s.note) + (s.big ? "<b>" + esc(s.big) + "</b>" : ""))); last = ""; trim(); timer = setTimeout(step, 1900); return; }
    var who = WHO[s.w], side = who[1];
    var typing = el("div", "msg " + side, "<div class='bub typing'><i></i><i></i><i></i></div>"); chat.appendChild(typing); trim();
    timer = setTimeout(function(){
      if (typing.parentNode) chat.removeChild(typing);
      var head = last !== s.w ? "<div class='nm'>" + who[0] + "</div>" : "";
      var vn = s.v ? "<button type='button' class='vn' data-audio='/audio/${SHOWCASE_CASE}'><i>&#9654;</i><s></s>Play</button>" : "";
      chat.appendChild(el("div", "msg " + side, head + "<div class='bub'>" + esc(s.t) + vn + "</div>")); last = s.w; trim();
      timer = setTimeout(step, Math.min(3800, 1000 + s.t.length * 22));
    }, reduce ? 200 : 900);
  }
  var pio = new IntersectionObserver(function(es){ es.forEach(function(e){
    if (e.isIntersecting && !running) { running = true; step(); }
    else if (!e.isIntersecting && running) { running = false; clearTimeout(timer); chat.querySelectorAll(".typing").forEach(function(t){ t.parentNode.remove(); }); }
  }); }, { threshold: 0.3 });
  pio.observe(chat);
})();`;
}
