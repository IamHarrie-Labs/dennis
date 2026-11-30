// The prompts ask the models to talk like an uncle, not a chatbot. Models still slip, so this
// cleans up the chatbot words that get through before Dennis texts it or says it out loud.

const OPENERS = [
  /\b(?:okay|alright|look),?\s+here'?s the (?:deal|thing)[.:,]?\s*/gi,
  /\bhere'?s the (?:deal|thing)[.:,]?\s*/gi,
  /\blet'?s be (?:honest|real)[.:,]?\s*/gi,
  /\bi'?ll give you (?:this|that)[.:,]?\s*/gi,
  /\bmake no mistake[.:,]?\s*/gi,
  /\bat the end of the day,?\s*/gi,
  /\bthe bottom line is,?\s*/gi,
];

// "Okay kid, here's the deal. You..." becomes "Okay kid. You..."
const MID_OPENER = /,\s*here'?s the (?:deal|thing)[.:,]?\s+/gi;

// Words that only add a "sincere" tone. Dropping them never changes what the sentence says.
const FILLER = /\b(?:genuinely|truly|honestly|literally|really|actually|essentially|ultimately|arguably|indeed)\b,?\s*/gi;

const SWAPS: Array<[RegExp, string]> = [
  [/\s*[—–]\s*/g, ", "],
  [/\b(?:Additionally|Moreover|Furthermore|Notably),\s*/g, "Also, "],
  [/\b(is|was|that's|that is) real\b/gi, "$1 something"],
  [/\breal (progress|effort|work|change|changes|growth)\b/gi, "$1"],
  [/\b(?:genuine|real) /gi, ""],
  [/\bwhat (?:really )?matters\b/gi, "what counts"],
  [/\bthat matters\b/gi, "that counts"],
  [/\bno small feat\b/gi, "not nothing"],
  [/\bimpressive\b/gi, "good"],
  [/\bsolid\b/gi, "good"],
  // The app's own words for the calls, in case they leak into what Dennis says.
  [/\b(?:old )?partial days?\b/gi, "not-quite days"],
  [/\bpartials\b/gi, "not-quite days"],
  [/\bin default\b/gi, "owing me"],
];

export function plain(text: string): string {
  let t = text.replace(MID_OPENER, ". ");
  for (const re of OPENERS) t = t.replace(re, "");
  t = t.replace(FILLER, "");
  for (const [re, to] of SWAPS) t = t.replace(re, to);
  return t
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/([,;:])\1+/g, "$1")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/(^|[.!?]\s+|\n\s*)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase())
    .trim();
}
