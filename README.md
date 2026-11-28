# Dennis

Make your Uncle Dennis a promise and put your work up as collateral. Every night the family argues over whether you kept it: Aunt Hale is strict, Grandma Mercy is soft, and Cousin Ledger only trusts numbers. Dennis makes the call, your vault gets saved or rolled back, and he texts you how you did, with some teasing and real advice.

Built for Fly.io Hacksgiving 2026. It runs on Fly.io Sprites and reaches every outside service through Sprites connectors.

Live: https://dennis-b54qp.sprites.app

## Try it in a minute

Type any public GitHub username on the home page. You'll see Dennis pull up their last seven days of commits, the family argue about it, Dennis make the call, and his message to them, with a voice note. These pages aren't listed anywhere; only people with the link can see them.

To make your own promises, text `LOGIN` to Dennis's iMessage number and he texts back a link to your page. No iPhone? Press "Try it without a phone". You get a private page in your browser that works the same way, with Dennis's texts shown on the page and a pretend vault, so visitors can't use up the account's Sprites.

## What happens every night

1. Dennis pulls the receipts. For a GitHub promise, those are the day's commits, numbered E1, E2 and so on. Lockfiles, build output, merge commits and whitespace-only changes don't count. For a photo or note promise, they're what you sent him, and each photo gets a plain description.
2. The family argues in three rounds: a first take, a comeback aimed at whoever they disagree with, and a final say. Each of them runs on a different model from a different lab.
3. Dennis makes the call: kept it, half credit, or you owe me.
4. Code checks the call against the receipts. A receipt ID that doesn't exist gets thrown out, and a call the numbers don't support is changed on the page, with the reason.
5. Code does what the call says. Kept it: your vault Sprite takes a checkpoint and the day is saved. You owe me: the vault is rolled back to the last good checkpoint, so the day is taken back. Whatever you missed carries over with 20% extra, capped at three times the daily amount. With "done for you" switched on, Dennis also opens a draft pull request with the work you skipped.
6. Dennis texts you how it went, with a bit of teasing about the work (never about you) and advice you can use tomorrow, plus a voice note. Friends you invited get a short version.
7. If you have an excuse, text it to him. The family hears it, with your past excuses from Pinecone and a web fact-check from Apify. If they buy it, that day costs you nothing extra. You get one a week.

## How it's kept sounding like a person

Every model gets the same house style, built from Wikipedia's ["Signs of AI writing"](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) checklist: plain words, contractions, no courtroom or old-fashioned language, no puffed-up phrases like "a testament to", no tacked-on "-ing" clauses, no "it's not just X, it's Y", and no em dashes. Then `src/lib/humanize.ts` cleans every answer before anyone sees, hears or receives it. It straightens curly quotes, turns em dashes into commas, drops essay openers like "Moreover," and chatbot sign-offs, and swaps the worst offenders ("serves as", "showcasing", "delve into") for plain words.

## Privacy

Your page is private. Nights from your promises open only for you, or for someone you send the share link to. Friends join only by texting Dennis a code you give them, and stop by texting STOP. Phone numbers never appear on shared pages. There are no passwords: sign-in links come by iMessage, work once, and expire after 20 minutes.

## What you can text Dennis

| Text | What Dennis does |
|---|---|
| `LOGIN` | Sends a sign-in link. The first text sets you up. |
| `STATUS` | Tells you what you owe him today |
| A photo, or `DONE <what you did>` | Counts it as proof for today |
| `EXCUSE <why>`, or any reply after a bad day | Runs your excuse past the family |
| `JOIN <code>` | Starts updates about a friend |
| `STOP` | Stops all updates about other people |
| `CALL ME <name>` | Sets the name Dennis uses |

## Which models are at the table

The family runs on Claude Haiku, and Dennis makes the call and writes his message on Claude Sonnet, all through the Anthropic connector. The family started on free models through the OpenRouter connector (NVIDIA Nemotron, Particle and Baidu ERNIE), but the companies hosting those free models kept turning requests away when they got busy, and one comeback took 39 seconds. On Haiku a whole night costs about a cent, and Dennis texts you about 20 seconds after it starts.

| Who | Model |
|---|---|
| Aunt Hale | Claude Haiku 5.5 |
| Grandma Mercy | Claude Haiku 5.5 |
| Cousin Ledger | Claude Haiku 5.5 |
| Uncle Dennis | Claude Sonnet 5.5 |

Each one is two settings, for example `JUDGE_HALE_PROVIDER=openrouter` and `JUDGE_HALE_MODEL=nvidia/nemotron-3.5-super-vl:free`. The providers are `anthropic`, `ollama`, `openrouter`, `openai` and `typesafe`. The Ollama connector is connected too, but Ollama's API wants paid credit for every model, so nobody uses it yet.

Free models get rate-limited and sometimes send back junk. A model that fails is retried once, and if it fails again that answer comes from a script and the page labels it "demo". The same happens to a one-word "first take". Dennis's headline always comes from the call itself, and a teasing or advice line that comes back empty or garbled is replaced from the script.

## Services

| Service | What it does here | How it's reached |
|---|---|---|
| Fly.io Sprites | Dennis runs on one Sprite. Each promise's vault is its own Sprite, saved with checkpoints and rolled back with restores. | Sprites API |
| GitHub | The receipts, and the "done for you" pull requests | Sprites connector |
| Anthropic | Uncle Dennis (Sonnet), the family (Haiku), and descriptions of photo proofs | Sprites connector |
| OpenRouter | Connected, ready to put any family member on another lab's model | Sprites connector |
| Pinecone | Remembers past excuses. The index sets itself up with built-in text search. | Sprites connector |
| Apify | Fact-checks excuses with a web search | Sprites connector |
| Fish Audio | Dennis's voice note on every night (free model) | Sprites Custom API connector |
| Photon | Dennis's iMessage number | Project ID and secret |

Every service goes through a Sprites connector except Photon, which sends messages through its own SDK and needs a project secret. That secret lives in the Sprite's private service settings, never in the code. Without a voice service, a "Hear Dennis" button reads his message with the browser's own voice.

## Running it

On your computer, with no keys, the family reads from a script built on the real GitHub data, and the page says so:

```powershell
npm install
```
```powershell
npm run dev
```

With iMessage switched off, which is safe for testing sign-in and promises:

```powershell
npx tsx scripts/offline.ts
```

On a Sprite:

1. Create the Sprite and open a console on it:
   ```powershell
   sprite create dennis
   ```
   ```powershell
   sprite console -s dennis
   ```
2. Run `scripts/setup-sprite.sh <your repo URL>` inside the Sprite. The first run creates `~/dennis.env`. Fill it in and run the script again.
3. Make the site public:
   ```powershell
   sprite config update -s dennis --url-auth public
   ```
4. In the Fly.io dashboard, under Sprites → Connectors, connect GitHub and Anthropic, and give the Sprite access to each one. OpenRouter, Pinecone, Apify and a Custom API connector named "fishaudio" are optional. Anyone whose connector is missing reads from the script, labelled "demo".
5. Set each family member's provider and model in `~/dennis.env` and run the setup script again.

## Tests

```powershell
npm test
```

There are 20 tests. They cover the receipt checks, the commit measurements, the 20% arithmetic, timezone day boundaries, text commands, a full scripted night, the cleanup of Dennis's message, demo pages and the machine-writing filter.

## What's been checked, and what hasn't

Checked on the live Sprite:
- Full nights with live models on real GitHub data, all through Sprites connectors, with no scripted answers. Dennis's message is ready about 20 seconds after a night starts, and the voice note about 25 seconds after that.
- Real vault Sprites: created with the repo cloned in, saved with a checkpoint on a good day, and rolled back on a bad one. A file added after the first checkpoint was gone after the rollback.
- Excuses with live models: the family voted, Dennis decided, code marked the day excused, and the excuse went into Pinecone for next time.
- Fact-checked excuses: Apify searched the web, and Dennis used the result to overrule a family that had voted to believe a half-true excuse about a Cloudflare outage.
- Dennis's voice note from Fish Audio, playing on the page.
- A real promise on this repo: a vault Sprite was created with the repo cloned in (checkpoint "Collateral locked"), and when Dennis called the day "kept it", a second checkpoint ("Paid Sat 28 Nov") saved it.
- "Done for you": on a missed day Dennis opened a draft pull request on a private test repo, with the work drafted on its own branch.
- Demo pages: promises, checks and Dennis's messages, with a pretend vault.
- The server connects to Photon and reconnects when the connection drops.

Checked locally with scripted answers: photo and note promises, missed days, the 20% extra and excuses, end to end in the browser; and private pages return "not found" without the owner's session or share link.

Not checked yet:
- A full iMessage round trip. The server is connected to Photon, but Photon's free shared line only delivers to numbers enrolled in the project, and the test phone was enrolled by email. A text to it came back with "Target not allowed for this project".

Every scripted ("demo") answer is labelled on the page.
