import { test } from "node:test";
import assert from "node:assert/strict";
import { plain } from "../src/court/plain.ts";

test("chatbot words get cleaned out of what Dennis says", () => {
  assert.equal(
    plain("Harrie, I'll give you this: 12 pages is real, and you got a note to me at 00:19."),
    "Harrie, 12 pages is something, and you got a note to me at 00:19.",
  );
  assert.equal(plain("Okay kid, here's the deal. You did real work — that matters."), "Okay kid. You did work, that counts.");
  assert.equal(plain("Honestly, I'm genuinely proud. Additionally, send the photo."), "I'm proud. Also, send the photo.");
});

test("the app's own words for the calls don't leak into what Dennis says", () => {
  assert.equal(plain("Cousin Tim's waiting on those two partials. Prove him wrong."), "Cousin Tim's waiting on those two not-quite days. Prove him wrong.");
});

test("plain text passes through untouched", () => {
  const s = "Kid. You promised me 2 photos and I got one. Where's the other one?";
  assert.equal(plain(s), s);
});
