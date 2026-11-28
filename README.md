# Dennis

**Dennis is the town crier of the Debtors' Court.** You make a promise and put your work up as collateral. Every night, three AI judges argue over whether you kept it. Code carries out the sentence, and Dennis tells you, and the friends you invited, by iMessage.

Built for Fly.io Hacksgiving 2026. It runs on Fly.io Sprites and reaches outside services through Sprites connectors.

## Try it in one minute

Open the site and put any public GitHub username on trial. You'll watch the evidence come in, the judges argue, the ruling get checked, and Dennis announce it. Open-court trials are unlisted: only people with the link can see them.

To make your own promises, text **LOGIN** to Dennis's iMessage number. He replies with a link to your private town.

## How a night in court works

1. **The bailiff gathers evidence.** For a GitHub promise, that's the day's commits as numbered exhibits. Lockfiles, build output, merge commits and whitespace-only changes don't count. For a photo or note promise, it's what you texted in; the clerk describes each photo.
2. **Three judges argue**, each on a different model, in three rounds: opening, rebuttal aimed at a colleague, and a final vote.
   - Judge Hale, the Hanging Judge (Anthropic)
   - Judge Mercy, the Soft Touch (Ollama Cloud)
   - Judge Ledger, the Forensic Accountant (OpenAI by default; set `JUDGE_LEDGER_PROVIDER` to `typesafe`, `ollama` or `openrouter`)
3. **The Chief Justice rules**: paid, partial or default.
4. **Code checks the ruling against the evidence.** A citation of an exhibit that doesn't exist is struck from the record. A ruling the numbers don't support is corrected on the page, with the reason.
5. **Code carries out the sentence.**
   - Paid: the vault takes a checkpoint, and that day is kept.
   - Default: the vault is restored to the last paid checkpoint, so the day is repossessed. With the hired pen switched on, a draft pull request of the missed work is opened on your repo.
   - Unpaid work carries over with 20% interest, capped at three times the daily amount.
6. **Dennis announces it** with a proclamation, a roast of the work (never the person) and specific advice, plus a voice note when ElevenLabs is connected. He sends it to you and to friends who opted in.
7. **You can plead.** Text an excuse, and the bench holds a hearing with your past excuses as precedent and a web fact-check. One accepted excuse a week waives that day's interest.

## Privacy

- Your town is private. Trials from your promises open only for you, or for someone you send the share link to.
- Friends join only by texting Dennis a code you give them, and leave by texting STOP.
- Phone numbers never appear on shared pages.
- There are no passwords. Sign-in links arrive by iMessage, work once, and expire after 20 minutes.

## Text commands

| Text | What Dennis does |
|---|---|
| `LOGIN` | Sends a sign-in link. Texting Dennis for the first time creates your town. |
| `STATUS` | Tells you what you owe today |
| A photo, or `DONE <what you did>` | Files proof for today |
| `EXCUSE <why>`, or any reply after a bad day | Takes your excuse to the bench |
| `JOIN <code>` | Joins a friend's town |
| `STOP` | Leaves every town you joined |
| `CALL ME <name>` | Sets the name Dennis uses |

## Services and what each one does

| Service | Role | How it's reached |
|---|---|---|
| Fly.io Sprites | The court runs on one Sprite. Each promise's vault is its own Sprite, checkpointed and restored. | Sprites API |
| GitHub | Evidence, and the hired pen's pull requests | Sprites connector |
| Anthropic | Judge Hale, the Chief Justice, Dennis, the clerk's eyes | Sprites connector |
| Ollama Cloud | Judge Mercy | Sprites connector |
| OpenAI | Judge Ledger (or TypeSafe, Ollama or OpenRouter, set by `JUDGE_LEDGER_PROVIDER`) | Sprites connector |
| TypeSafeAI | Optional Chief Justice (`CHIEF_JUSTICE_PROVIDER=typesafe`) | Sprites connector |
| ElevenLabs | Dennis's voice | Sprites connector |
| Apify | Fact-checks excuses | Sprites connector |
| Pinecone | Remembers excuses as precedent (falls back to local records) | API key, optional |
| Photon | Dennis's iMessage line | Project ID and secret |

**Keys on the box:** every service above goes through a Sprites connector, except two.
- **Photon** sends messages through its own SDK, which needs a project secret.
- **Pinecone**'s index host isn't reachable through a connector yet.

Both are read from the Sprite's private service settings. Neither is ever in the code.

## Running it

**On your computer**, with no AI keys, the judges read from a script built on the real evidence, and the page says so:

```powershell
npm install
npm run dev
```

**With iMessage switched off** (safe for testing sign-in and promises):

```powershell
npx tsx scripts/offline.ts
```

**On a Sprite:**
1. Create the Sprite and open a console on it:
   ```powershell
   sprite create dennis
   ```
   ```powershell
   sprite console -s dennis
   ```
2. Run `scripts/setup-sprite.sh <your repo URL>` inside the Sprite. The first run creates `~/dennis.env`; fill it in and run the script again.
3. Make the site public:
   ```powershell
   sprite config update -s dennis --url-auth public
   ```
4. Connect GitHub, Anthropic, Ollama and OpenAI in the Fly.io dashboard under **Sprites → Connectors**. ElevenLabs and Apify are optional. A judge whose connector is missing reads from the script, and the page labels that answer "demo".

## Tests

```powershell
npm test
```

There are 19 tests. They cover the guardrails, the evidence measurements, the interest arithmetic, timezone day boundaries, text commands, a full scripted trial, the check that keeps Dennis's proclamation usable, and demo towns.

## What has and hasn't been verified

**Verified:**
- Full trials on real public GitHub data.
- Proof promises, defaults, interest and excuse hearings, run end to end in the browser with scripted judges.
- Private trials return "not found" without the owner's session or share link.

**Not yet verified:**
- Live AI judges through Sprites connectors, real vault checkpoints, iMessage delivery, the hired pen, voice, fact-checks and Pinecone. These need the deployed Sprite and connected accounts. Until then, the vault runs in a clearly labelled simulated mode.
- The exact output of the Sprites exec endpoint, which isn't documented. The vault code only checks for success.

Every scripted ("demo") result is labelled on the page.
