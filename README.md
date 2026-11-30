<p align="center"><img src="media/logo-dark.png" alt="dennis." width="460"></p>

# Dennis

Make your Uncle Dennis a promise. Run three times this week, read 20 pages a night, ship the landing page. Send him proof as you go. At 10 PM (or whatever hour you pick) his family sits down and argues over whether you kept your word, Dennis makes the call, and he sends you a text and a voice note with the verdict, some teasing and one piece of advice for tomorrow.

Built for Fly.io Hacksgiving 2026. Dennis lives on a Fly.io Sprite, and every promise gets a Sprite of its own.

**Live:** https://dennis-b54qp.sprites.app

> **Judges, start here.** No sign-up, no phone, about two minutes.
> 1. Open [the site](https://dennis-b54qp.sprites.app) and press **See a real night**. That's a real night: the receipts, the family arguing in three rounds, Dennis's call and his voice note.
> 2. Go back and press **Try it without a phone**. Make a promise, say "Read 20 pages", then send a note with **Submit proof**.
> 3. Press **Check now**. In about 20 seconds the family has argued it out and Dennis's text and voice note are on your page.

[![Watch the 68-second demo](media/demo-poster.jpg)](https://drive.google.com/file/d/1JYKjx7mZRcSdllIUhMzpZBoWQvdbl4wT/view?usp=sharing)

[Watch the demo (68 seconds)](https://drive.google.com/file/d/1JYKjx7mZRcSdllIUhMzpZBoWQvdbl4wT/view?usp=sharing) · [download the MP4](media/dennis-demo.mp4)

---

## Contents

- [Try it](#try-it)
- [What you can promise](#what-you-can-promise)
- [The family](#the-family)
- [What happens at 10 PM](#what-happens-at-10-pm)
- [Why it needs a Sprite](#why-it-needs-a-sprite)
- [How it's built](#how-its-built)
- [Where things are in the code](#where-things-are-in-the-code)
- [Running it yourself](#running-it-yourself)
- [What we measured](#what-we-measured)
- [What's been tested](#whats-been-tested)

---

## Try it

You have three ways in, depending on how much time you have.

1. **See a real night (under a minute).** On the home page, press "See a real night". It replays an actual night: the receipts, the family arguing, Dennis's call and his voice note.
2. **Make a promise in your browser (2 minutes).** Press "Try it without a phone". You get a private page that works like the real thing. Dennis's texts show up on the page instead of your phone, and the vault is pretend, so visitors can't use up the account's Sprites.
3. **Message him on Telegram.** Open Dennis's bot (the sign-in page links to it) and press Start. He sends back a link to your page. From then on you can send proof, check what you owe and argue your excuses right in the chat. Anyone with Telegram can do this.
4. **Text him on iMessage.** First put your number on his guest list from the sign-in page. Photon's free plan shares a pool of numbers and gives each person one of them, so the page then shows the number you should text `LOGIN` to.

> **Judges, about iMessage:** Dennis's iMessage line runs on Photon's free plan, and that plan only lets the line talk to **10 phone numbers**. People add themselves from the sign-in page until all 10 places are taken. If it says the list is full, that's the free-plan limit, not a bug. Telegram has no limit, and the browser version works the same way.

There's also a shortcut for code: type any public GitHub username on the home page and the family argues about that person's last seven days of commits.

## What you can promise

Anything you can prove. If it's code, Dennis reads your commits himself. For everything else you text him a photo or a note, and he counts it.

| You promise | You send |
|---|---|
| Ship 100 lines a day | Nothing, he reads your commits |
| Gym four times a week | A gym photo |
| Read 20 pages a night | A photo of the page |
| Write 500 words of my thesis | Your word count |
| Practice guitar for 30 minutes | A note or a photo |
| Apply to two jobs a day | A screenshot |

Each photo gets a short plain description from Claude, so the family can talk about what's actually in it.

## The family

Four people, and they don't agree on much. That's the point. If one model judged you it would agree with itself; three people with different temperaments argue, answer each other by name and sometimes change their minds.

| Who | How they see it | Model |
|---|---|---|
| Aunt Hale | Strict. Assumes you're stalling until the proof says otherwise. | Claude Haiku |
| Grandma Mercy | Soft. Looks for honest effort and real reasons. | Claude Haiku |
| Cousin Tim | Only trusts numbers. | Claude Haiku |
| Uncle Dennis | Listens to all three, makes the call and writes to you. | Claude Sonnet makes the call, GPT-5.6 Sol writes the message (Claude Sonnet steps in if GPT is down) |

The family started on free models from three different labs through OpenRouter. The companies hosting those free models kept turning requests away when they got busy, and one reply took 39 seconds. On Haiku a whole night costs about a cent and Dennis texts you about 20 seconds after it starts. Each person is still two settings (`JUDGE_HALE_PROVIDER`, `JUDGE_HALE_MODEL`), so you can put anyone on another model.

## What happens at 10 PM

<p align="center"><img src="media/diagrams/night.png" alt="One night: proof during the day, the family argues at 10 PM, Dennis makes the call, code checks it, the vault is saved or rolled back, and Dennis sends a text and voice note" width="520"></p>

Step by step:

Before any of it, about three hours before the check, Dennis texts once if you're behind ("Gym. I need 2 proofs today and my phone's been quiet. You've got 3 hours."). If you've already sent everything, he stays quiet. It's written from your own numbers, no model involved.

1. **Receipts.** Dennis gathers what you sent that day, or your commits for a code promise, and numbers each one. For code, lockfiles, build output, merge commits and whitespace-only changes don't count.
2. **The argument.** Three rounds: a first take, a comeback aimed at whoever they disagree with, and a final say.
3. **The call.** Dennis picks one of three: kept it, not quite, or you owe me. "Not quite" means you did some of it but not all, like 1 photo when you promised 2. What you did counts, and only the part you missed carries over to tomorrow.
4. **The check.** Code, not a model, checks the call. A family member who cites a receipt that doesn't exist gets that line thrown out. If the call doesn't match the numbers (say, "kept it" with zero receipts), it's corrected on the page with the reason shown.
5. **The vault.** A kept day becomes a checkpoint on your vault Sprite. A missed day rolls the vault back to the last good checkpoint, and what you skipped carries over with 20% extra, capped at three times the daily amount.
6. **The message.** Dennis texts you how it went, teases the work (never you), and gives you one thing to try tomorrow, with a voice note. He ends with one odd saying of his own, read slowly ("When the kettle borrows slippers, even the goat waits for rain."), and a pep talk. Friends you invited get a short version.
7. **Excuses.** Reply with one and the family hears it. They see your past excuses (from Pinecone) and a quick web fact-check (from Apify). If they buy it, the day costs nothing extra. You get one a week.

<p align="center"><img src="media/diagrams/vault.png" alt="The vault: collateral locked, then each day is saved with a checkpoint or rolled back to the last good day" width="720"></p>

## Why it needs a Sprite

Dennis only works if breaking a promise costs you something real. Sprites are what make that true.

- **Your work is the stake, and it lives on its own Sprite.** Every promise gets a vault Sprite with your proof (or a copy of your repo) inside. When you keep your word, Dennis takes a Sprites checkpoint and the day is saved. When you don't, he restores the last good checkpoint and that day is gone from the vault. Without checkpoints, "you owe me" would just be a red number in a database. See [src/loans/vault.ts](src/loans/vault.ts).
- **Rolling you back can't hurt Dennis.** The vaults are separate Sprites, so restoring one never touches Dennis's own records: your nights, his messages, the arguments. That's also why one Sprite per promise beats one big machine.
- **No keys on the box.** The family reads your photos and your commits, so the box sees personal stuff. The AI models, the voice, GitHub, Pinecone and Apify all go through Sprites connectors, and Fly attaches each key on the way out, so none of those keys are on the disk. The only secrets on the box are the iMessage and Telegram ones, which can't use a connector and sit in the Sprite's private settings file. See [src/lib/connectors.ts](src/lib/connectors.ts).
- **He has to be awake at 10 PM.** A Sprite pauses when it's idle, and a paused Sprite would sleep through the night it's supposed to judge. Dennis holds a Sprites task open and renews it every minute, so the clock keeps running. See `stayAwake` in [src/server.ts](src/server.ts).
- **He remembers.** Promises, every night's argument and every message live in SQLite on the Sprite's own disk, so they survive pauses, restarts and deploys.

## How it's built

<p align="center"><img src="media/diagrams/architecture.png" alt="How it's built: phone and browser reach the Node server on Dennis's Sprite, which manages one vault Sprite per promise and reaches Anthropic, Fish Audio, GitHub, Pinecone and Apify through Sprites connectors" width="100%"></p>

A few things worth knowing:

- **No API keys on the Sprite.** Every outside service goes through a Sprites connector: the server calls `https://api.sprites.dev/v1/gateway/<service>/...`, Fly recognises which Sprite is calling and attaches the stored key. The two exceptions are Photon (iMessage) and Telegram. Photon uses its own SDK, and Telegram puts its bot token in the URL, so neither fits a connector. Both secrets live in the Sprite's private service settings, never in the code.
- **One Sprite per promise.** Your proof and work are copied into a vault Sprite of its own. Saving a day is a Sprites checkpoint and taking it back is a restore. Because the vault is separate, rolling it back never touches Dennis's own records.
- **Staying awake.** Sprites pause when idle, which would stop the 10 PM clock. The server holds a Sprites task open and renews it every minute, and a GitHub Action pings the site every five minutes as a backup.
- **Live nights.** The case page streams each line of the argument as it arrives, using server-sent events.
- **Sounding like a person.** Every model gets the same house style, built from Wikipedia's ["Signs of AI writing"](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) checklist: plain words, contractions, no courtroom or old-fashioned language, no em dashes. Then [src/lib/humanize.ts](src/lib/humanize.ts) cleans every reply before anyone reads or hears it. It straightens curly quotes, turns em dashes into commas, drops openers like "Moreover," and swaps phrases like "serves as" and "delve into" for plain ones.
- **When a model fails.** It's retried once. If it fails again, that line comes from a script and the page labels it "demo". Nothing scripted is ever shown as real.

### Services

| Service | What it does | How it's reached |
|---|---|---|
| Fly.io Sprites | Runs Dennis. Holds each promise's vault, with checkpoints and restores. | Sprites API |
| Anthropic | The family (Haiku), Dennis's call (Sonnet), photo descriptions | Sprites connector |
| Fish Audio | Dennis's voice note every night | Sprites Custom API connector |
| GitHub | Commits for code promises, and "done for you" draft pull requests | Sprites connector |
| Pinecone | Remembers your past excuses | Sprites connector |
| Apify | Fact-checks excuses with a web search | Sprites connector |
| OpenRouter | Dennis's message (GPT-5.6 Sol), and ready to move anyone else onto another lab's model | Sprites connector |
| Photon | Dennis's iMessage number, and the guest list people add themselves to | Project ID and secret |
| Telegram | Dennis's Telegram bot, open to anyone | Bot token |

### Privacy

Your page is private. Your nights open only for you or for someone you send the share link to. Friends join only by texting Dennis a code you give them, and leave by texting `STOP`. Phone numbers never appear on shared pages. There are no passwords: sign-in links come by iMessage, work once and expire after 20 minutes.

### What you can text Dennis

| Text | What happens |
|---|---|
| `LOGIN` (or Start on Telegram) | He sends a sign-in link. Your first message sets you up. |
| `STATUS` | He tells you what you owe today. |
| A photo, or `DONE <what you did>` | Counts as proof for today. |
| `EXCUSE <why>`, or any reply after a bad day | The family hears your excuse. |
| `JOIN <code>` | You start getting updates about a friend. |
| `STOP` | Stops all updates about other people. |
| `CALL ME <name>` | Sets the name Dennis uses for you. |

## Where things are in the code

Dennis started life as a courtroom ("the debtors' court"), and some file and variable names still use those words. Here's what they mean now.

| In the code | What it is |
|---|---|
| judge, `hale` / `mercy` / `ledger` | Aunt Hale, Grandma Mercy, Cousin Tim |
| chief justice, ruling | Uncle Dennis making the call |
| crier, proclamation | Dennis's message to you |
| bailiff, dossier, exhibit | Gathering the receipts and numbering them E1, E2... |
| trial, session, case | One night |
| hearing | An excuse being heard |
| loan, debtor | A promise, and the person who made it |
| paid / partial / default | Kept it / not quite / you owe me |
| repossess | Roll the vault back |
| hired pen | "Done for you" draft pull requests |

```
src/
  server.ts            Routes, sign-in, the live stream, the keep-awake hold
  config.ts            Settings from the environment
  court/               One night, start to finish
    bailiff.ts           Collects and numbers the receipts (no AI here)
    judges.ts            The family: who they are and the house style
    trial.ts             The three rounds and Dennis's call
    guardrails.ts        Code checks on every vote and call
    crier.ts             Dennis's message to you
    hearing.ts           Excuses
  loans/               Promises
    promises.ts          Promises, the daily ledger, the 10 PM clock
    terms.ts             The arithmetic: credit, 20% extra, the cap
    vault.ts             Vault Sprites: checkpoint and roll back
    pen.ts               "Done for you" pull requests
  messaging/           iMessage (Photon), the guest list, Telegram, and the text commands
  services/extras.ts   Voice notes, photo descriptions, fact-checks, excuse memory
  lib/                 Connectors, database, model calls, humanize, timezones
  web/                 The pages: home, your page, a promise, a night
test/                  20 tests
scripts/               Sprite setup, and an offline mode with iMessage switched off
media/                 The demo video
```

## Running it yourself

On your own computer, with no keys at all, the family reads from a script and the page says so.

```powershell
npm install
```
```powershell
npm run dev
```

To try sign-in and promises safely, run it with iMessage switched off:

```powershell
npx tsx scripts/offline.ts
```

On a Sprite:

1. Create the Sprite and open a console on it.
   ```powershell
   sprite create dennis
   ```
   ```powershell
   sprite console -s dennis
   ```
2. Inside the Sprite, run `scripts/setup-sprite.sh <your repo URL>`. The first run creates `~/dennis.env`. Fill it in (see [.env.example](.env.example)) and run the script again.
3. Make the site public.
   ```powershell
   sprite config update -s dennis --url-auth public
   ```
4. In the Fly.io dashboard, under Sprites, then Connectors, connect Anthropic and give the Sprite access. GitHub, Pinecone, Apify, OpenRouter and a Custom API connector named `fishaudio` are optional. Anything missing falls back to a script, labelled "demo".

Run the tests with:

```powershell
npm test
```

They cover the receipt checks, the commit measurements, the 20% arithmetic, timezone day boundaries, text commands, a full scripted night, the cleanup of Dennis's message, demo pages and the writing filter.

## What we measured

Counted on the live Sprite on 30 Nov 2026 at 01:27 UTC, covering every night since the database was last reset on 28 Nov. Anyone with access can re-run the count with `node scripts/measure.mjs`. It only reads.

| | |
|---|---|
| Nights Dennis has run | **16**: 6 kept it, 6 not quite, 4 you owe me |
| Family turns (first takes, comebacks, final says) | **144**, and 140 of them came from a model. The other 4 fell back to scripted lines when a model call failed, and the night still finished. |
| Voice notes | **16**, one for every night |
| Time from the start of a night to the voice note | **48 seconds** typical, **102 seconds** for the slowest one in ten |
| Vault checkpoints saved on kept days | **6** |
| Vault rollbacks on missed days | **2** |
| Texts sent to real phones | **12**: 7 on iMessage, 5 on Telegram (4 with the voice note attached) |
| iMessage texts that failed | **3**, all to numbers that weren't on Photon's list yet. That's why the guest list exists. |
| Calls the code had to correct | **0**. The family's call matched the receipts on every live night. The check is still there, and `test/court.test.ts` shows it fires: with zero receipts the only call allowed is "you owe me", and a citation to a receipt that doesn't exist gets thrown out. |

These are small numbers from one build week, mostly me and a few friends. Treat them as proof it runs every night, not as a study.

## What's been tested

On the live Sprite, with real models and nothing scripted:

- Full nights through Sprites connectors. Dennis's message is ready about 20 seconds after a night starts, and the voice note about 25 seconds after that.
- Real vault Sprites: created, saved with a checkpoint on a kept day and rolled back on a missed one. A file added after the first checkpoint was gone after the rollback.
- Excuses: the family voted, Dennis decided, the day was marked excused and the excuse went into Pinecone for next time.
- A fact-checked excuse: Apify searched the web, and Dennis used the result to overrule a family that had believed a half-true excuse about a Cloudflare outage.
- "Done for you": on a missed code day, Dennis opened a draft pull request on a private test repo.
- Demo pages, with Dennis's texts on the page and a pretend vault.
- The server stays connected to Photon and reconnects when the connection drops.

Locally, with scripted answers: photo and note promises, missed days, the 20% extra and excuses, end to end in the browser. Private pages return "not found" without the owner's session or share link.

iMessage from a friend's phone: she added her number to the guest list, texted LOGIN and got Dennis's welcome back. Photon's free shared line only delivers to numbers on the project's list (10 at most on the free plan), and a text to a number that isn't on it comes back with "Target not allowed for this project". That's why the sign-in page lets people add their own number, and why Telegram is there for everyone else.

Telegram: `/start` signs you in, and a full night arrives as a text plus a voice message in Dennis's voice.
