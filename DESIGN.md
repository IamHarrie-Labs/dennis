# Why Dennis works the way it does

The [README](README.md) says what Dennis does. This file covers the choices behind it, and what changed along the way.

## The idea

Most habit apps let you lie to them. You tick the box, the streak goes up, nobody checks. Dennis is built around two things that make a promise feel real: someone checks, and something is at stake.

- **Someone checks.** You send proof, and a family that doesn't agree on much argues over it.
- **Something is at stake.** Your work goes into a vault. Keep your word and the day is saved. Break it and the day is taken back, and you owe a bit more tomorrow.

Then there's the uncle. He's warm and blunt, a little bit of a loan shark about it, and funny. He's proud when you deliver and disappointed when you don't, but he's never cruel. He teases the work, never the person, and every message ends with one thing you can actually try tomorrow.

## Why a family and not one judge

Ask one model whether you kept your word and it mostly agrees with itself. Three people with fixed temperaments behave differently:

- Aunt Hale assumes you're stalling.
- Grandma Mercy looks for honest effort.
- Cousin Tim only looks at the numbers.

They argue in three rounds (first take, comeback, final say), and each comeback has to name the person it answers. People change their minds in round two, and that's the most fun part to read. Dennis reads the whole argument and makes the call. When the table is split, he's told who disagreed, so his message can say so.

## Why code gets the last word

Models are good at arguing and bad at counting. So the models propose and code decides:

<p align="center"><img src="media/diagrams/checks.png" alt="Receipts are built by code, the family argues, citations to missing receipts are thrown out, Dennis makes the call, code corrects a call that doesn't match the numbers, then acts on it" width="520"></p>

The arithmetic lives in [src/loans/terms.ts](src/loans/terms.ts) as pure functions so it can be tested. Missed amounts carry over with 20% extra, capped at three times the daily amount so a bad week never becomes hopeless. A "not quite" day counts what the proof shows, but never a full day. One accepted excuse a week wipes that day's extra.

## Why a Sprite per promise

Each promise's vault is its own Fly.io Sprite. That gives two things almost for free:

- **Saving a day is a checkpoint, and taking it back is a restore.** "You owe me" really does roll your vault back to the last good day. Nothing is faked with a database flag.
- **Rolling back the vault never touches Dennis.** His records, your messages and the history of every night live on his own Sprite, so a restore on your vault can't erase them.

Your real work is never changed. For code promises the vault holds a copy of your repo. The only thing Dennis ever adds to the real repo is a draft pull request, and only if you switch "done for you" on.

## Why connectors

Every outside service goes through a Sprites connector. The server calls the Sprites gateway, Fly recognises which Sprite is asking and attaches the stored key. No API key is ever written to the box, so a leaked disk leaks nothing. The only exception is Photon (iMessage), which needs its own SDK and a project secret kept in the Sprite's private service settings.

## Why not GitHub only

The first version only judged commits. That works for developers and nobody else, and most promises people actually make are about the gym, reading, practice or job hunting. Now code is one kind of proof among several. Photos get a plain description from Claude so the family can talk about what's in them. Notes go to the family as you wrote them, with the time you sent them, and they decide how much to believe.

## Why Haiku for the family

The family began on free models from three different labs through OpenRouter. It was a nice story, but the free hosts kept turning requests away when they got busy, and one reply took 39 seconds. On Claude Haiku the whole family answers in seconds, a night costs about a cent, and Dennis's message is ready about 20 seconds after a night starts. Dennis himself runs on Claude Sonnet because his message is the part people actually read. Every role is still two settings, so any of them can move to another model.

## How it's kept sounding human

Two layers:

1. **The house style**, given to every model. It's built from Wikipedia's "Signs of AI writing" checklist: plain words, contractions, no courtroom or old-fashioned language, no "a testament to", no tacked-on "-ing" clauses, no "it's not just X, it's Y", no em dashes.
2. **A cleanup pass** in [src/lib/humanize.ts](src/lib/humanize.ts) on every reply before it's shown, texted or spoken. It only makes safe fixes: straight quotes, commas for em dashes, dropping essay openers and chatbot sign-offs, swapping a short list of stock phrases for plain ones.

## Honesty rules

- If a model fails twice, that line comes from a script, and the page labels it "demo".
- Demo pages use a pretend vault and say so.
- The README lists what hasn't been tested.

## What changed from the first plan

Dennis started as "the debtors' court": judges, a chief justice, a town crier who read verdicts out loud ("Hear ye, hear ye"). It read as a costume, so it became a family at a dinner table. Some names in the code still come from the court; the README has a table that maps them.

Other things from the first plan that were dropped or swapped:

- ElevenLabs for the voice became Fish Audio. The ElevenLabs path is still in the code as a fallback.
- Email and push fallbacks for messages weren't built. Dennis talks by iMessage, and the web page shows every message he sent.
- A public "town square" feed of everyone's verdicts was dropped for privacy. Your nights are private unless you share the link.
