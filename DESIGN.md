# Dennis: the town crier of the Debtors' Court

You borrow time from the family loan shark. Your work is the collateral. Every night a
panel of judges debates your repo to decide whether you paid. Dennis, the town crier, reads the
verdict out loud to the whole town, roasts you, and tells you how to do better.

Built for Fly.io Hacksgiving 2026: a personal agent on Fly.io Sprites that uses Sprites
connectors for every outside service. No API keys live on any Sprite.

---

## 1. The story in one minute

1. **You take out a loan.** "I'll push real work to `my-novel` every day this week."
2. **The shark takes collateral.** A copy of your repo goes into a vault on its own Sprite.
   Your real repo is never touched.
3. **Every night, court is in session.** The bailiff gathers evidence from GitHub. Several
   judges, each with a different temperament and a different AI model, argue over whether
   you paid. They can disagree, rebut each other and file dissents.
4. **The Chief Justice rules.** Paid, partial, or default, with a sentence.
5. **The sentence is carried out.**
   - *Paid:* the vault takes a checkpoint. That day is yours forever.
   - *Default:* the vault is restored to your last paid checkpoint (the day is repossessed),
     interest is added to tomorrow's payment, and the shark's "hired pen" opens a pull request
     with a draft of the missed work that you can merge (shameful) or beat.
6. **The town crier announces it.** A spoken proclamation, a roast and real advice, posted to
   the town square, sent to you by iMessage, and sent to the trusted friends who agreed to
   hold you accountable.
7. **You can plead.** Text an excuse back. The court checks it against your history and the
   outside world, and remembers it as precedent.

---

## 2. Cast

| Role | What it does | Powered by (Sprites connector) |
|---|---|---|
| **The Shark** | Holds the loan, sets interest, runs the vault | Deterministic code |
| **The Bailiff** | Collects evidence. Never gives an opinion. | GitHub |
| **Judge Hale, "the Hanging Judge"** | Strict. Assumes you are stalling. | Anthropic |
| **Judge Mercy** | Lenient. Looks for honest effort. | Ollama Cloud |
| **Judge Ledger, the forensic accountant** | Only trusts numbers: diffs, commits, files | OpenRouter (or a third model) |
| **The Fact-Checker** | Tests excuses against the outside world | Apify |
| **The Clerk** | Keeps case law: past rulings, excuses, promises | Pinecone |
| **Chief Justice (Jev)** | Reads the debate and issues the binding ruling | TypeSafeAI |
| **The Town Crier** | Proclaims the verdict, roasts, advises. Never rules. | ElevenLabs (voice) + messaging |
| **The Hired Pen** | Writes the missed day's work in your voice | Ollama Cloud + GitHub |

Every judge sees the same evidence dossier. Different models with different personalities
make the debate real, not one model talking to itself.

---

## 3. Courtroom procedure

### 3.1 Evidence (deterministic, no AI)
The bailiff builds a dossier of numbered exhibits from the GitHub API:
- Commits since the last session: count, messages, timestamps, authors
- Diff stats: additions, deletions, files, file types (code vs docs vs lockfiles)
- Suspicious patterns, computed by code: whitespace-only diffs, renames only, reverted
  commits, commits backdated before the session window, generated files
- The promise terms and the amount owed (principal + interest)
- Relevant precedents from the clerk (Pinecone): earlier excuses and rulings

Each exhibit has an ID (`E1`, `E2`, ...). Judges may only cite exhibits that exist.

### 3.2 Debate
1. **Opening opinions.** Each judge reads the dossier and gives a position
   (`paid` / `partial` / `default`), reasoning, and the exhibits cited.
2. **Rebuttal.** Each judge sees the others' openings and may answer one of them by name
   and change their position.
3. **Final votes.** Each judge casts a final vote with a one-line reason.

### 3.3 Ruling
The Chief Justice reads the whole transcript and issues the ruling: verdict, sentence,
the majority reasoning, and any dissent.

### 3.4 Guardrails (code, not prompts)
- A judge's opinion that cites an exhibit that doesn't exist is struck from the record.
- A "paid" verdict is impossible if the dossier shows zero qualifying changes.
- A "default" verdict is impossible if the qualifying change meets the amount owed.
- The model proposes, code decides: the sentence is computed from the verdict by code.
- Every session is stored in full: dossier, every judge's raw output, the ruling.

---

## 4. The loan

- **Principal:** a daily target, measured by evidence: e.g. 1 meaningful commit and
  100 changed lines in non-generated files, or 500 words added under `chapters/`.
- **Interest:** each default adds 20% of the day's target to the next payment, compounding.
  Capped at 3x the base target so it never becomes hopeless.
- **Partial payment:** reduces the debt, no repossession, no interest on the paid part.
- **Grace:** one accepted excuse per week. An accepted excuse pauses interest, not the loan.
- **Paying off:** finishing the loan term with no outstanding debt returns the collateral
  with a "Paid in Full" certificate, proclaimed by the crier.

---

## 5. The vault (Sprites checkpoints)

Each debtor's collateral lives on its own **vault Sprite**, separate from the court, so
restoring the vault never rewinds the court's records.

- **Opening the loan:** the vault clones the debtor's repo and takes checkpoint `v0`.
- **Paid:** the vault pulls the new work and takes a checkpoint tagged with the session ID.
- **Default:** the vault restores to the last paid checkpoint. The repossessed day is gone
  from the vault, and the ledger shows it.
- **Browsing:** the last five checkpoints are mounted read-only at `/.sprite/checkpoints/`,
  which powers the "what you lost" diff on the case page.
- **Safety:** the debtor's real repo on GitHub is never modified except through pull
  requests the debtor chooses to merge. Restores only ever touch the vault copy.

The court manages vault Sprites through the Sprites API. The Sprites API token is stored in
a **Custom API connector**, so it never lives on the court Sprite either.

---

## 6. The town crier

The crier never rules and never phones you. It turns the ruling into a proclamation:

```
HEAR YE, HEAR YE!
By order of the Debtors' Court, on this 28th day of November:
STANLEY of the repository my-novel is found IN DEFAULT, two judges to one.
Wednesday is REPOSSESSED. Tomorrow's payment rises to 600 words.

[roast]  The court notes four commits titled "wip", totalling eleven lines,
         three of which were a semicolon.
[advice] Write first, commit second. Set one 25-minute block before noon and
         push whatever exists when it ends.
[dissent] Judge Mercy dissents: "The boy had a fever."
```

Delivered to:
- **The town square:** a public page with a live feed of every proclamation, each with its
  audio, the debate transcript and the exhibits.
- **The debtor, by iMessage.**
- **Trusted friends, by iMessage.** Opt-in only: a friend is added by phone number, gets one
  invitation text, and receives proclamations only after replying `YES`. `STOP` removes them
  at any time.
- **Fallbacks:** email (AgentMail or Resend) and push notifications (Pushover) when iMessage
  isn't available.
- **Optional:** a GitHub issue on the debtor's repo.

Roasts mock the work, never the person's identity, and the crier always ends with
specific, actionable advice drawn from the evidence.

### iMessage note
There is no iMessage connector among the Sprites connectors. We route an iMessage API
(Sendblue or LoopMessage) through a **Custom API connector**, so its key stays off the
Sprite too. If neither is available, proclamations fall back to email and Pushover.

---

## 7. Pleading and excuses

- The debtor replies to a proclamation (iMessage or email) with an excuse.
- The clerk retrieves similar past excuses from Pinecone.
- The fact-checker uses Apify to test checkable claims (weather, outages, public events).
- The excuse is tried in a short hearing: the judges debate and the Chief Justice rules
  `accepted` (interest paused) or `rejected` (noted as precedent: "third 'internet was
  down' this month").

---

## 8. Open court (try it without a loan)

Anyone can visit the town square, enter a public GitHub username, and put a repo on
trial right away. Same judges, same debate, same crier, but no vault and no sentence.
This is how hackathon judges try it in under a minute.

---

## 9. Architecture

```
                         ┌───────────────────────────── court Sprite ─────────────────────────────┐
   town square (web) ───►│ HTTP service :8080  (Hono, server-rendered pages + SSE live debate)   │
   iMessage / email ────►│ webhooks: replies, friend opt-in                                      │
                         │ scheduler: nightly sessions per debtor                                │
                         │ court engine: bailiff → judges debate → chief justice → sentence     │
                         │ SQLite ledger: debtors, loans, sessions, exhibits, opinions, friends  │
                         └──────────────┬────────────────────────────────────────┬──────────────┘
                                        │ Sprites gateway (no keys on box)        │ Sprites API (via Custom API connector)
              ┌─────────────────────────┼─────────────────────────┐              ▼
              ▼            ▼            ▼            ▼            ▼     ┌── vault Sprite per debtor ──┐
           GitHub   Anthropic/Ollama  TypeSafeAI  Pinecone  ElevenLabs  │ repo copy + checkpoints     │
                    /OpenRouter       (Jev)       Apify     iMessage API│ restore = repossession      │
                                                            AgentMail   └─────────────────────────────┘
```

- **Language:** TypeScript on Node.js
- **Web:** Hono, server-rendered HTML, Server-Sent Events to stream the debate live
- **Storage:** SQLite via Node's built-in `node:sqlite`, on the court Sprite's disk
- **Connector client:** one module that calls `https://api.sprites.dev/v1/gateway/<provider>/<connection>/<path>`
  inside a Sprite. Outside a Sprite (local development) it uses keys from `.env`, or a
  clearly labelled **stand-in mode** with canned model output for tests.
- **Service:** `sprite-env services create court --cmd node --args dist/server.js --http-port 8080`

---

## 10. Honesty rules (for the README and the demo)

- Every number on the site says whether it came from a **real run** on Sprites or a
  **stand-in** run.
- The README lists what is not built or not verified.
- The builder uses Dennis on their own repo during the hackathon and publishes the
  real ledger.

---

## 11. Build order

1. Project scaffold, connector client, stand-in mode, SQLite schema
2. Bailiff (GitHub evidence) and guardrail checks
3. Judges, debate rounds, Chief Justice ruling
4. Town crier text, town square page, live debate stream, open court
5. Loans, interest, sentences
6. Vault Sprites, checkpoints, restore, "what you lost" diff
7. Hired pen pull requests
8. Messaging: iMessage via Custom API, friend opt-in, email/Pushover fallbacks, replies
9. Pleading: Pinecone precedents, Apify fact-checks, excuse hearings
10. Crier voice (ElevenLabs)
11. Deploy to Sprites, real run on the builder's repo, README, demo video
