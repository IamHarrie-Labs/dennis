import { config } from "../config.js";
import { JUDGES } from "../court/judges.js";
import type { Dossier } from "../court/types.js";
import type { CaseRow } from "../lib/db.js";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const VERDICT_LABEL: Record<string, string> = { paid: "Paid", partial: "Partial", default: "Default" };
export const VERDICT_TINT: Record<string, string> = { paid: "mint", partial: "sand", default: "blush" };

/* ---------------------------------------------------------------------------------------------
   Design plan. One dark aubergine "device" sits on a lavender desk. Everything inside it is
   either the dark shell, a slightly lighter dark panel (data), or a pale tinted card (people).
   Cards carry the court's three verdict tints. Display type is wide and rounded; data is tabular.
   --------------------------------------------------------------------------------------------- */
const CSS = `
:root{
  color-scheme:light;
  --desk:#d8cfe3;            /* lavender desk behind the device */
  --shell:#3a2f46;           /* the device */
  --panel:#463a54;           /* data panels inside the device */
  --panel-line:#56495f;
  --on-shell:#f6f2fb;
  --on-shell-2:#b9adc8;
  --card-ink:#2a2131;
  --card-ink-2:#6b5f74;
  --lav:#e7e0f0; --mint:#d5e7dc; --sand:#efe5cf; --blush:#f1dada;
  --paid:#2f7a52; --partial:#9a6a14; --default:#b0393a;
  --white:#ffffff;
  --display:"Unbounded","Arial Black",system-ui,sans-serif;
  --body:"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --r-shell:40px; --r-card:28px; --r-pill:999px;
}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{background:var(--desk)}
body{margin:0;background:var(--desk);color:var(--on-shell);font:15px/1.55 var(--body);-webkit-font-smoothing:antialiased;
  padding-block:28px 40px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
a{color:inherit}
img{max-width:100%}
:focus-visible{outline:3px solid #c9b6ff;outline-offset:3px;border-radius:12px}

/* The device */
.shell{position:relative;max-width:1180px;margin:0 auto;background:var(--shell);border-radius:var(--r-shell);
  padding:28px clamp(18px,4vw,48px) 48px;box-shadow:0 40px 80px -30px #2a1f3a66,0 12px 30px -12px #2a1f3a40}
.notch{position:absolute;top:0;left:50%;transform:translateX(-50%);background:var(--desk);padding:8px 10px 10px;
  border-radius:0 0 24px 24px;display:flex;gap:4px;z-index:2}
.notch::before,.notch::after{content:"";position:absolute;top:0;width:24px;height:24px}
.notch::before{left:-24px;background:radial-gradient(circle at 0 100%,transparent 23.5px,var(--desk) 24px)}
.notch::after{right:-24px;background:radial-gradient(circle at 100% 100%,transparent 23.5px,var(--desk) 24px)}
.seg{font:600 13px/1 var(--body);padding:10px 18px;border-radius:var(--r-pill);color:var(--card-ink-2);text-decoration:none;white-space:nowrap}
.seg.on{background:var(--shell);color:var(--on-shell)}
.seg:hover:not(.on){color:var(--card-ink)}
.live-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff7a7a;margin-right:8px;vertical-align:1px}
.live .live-dot{animation:pulse 1.2s ease-in-out infinite}
@keyframes pulse{50%{opacity:.25}}

.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:30px}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none}
.logo{font:800 30px/1 var(--display);letter-spacing:-.055em;color:var(--on-shell);display:inline-flex;align-items:baseline}
.logo i{font-style:normal;color:#ff9d8a;margin-left:.02em}
.top nav{display:flex;gap:22px;font-size:14px;color:var(--on-shell-2)}
.top nav a{text-decoration:none}.top nav a:hover{color:var(--on-shell)}

/* Hero */
.hero{text-align:center;padding:56px 0 8px}
.hero h1{font:600 clamp(34px,6.2vw,68px)/1.02 var(--display);letter-spacing:-.01em;text-transform:uppercase;margin:0 auto;max-width:13ch;text-wrap:balance}
.hero p{max-width:56ch;margin:20px auto 0;color:var(--on-shell-2);font-size:17px}
.summon{display:flex;gap:8px;max-width:620px;margin:32px auto 0;background:var(--panel);padding:8px;border-radius:var(--r-pill);border:1px solid var(--panel-line)}
.summon input{flex:1;min-width:0;background:transparent;border:0;color:var(--on-shell);font:500 17px var(--body);padding:0 18px}
.summon input::placeholder{color:var(--on-shell-2)}
.summon input:focus{outline:none}
.summon:focus-within{border-color:#8f7fb0}
.btn{appearance:none;border:0;cursor:pointer;font:600 15px/1 var(--body);border-radius:var(--r-pill);padding:16px 24px;
  background:var(--white);color:var(--card-ink);display:inline-flex;align-items:center;gap:10px;white-space:nowrap;transition:transform .15s ease,background .15s ease}
.btn:hover{background:#efe9f7}.btn:active{transform:scale(.98)}
.btn .ico{width:22px;height:22px;border-radius:50%;background:var(--shell);color:var(--white);display:grid;place-items:center}
.try{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:16px;color:var(--on-shell-2);font-size:13px;align-items:center}
.chip{appearance:none;border:1px solid var(--panel-line);background:transparent;color:var(--on-shell);font:500 13px var(--body);padding:7px 14px;border-radius:var(--r-pill);cursor:pointer}
.chip:hover{background:var(--panel)}
.flash{max-width:620px;margin:14px auto 0;color:#ffb3b3;font-size:14px}
.mode{display:inline-flex;gap:8px;align-items:center;margin-top:22px;padding:7px 14px;border-radius:var(--r-pill);background:#5b4a2a;color:#f6dfaa;font:500 12px/1.3 var(--body)}

/* Sections */
.sec{margin-top:64px}
.sec-head{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:20px;flex-wrap:wrap}
.sec h2{font:600 24px/1.1 var(--display);margin:0}
.sec-head .sub{color:var(--on-shell-2);font-size:14px}
.count{display:flex;align-items:baseline;gap:10px}
.count b{font:600 44px/1 var(--display);font-variant-numeric:tabular-nums}
.count span{color:var(--on-shell-2);font-size:14px;max-width:18ch;line-height:1.25}

/* Tinted cards with the signature corner notch */
.tcard{position:relative;display:block;text-decoration:none;color:var(--card-ink);transition:transform .2s ease}
a.tcard:hover{transform:translateY(-4px) rotate(-.4deg)}
.tcard-body{background:var(--lav);border-radius:var(--r-card);padding:16px;
  -webkit-mask:radial-gradient(circle 34px at calc(100% - 24px) 24px,#0000 33px,#000 34px);
          mask:radial-gradient(circle 34px at calc(100% - 24px) 24px,#0000 33px,#000 34px)}
.tcard.mint .tcard-body{background:var(--mint)}.tcard.sand .tcard-body{background:var(--sand)}.tcard.blush .tcard-body{background:var(--blush)}
.corner{position:absolute;top:0;right:0;width:48px;height:48px;border-radius:50%;background:var(--white);color:var(--card-ink);display:grid;place-items:center;box-shadow:0 6px 16px -6px #2a213140}
.corner.dark{background:var(--shell);color:var(--white)}
button.corner{border:0;cursor:pointer}
.who{display:flex;align-items:center;gap:10px;padding-right:56px;min-width:0}
.avatar{width:38px;height:38px;border-radius:50%;flex:none;object-fit:cover;background:var(--card-ink-2)}
.who div{min-width:0}
.who div b{display:block;font-weight:600;font-size:15px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who div span{display:block;color:var(--card-ink-2);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.inset{margin-top:14px;border-radius:20px;background:#2a21310d;padding:14px}
.rings{display:flex;gap:10px;justify-content:space-between}
.ring{position:relative;width:68px;height:68px;flex:none}
.ring svg{display:block;width:68px;height:68px;transform:rotate(-90deg)}
.ring .track{fill:none;stroke:#2a21311a;stroke-width:5}
.ring .fill{fill:none;stroke:var(--card-ink);stroke-width:5;stroke-linecap:round}
.ring .val{position:absolute;inset:0;display:grid;place-items:center;align-content:center;text-align:center}
.ring .val b{font:600 15px/1 var(--display);font-variant-numeric:tabular-nums}
.ring .val i{font:600 8.5px/1 var(--body);font-style:normal;letter-spacing:.04em;text-transform:uppercase;color:var(--card-ink-2);margin-top:4px}
.foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px}
.pill{display:inline-flex;align-items:center;gap:8px;border-radius:var(--r-pill);padding:9px 14px;font:600 13px/1 var(--body);background:var(--card-ink);color:var(--white);white-space:nowrap}
.pill.soft{background:#2a21311a;color:var(--card-ink)}
.pill i{width:8px;height:8px;border-radius:50%;background:currentColor;font-style:normal}
.pill.paid{background:var(--paid)}.pill.partial{background:var(--partial)}.pill.default{background:var(--default)}
.when{font-size:12px;color:var(--card-ink-2);font-variant-numeric:tabular-nums}
.feed{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}
.empty{background:var(--panel);border-radius:var(--r-card);padding:28px;color:var(--on-shell-2);text-align:center}

/* How it works */
.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.step{background:var(--panel);border-radius:24px;padding:20px;border:1px solid var(--panel-line)}
.step .n{width:32px;height:32px;border-radius:50%;background:var(--on-shell);color:var(--shell);display:grid;place-items:center;font:600 13px/1 var(--display)}
.step h3{font:600 15px/1.25 var(--display);margin:16px 0 6px}
.step p{margin:0;color:var(--on-shell-2);font-size:14px}

/* Trial page */
.case{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:28px;margin-top:36px;align-items:start}
.case-side{position:sticky;top:20px;display:grid;gap:14px}
.statusbar{display:flex;align-items:center;gap:10px;color:var(--on-shell-2);font-size:14px;min-height:22px}
.dcard .who{padding-right:56px}
.dcard .verdict{font:600 34px/1 var(--display);margin:6px 0 2px;text-transform:uppercase}
.dcard .verdict.paid{color:var(--paid)}.dcard .verdict.partial{color:var(--partial)}.dcard .verdict.default{color:var(--default)}
.dcard .meta{color:var(--card-ink-2);font-size:13px}
.dcard .pending{font:600 20px/1.2 var(--display);color:var(--card-ink-2)}
.side-note{color:var(--on-shell-2);font-size:12.5px;padding:0 6px}
.table{background:var(--panel);border-radius:var(--r-card);overflow:hidden;border:1px solid var(--panel-line)}
.row{display:grid;grid-template-columns:52px 170px minmax(0,1fr);gap:14px;padding:14px 18px;border-top:1px solid var(--panel-line);align-items:start}
.row:first-child{border-top:0}
.row .id{font:600 12px/1 var(--display);background:var(--on-shell);color:var(--shell);border-radius:var(--r-pill);padding:6px 0;text-align:center}
.row .t{font-weight:600}
.row .s{color:var(--on-shell-2);overflow-wrap:anywhere}
.bench{display:grid;grid-template-columns:1fr;gap:16px}
.rounds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0}
.rounds .waiting{grid-column:1/-1}
.judge-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding-right:56px}
.judge-head .model{margin-top:0}
.mono{width:38px;height:38px;border-radius:50%;background:var(--card-ink);color:var(--white);display:grid;place-items:center;font:600 15px/1 var(--display);flex:none}
.model{display:inline-block;margin-top:10px;font-size:11.5px;color:var(--card-ink-2);background:#2a21310f;border-radius:var(--r-pill);padding:4px 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.round{padding:0 16px;border-left:1px solid #2a21311a;animation:arrive .35s ease-out both;min-width:0}
.round:first-of-type{border-left:0;padding-left:0}
.round:last-child{padding-right:0}
.round .lab{display:flex;align-items:center;justify-content:space-between;gap:8px;font:600 10.5px/1 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--card-ink-2);margin-bottom:8px}
.round p{margin:0;font-size:14px}
.pos{display:inline-flex;align-items:center;gap:6px;font:600 11px/1 var(--body);letter-spacing:.06em;text-transform:uppercase;padding:5px 9px;border-radius:var(--r-pill);color:var(--white)}
.pos.paid{background:var(--paid)}.pos.partial{background:var(--partial)}.pos.default{background:var(--default)}
.cites{margin-top:8px;display:flex;gap:6px;flex-wrap:wrap}
.cites span{font:600 11px/1 var(--display);padding:4px 7px;border-radius:8px;background:#2a21311a}
.cites .struck{text-decoration:line-through;color:var(--default);background:#b0393a1a}
.waiting{color:var(--card-ink-2);font-size:14px;display:flex;align-items:center;gap:10px}
.dots{display:inline-flex;gap:4px}.dots i{width:5px;height:5px;border-radius:50%;background:currentColor;animation:blink 1.2s infinite both}
.dots i:nth-child(2){animation-delay:.2s}.dots i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,80%,100%{opacity:.2}40%{opacity:1}}
.tag{font:600 10px/1 var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--partial);background:#9a6a1418;padding:4px 7px;border-radius:var(--r-pill)}
.ruling{background:var(--white);color:var(--card-ink);border-radius:var(--r-card);padding:24px;animation:arrive .35s ease-out both}
.ruling .big{font:600 clamp(30px,4vw,44px)/1 var(--display);text-transform:uppercase;margin:6px 0 14px}
.ruling .big.paid{color:var(--paid)}.ruling .big.partial{color:var(--partial)}.ruling .big.default{color:var(--default)}
.ruling p{margin:0 0 10px;max-width:68ch}
.tally{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
.override{margin-top:12px;padding:12px 14px;border-radius:16px;background:#b0393a12;color:var(--default);font-size:14px}
.eyebrow{font:600 11px/1 var(--body);letter-spacing:.14em;text-transform:uppercase;color:var(--card-ink-2)}
.procl .tcard-body{padding:28px}
.procl .headline{font:600 clamp(26px,3.6vw,40px)/1.05 var(--display);text-transform:uppercase;margin:10px 0 16px;padding-right:56px;text-wrap:balance}
.procl .text{font-size:18px;line-height:1.6;max-width:62ch;margin:0}
.procl .cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:22px}
.procl .col{background:#2a21310d;border-radius:20px;padding:16px 18px}
.procl ul{margin:10px 0 0;padding-left:18px;display:grid;gap:8px}
.procl .sig{margin-top:18px;font:600 13px var(--display);color:var(--card-ink-2)}
.error{color:#ffb3b3;font-size:14px;margin:6px 0}
.skeleton{background:var(--panel);border-radius:var(--r-card);padding:28px;display:flex;align-items:center;gap:14px;color:var(--on-shell-2);border:1px solid var(--panel-line)}
@keyframes arrive{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}

/* Utility */
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.inline{display:contents}
.stack{display:grid;gap:14px}
.stack-sm{display:grid;gap:10px}
.grow{flex:1;min-width:0}
.muted{color:var(--card-ink-2);margin:0}
.muted.on-dark,.on-dark{color:var(--on-shell-2)}
.small{font-size:12.5px}
.ink{color:var(--card-ink)}
.kicker{font:600 11px/1 var(--body);letter-spacing:.16em;text-transform:uppercase;color:var(--on-shell-2);margin-bottom:12px}
.h-xl{font:600 clamp(30px,4.6vw,48px)/1.05 var(--display);margin:0;letter-spacing:-.01em;text-wrap:balance}
.h-lg{font:600 clamp(24px,3.2vw,34px)/1.1 var(--display);margin:0;text-wrap:balance}
.lede{color:var(--on-shell-2);font-size:17px;max-width:56ch;margin:12px 0 0}
.fineprint{color:var(--on-shell-2);font-size:12.5px;margin:14px 0 0}
.ok{background:#2f7a5233;color:#c8f0d8;border-radius:16px;padding:12px 16px;margin:16px 0 0}
.devnote{background:#5b4a2a;color:#f6dfaa;border-radius:16px;padding:12px 16px;font-size:13px;overflow-wrap:anywhere;margin:0}
.backlink{display:inline-block;color:var(--on-shell-2);text-decoration:none;font-size:14px;margin-top:24px}
.backlink:hover{color:var(--on-shell)}
.case-main{display:grid;gap:40px;min-width:0}

/* Nav */
.top nav{align-items:center}
.navpill{background:var(--on-shell);color:var(--shell)!important;padding:9px 16px;border-radius:var(--r-pill);font-weight:600}
.linkbtn{appearance:none;background:none;border:0;color:var(--on-shell-2);font:inherit;cursor:pointer;padding:0}
.linkbtn:hover{color:var(--on-shell)}

/* Buttons */
.btn.dark{background:var(--shell);color:var(--white)}
.btn.dark:hover{background:#4d3f5c}
.btn.small{padding:11px 16px;font-size:13.5px}
.btn.ghost{background:transparent;color:var(--card-ink);box-shadow:inset 0 0 0 1.5px #2a213140}
.btn.ghost:hover{background:#2a21310d}
.btn-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.btn-row form{margin:0}
.mini{appearance:none;border:0;cursor:pointer;background:var(--shell);color:var(--white);font:600 12px/1 var(--body);padding:8px 12px;border-radius:var(--r-pill)}
.panel .mini{background:var(--on-shell);color:var(--shell)}
.iconbtn{appearance:none;border:0;background:transparent;color:var(--on-shell-2);font-size:20px;line-height:1;cursor:pointer;width:30px;height:30px;border-radius:50%}
.iconbtn:hover{background:var(--panel-line);color:var(--on-shell)}
.mini-link{font-weight:600;font-size:13px}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}

/* Landing: your town */
.split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:36px;align-items:center}
.ticks{list-style:none;padding:0;margin:22px 0 0;display:grid;gap:14px}
.ticks li{position:relative;padding-left:30px;color:var(--on-shell-2)}
.ticks li b{color:var(--on-shell);font-weight:600}
.ticks li::before{content:"";position:absolute;left:0;top:4px;width:18px;height:18px;border-radius:50%;background:var(--on-shell) radial-gradient(circle,var(--shell) 3px,transparent 3.5px)}
.signup .tcard-body{padding:26px;display:grid;gap:14px}
.big-line{font:600 26px/1.15 var(--display)}
.big-line b{background:var(--shell);color:var(--white);padding:2px 10px;border-radius:10px;font-weight:600}
.line{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#2a21310f;border-radius:16px;padding:10px 10px 10px 16px;font:600 18px/1 var(--display);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.panel .line{background:var(--shell);color:var(--on-shell)}
.signup .btn{justify-self:start}

/* Forms */
.narrow{max-width:620px;margin:48px auto 0;display:grid;gap:22px}
.panel{background:var(--panel);border:1px solid var(--panel-line);border-radius:var(--r-card);padding:22px;min-width:0}
.field{display:grid;gap:7px}
.field span{font-size:13px;font-weight:500;color:var(--on-shell-2)}
.field.light span{color:var(--card-ink-2)}
.field input,.field select,.field textarea,.inline-form input{width:100%;font:500 15px var(--body);color:var(--on-shell);background:var(--shell);border:1px solid var(--panel-line);border-radius:14px;padding:12px 14px}
.field.light input,.field.light select{background:#ffffffb3;color:var(--card-ink);border-color:#2a21311f}
.field textarea{resize:vertical;min-height:84px}
.field input:focus,.field select:focus,.field textarea:focus,.inline-form input:focus{outline:2px solid #c9b6ff;outline-offset:1px}
.field input[type=file]{padding:9px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.seg-input{display:flex;gap:4px;border:0;margin:0;padding:4px;background:#2a21310f;border-radius:var(--r-pill)}
.seg-input label{flex:1;position:relative}
.seg-input input{position:absolute;opacity:0;inset:0;cursor:pointer;margin:0}
.seg-input span{display:block;text-align:center;font:600 13px/1 var(--body);padding:11px 8px;border-radius:var(--r-pill);color:var(--card-ink-2)}
.seg-input input:checked+span{background:var(--shell);color:var(--white)}
.seg-input input:focus-visible+span{outline:3px solid #8f7fb0;outline-offset:2px}
.check{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;color:var(--card-ink)}
.check input{margin-top:3px;accent-color:var(--shell)}
.inline-form{display:flex;gap:8px;align-items:center;margin-top:14px;flex-wrap:wrap}
.inline-form input{flex:1;min-width:160px;width:auto}
.inline-form.wide label{flex-basis:100%}
.new-promise .tcard-body{padding:20px;-webkit-mask:none;mask:none}
.btn{text-decoration:none}
.promises{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:18px;align-items:start}
.promise-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:18px}
.promise-grid .empty{grid-column:1/-1}
.new-promise{position:sticky;top:20px}

/* Town */
.town-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;margin-top:40px}
.stats{display:flex;gap:10px}
.stats div{background:var(--panel);border:1px solid var(--panel-line);border-radius:22px;padding:14px 18px;min-width:108px}
.stats b{display:block;font:600 30px/1 var(--display);font-variant-numeric:tabular-nums}
.stats span{font-size:12.5px;color:var(--on-shell-2)}
.two-col{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}
.list{list-style:none;margin:14px 0 0;padding:0;display:grid}
.list li{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--panel-line)}
.list li:first-child{border-top:0}
.list li b{display:block;font-weight:600}
.list li span{color:var(--on-shell-2);font-size:13px}
.list li span b{display:inline;color:var(--on-shell)}
.empty-row{color:var(--on-shell-2);font-size:14px}
.mono.sm{width:32px;height:32px;font-size:13px;background:var(--on-shell);color:var(--shell)}
.msgs .msg{display:block;white-space:pre-line;color:var(--on-shell);font-size:14px;line-height:1.5;max-height:9.5em;overflow:hidden}
.msgs .meta-line{display:block;margin-top:4px;font-size:12px}
.line-hint{margin-top:18px;display:grid;gap:8px}
.pill.small{padding:6px 10px;font-size:11.5px}
.pill.soft i{background:var(--card-ink-2)}
.table .pill.soft{background:var(--on-shell-2);color:var(--shell)}
.row.link{text-decoration:none;color:inherit;grid-template-columns:110px minmax(0,220px) minmax(0,1fr);align-items:center}
.row.link:hover{background:#ffffff0a}
.row:has(> .pill){grid-template-columns:110px 120px minmax(0,1fr);align-items:center}

/* Promise page */
.promise-head{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;margin-top:16px;align-items:start}
.promise-head > .panel{align-content:start}
.promise-head .tcard-body{padding:24px;display:grid;gap:16px;-webkit-mask:none;mask:none}
.promise-head .h-lg{padding-right:56px}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0}
.facts div{background:#2a21310d;border-radius:14px;padding:10px 12px}
.facts dt{font-size:11.5px;color:var(--card-ink-2);text-transform:uppercase;letter-spacing:.08em}
.facts dd{margin:3px 0 0;font-weight:600;color:var(--card-ink);overflow-wrap:anywhere}
.table.scroll{overflow-x:auto}
.ledger{width:100%;border-collapse:collapse;font-size:14px;min-width:640px}
.ledger th{text-align:left;font:600 11px/1 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--on-shell-2);padding:14px 16px}
.ledger td{padding:12px 16px;border-top:1px solid var(--panel-line);vertical-align:middle}
.ledger .num{font-variant-numeric:tabular-nums;text-align:right}
.ledger th:nth-child(2),.ledger th:nth-child(3),.ledger th:nth-child(5){text-align:right}

/* Trial page additions */
.verdict-slot{margin-top:16px}
.who.nopad{padding-right:0}
.corner.initial{font:600 15px/1 var(--display)}
.sentence{margin-top:16px;background:#2a21310a;border-radius:18px;padding:14px 16px}
.sentence ul{margin:8px 0 0;padding-left:18px;display:grid;gap:6px;font-size:14px}
.audio-slot:empty{display:none}
.audio-slot{margin-top:16px}
.audio-slot audio{width:100%;max-width:420px}
.rings.single{justify-content:center}

footer.fine{max-width:1180px;margin:22px auto 0;color:#5d506b;font-size:13px;text-align:center}

@media (max-width:1000px){.case{grid-template-columns:1fr}.case-side{position:static;order:-1}.split,.two-col,.promise-head,.promises{grid-template-columns:1fr}.new-promise{position:static}.steps{grid-template-columns:1fr 1fr}}
@media (max-width:640px){
  body{padding-block:16px 28px}
  .shell{border-radius:28px;padding-bottom:32px}
  .top nav{display:none}
  .summon{flex-direction:column;border-radius:24px}.summon input{padding:12px 14px}.summon .btn{justify-content:center}
  .steps{grid-template-columns:1fr}
  .row2{grid-template-columns:1fr}.stats{width:100%}.stats div{flex:1;min-width:0}.town-head{margin-top:28px}
  .row:has(> .pill),.row.link{grid-template-columns:1fr}.facts{grid-template-columns:1fr}
  .row{grid-template-columns:44px minmax(0,1fr)}.row .s{grid-column:2}
  .procl .cols{grid-template-columns:1fr}
  .rounds{grid-template-columns:1fr}.round{padding:12px 0 0;border-left:0;border-top:1px solid #2a21311a;margin-top:12px}.round:first-of-type{border-top:0;margin-top:0;padding-top:0}
  .seg{padding:9px 13px;font-size:12px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

export const ICON_ARROW = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>`;
export const ICON_GAVEL = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10"/><path d="m16 16 6-6M8 8l6-6M9 7l8 8M21 11l-8-8"/></svg>`;
export const ICON_LINK = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>`;

export function ring(value: number, target: number, label: string): string {
  const r = 26, c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(1, value / target) : 0;
  const shown = value >= 10000 ? `${Math.round(value / 1000)}k` : value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
  return `<div class="ring" role="img" aria-label="${esc(`${value} ${label} of ${target} required`)}">
    <svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="${r}"/>${pct > 0 ? `<circle class="fill" cx="32" cy="32" r="${r}" stroke-dasharray="${(pct * c).toFixed(1)} ${c.toFixed(1)}"/>` : ""}</svg>
    <div class="val"><b>${esc(shown)}</b><i>${esc(label)}</i></div></div>`;
}

function rings(d: Dossier): string {
  const m = d.metrics, t = d.terms;
  return `<div class="rings">${ring(m.activeDays, t.minActiveDays, "days")}${ring(m.qualifyingLines, t.minQualifyingLines, "lines")}${ring(m.commits, 7, "commits")}</div>`;
}

export const avatar = (url: string | undefined, alt = "") =>
  url ? `<img class="avatar" src="${esc(url)}${url.includes("?") ? "&" : "?"}s=96" alt="${esc(alt)}" loading="lazy" width="38" height="38">` : `<span class="avatar" aria-hidden="true"></span>`;

export function layout(title: string, notch: string, body: string, user?: { name: string } | null): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="Dennis is the town crier of the Debtors' Court. Make a promise; three AI judges check every night whether you kept it, and Dennis tells your friends.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Unbounded:wght@500;600;700;800&display=swap">
<style>${CSS}</style></head><body>
<div class="shell">
  <div class="notch">${notch}</div>
  <header class="top">
    <a class="brand" href="/" aria-label="Dennis, home"><span class="logo" aria-hidden="true">dennis<i>.</i></span></a>
    <nav aria-label="Main">${user
      ? `<a href="/town">Your town</a><form method="post" action="/signout" class="inline"><button class="linkbtn" type="submit">Sign out</button></form>`
      : `<a href="/#how">How it works</a><a class="navpill" href="/signin">Sign in</a>`}</nav>
  </header>
  ${body}
</div>
<footer class="fine">Dennis runs on Fly.io Sprites. Every ruling is checked by code against the evidence before it is announced.</footer>
</body></html>`;
}

export function modeChip(): string {
  if (config.mode === "standin") return `<div class="mode">Demo mode: judges read from a script built on real GitHub evidence</div>`;
  return "";
}

export function ago(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function landing(error?: string, user?: { name: string } | null): string {
  const notch = `<a class="seg on" href="/#summon">Open court</a><a class="seg" href="${user ? "/town" : "/signin"}">${user ? "Your town" : "Your town"}</a>`;
  const examples = ["torvalds", "sindresorhus", "gaearon"];
  const line = config.dennisLine;
  return layout("Dennis", notch, `
  <section class="hero" id="summon">
    <h1>Did they do the work?</h1>
    <p>Name any GitHub user. Three AI judges argue over their last seven days, the Chief Justice rules, and Dennis announces the verdict.</p>
    <form class="summon" method="post" action="/trial">
      <label for="who" class="sr">GitHub username, or username/repo</label>
      <input id="who" name="who" placeholder="GitHub username" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="140">
      <button class="btn" type="submit"><span class="ico">${ICON_GAVEL}</span>Put on trial</button>
    </form>
    ${error ? `<p class="flash" role="alert">${esc(error)}</p>` : ""}
    <div class="try"><span>Try</span>${examples.map((e) => `<form method="post" action="/trial" class="inline"><input type="hidden" name="who" value="${esc(e)}"><button class="chip" type="submit">${esc(e)}</button></form>`).join("")}</div>
    <p class="fineprint">Open-court trials are unlisted. Only people with the link can see them.</p>
    ${modeChip()}
  </section>

  <section class="sec split" id="town">
    <div class="split-copy">
      <div class="kicker">Your own town</div>
      <h2 class="h-lg">Make a promise. Dennis holds you to it.</h2>
      <ul class="ticks">
        <li><b>Promise anything that leaves evidence.</b> Code you push to GitHub, or a photo or note you text to Dennis: the gym, pages read, a chapter written.</li>
        <li><b>Your work is the collateral.</b> A copy sits in a vault on its own Fly.io Sprite. Pay up and the day is checkpointed. Miss it and the day is repossessed.</li>
        <li><b>Miss a day, owe more.</b> Unpaid work carries over with 20% interest, capped so it never becomes hopeless.</li>
        <li><b>Only people you invite hear about it.</b> Your town is private. Friends join by texting Dennis a code, and can leave any time.</li>
      </ul>
    </div>
    <div class="tcard sand signup">
      <div class="tcard-body">
        <div class="eyebrow">Start by text</div>
        <div class="big-line">Text <b>LOGIN</b> to Dennis</div>
        ${line ? `<div class="line"><span id="line">${esc(line)}</span><button class="mini" type="button" data-copy="${esc(line)}">Copy</button></div>` : `<p class="muted">Dennis's iMessage number appears here once the line is connected.</p>`}
        <p class="muted">He replies with a link to your town. No password, and your number is never shown to anyone.</p>
        <div class="btn-row">
          <a class="btn dark" href="${user ? "/town" : "/signin"}">${user ? "Open your town" : "Sign in"}</a>
          ${!user && config.demoControls ? `<form method="post" action="/demo" class="inline"><button class="btn ghost" type="submit">Try a demo town</button></form>` : ""}
        </div>
      </div>
      <span class="corner dark" aria-hidden="true">${ICON_ARROW}</span>
    </div>
  </section>

  <section class="sec" id="how">
    <div class="sec-head"><h2>How Dennis works</h2><span class="sub">Every night, for every promise</span></div>
    <div class="steps">
      <div class="step"><span class="n">1</span><h3>The bailiff gathers evidence</h3><p>Commits from GitHub, or the photos and notes you texted in. Photos are described by the clerk. Lockfiles, merges and whitespace don't count.</p></div>
      <div class="step"><span class="n">2</span><h3>Three judges argue</h3><p>Hale is strict, Mercy is kind, Ledger trusts only numbers. Each runs on a different AI model and answers the others.</p></div>
      <div class="step"><span class="n">3</span><h3>Code carries out the sentence</h3><p>The ruling is checked against the evidence. Then the vault is checkpointed or restored, and interest is added.</p></div>
      <div class="step"><span class="n">4</span><h3>Dennis tells your town</h3><p>A proclamation, a roast and real advice, by iMessage to you and the friends who opted in. Text back an excuse and the bench will hear it.</p></div>
    </div>
  </section>
  <script>${COPY_JS}</script>`, user);
}

export const COPY_JS = `document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copy]"); if (!b) return;
  const v = b.getAttribute("data-copy"), done = () => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1600); };
  if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, () => {}); });`;


