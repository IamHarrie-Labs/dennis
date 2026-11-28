# Dennis

**Dennis is the town crier of the Debtors' Court.** You make a promise and put your work up as collateral. Every night, three AI judges argue over whether you kept it. Code carries out the sentence, and Dennis tells you, and the friends you invited, by iMessage.

Built for Fly.io Hacksgiving 2026. It runs on Fly.io Sprites and reaches outside services through Sprites connectors.

**Live:** https://dennis-b54qp.sprites.app

## Try it in one minute

Open the site and put any public GitHub username on trial. You'll watch the evidence come in, the judges argue, the ruling get checked, and Dennis announce it. Open-court trials are unlisted: only people with the link can see them.

To make your own promises, text **LOGIN** to Dennis's iMessage number. He replies with a link to your private town.

No iPhone? Press **Try a demo town**. You get a private town in your browser that works the same way. Dennis's texts appear on the page instead of going to a phone, and the vault is simulated so visitors can't use up the account's Sprites.

## How a night in court works

1. **The bailiff gathers evidence.** For a GitHub promise, that's the day's commits as numbered exhibits. Lockfiles, build output, merge commits and whitespace-only changes don't count. For a photo or note promise, it's what you texted in; the clerk describes each photo.
2. **Three judges argue**, each on a different model from a different lab, in three rounds: opening, rebuttal aimed at a colleague, and a final vote.
   - Judge Hale, the Hanging Judge
   - Judge Mercy, the Soft Touch
   - Judge Ledger, the Forensic Accountant

   Every role (each judge, the Chief Justice and Dennis) names its own provider and model in settings, so the court runs on whichever connectors are connected. See [Which models run the court](#which-models-run-the-court).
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

## Which models run the court

The judges run on free models through the OpenRouter connector. The Chief Justice and Dennis, who write the ruling and the roast, run on Claude through the Anthropic connector:

| Role | Model |
|---|---|
| Judge Hale | NVIDIA Nemotron 3.5 Super |
| Judge Mercy | Particle 1 |
| Judge Ledger | Baidu ERNIE 5.5 Flash |
| Chief Justice and Dennis | Claude Sonnet 5.5 (Anthropic) |

Each role is set with two settings, for example `JUDGE_HALE_PROVIDER=openrouter` and `JUDGE_HALE_MODEL=nvidia/nemotron-3.5-super-vl:free`. The providers are `anthropic`, `ollama`, `openrouter`, `openai` and `typesafe`. The Ollama connector is connected, but Ollama's API asks for paid credits for every model, so no role uses it yet.

Free models get rate-limited and sometimes return malformed answers. A model that fails is retried once. If it fails again, that answer comes from the script and the page labels it "demo". Dennis's headline always comes from the ruling, and a roast or advice line that comes back empty or garbled is replaced from the script.

## Services and what each one does

| Service | Role | How it's reached |
|---|---|---|
| Fly.io Sprites | The court runs on one Sprite. Each promise's vault is its own Sprite, checkpointed and restored. | Sprites API |
| GitHub | Evidence, and the hired pen's pull requests | Sprites connector |
| OpenRouter | The three judges (free models) | Sprites connector |
| Anthropic | The Chief Justice and Dennis (Claude Sonnet 5.5) | Sprites connector |
| Anthropic, OpenAI, Ollama, TypeSafe | Any role, by setting its provider | Sprites connector |
| Anthropic | The clerk's eyes (describes photo proofs) | Sprites connector, optional |
| Fish Audio | Dennis's voice note on every trial (free model) | Sprites Custom API connector |
| ElevenLabs | Alternative voice | Sprites connector, optional |
| Apify | Fact-checks excuses with a web search (starts an Actor run and polls it) | Sprites connector |
| Pinecone | Remembers excuses as precedent. The index creates itself, with built-in text embeddings. | Sprites connector |
| Photon | Dennis's iMessage line | Project ID and secret |

**Keys on the box:** every service above goes through a Sprites connector, except **Photon**, which sends messages through its own SDK and needs a project secret. That secret is read from the Sprite's private service settings and is never in the code.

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
4. Connect GitHub and OpenRouter in the Fly.io dashboard under **Sprites → Connectors**, then give the Sprite access to each one. ElevenLabs and Apify are optional. A role whose connector is missing reads from the script, and the page labels that answer "demo".
5. Set each role's provider and model in `~/dennis.env` (see [Which models run the court](#which-models-run-the-court)) and run the setup script again.

## Tests

```powershell
npm test
```

There are 19 tests. They cover the guardrails, the evidence measurements, the interest arithmetic, timezone day boundaries, text commands, a full scripted trial, the check that keeps Dennis's proclamation usable, and demo towns.

## What has and hasn't been verified

**Verified on the live Sprite:**
- Full trials with live AI on real GitHub data: three judges on OpenRouter and the Chief Justice and Dennis on Claude, all through Sprites connectors, with no scripted answers. A trial takes about 90 seconds.
- Real vault Sprites: created with the repository cloned in, checkpointed on a paid day, and restored on a default. A file added after the opening checkpoint was gone after the restore.
- The server connects to Photon and stays connected, reconnecting when the stream drops.
- Demo towns: promises, holding court and Dennis's messages, with a simulated vault.
- Excuse hearings with live AI: the bench voted, Claude ruled, code marked the day excused, and the ruling was stored in Pinecone through its connector as precedent for the next hearing.
- Dennis's voice: Fish Audio generates a voice note for every trial through a Custom API connector, and it plays on the trial page. Without a voice service, a "Hear Dennis" button reads the proclamation with the browser's own voice.
- Fact-checked hearings: Apify searched the web through its connector, and the Chief Justice used the result to overrule a bench that had voted to accept a false excuse.

**Verified locally with scripted judges:**
- Proof promises, defaults, interest and excuse hearings, end to end in the browser.
- Private trials return "not found" without the owner's session or share link.

**Not yet verified:**
- An iMessage round trip. The server is connected to Photon, but no test text has reached it yet: the test iPhone was sending from an email address while iMessage activated its phone number, and Photon's free shared line only accepts phone numbers.
- The hired pen.

Every scripted ("demo") result is labelled on the page.
