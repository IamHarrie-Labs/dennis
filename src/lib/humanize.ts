// Cleans the mechanical signs of machine writing out of everything the models say, before it is
// shown, texted or read aloud. The checklist comes from Wikipedia's "Signs of AI writing"
// (WikiProject AI Cleanup). Only safe, meaning-preserving fixes happen here; the house style in
// the prompts does the real work of making the family sound like people.

// Word swaps that keep the sentence grammatical. Each pattern is matched as a whole word.
const SWAPS: Array<[RegExp, string]> = [
  [/\bdelve(s|d)? into\b/gi, "dig$1 into"],
  [/\bdelving into\b/gi, "digging into"],
  [/\b(?:is|was) a testament to\b/gi, "shows"],
  [/\ba testament to\b/gi, "proof of"],
  [/\bserves as\b/gi, "is"],
  [/\bserved as\b/gi, "was"],
  [/\bstands as\b/gi, "is"],
  [/\bboasts\b/gi, "has"],
  [/\butili[sz]e(s|d)?\b/gi, "use$1"],
  [/\butili[sz]ing\b/gi, "using"],
  [/\bleverag(e|es|ed)\b/gi, "us$1"],
  [/\bleveraging\b/gi, "using"],
  [/\bshowcas(e|es|ed)\b/gi, "show$1"],
  [/\bshowcasing\b/gi, "showing"],
  [/\bunderscores\b/gi, "shows"],
  [/\bunderscored\b/gi, "showed"],
  [/\bunderscoring\b/gi, "showing"],
  [/\bpivotal\b/gi, "big"],
  [/\bcrucial\b/gi, "important"],
  [/\bmeticulous(ly)?\b/gi, "careful$1"],
  [/\bintricate\b/gi, "complicated"],
  [/\bin order to\b/gi, "to"],
  [/\bdue to the fact that\b/gi, "because"],
  [/\bat this point in time\b/gi, "now"],
  [/\bit(?:'|’)s (?:important|worth) (?:to note|noting) that\s*/gi, ""],
];

// Sentence openers that read like an essay, not a person. Dropped, and the next word capitalised.
const OPENERS = /(^|[.!?]\s+)(?:Additionally|Moreover|Furthermore|Notably|Ultimately|In conclusion|Overall|Importantly),\s*([a-z])/g;

// Chatbot leftovers that should never reach a real person.
const SIGNOFFS = /\s*(?:I hope this helps[.!]?|Let me know if[^.!?]*[.!?]|Feel free to[^.!?]*[.!?]|Keep up the great work[.!]?|The future looks bright[.!]?)\s*/gi;

function matchCase(src: string, out: string): string {
  if (!out) return out;
  if (src[0] === src[0]?.toUpperCase() && src[0] !== src[0]?.toLowerCase()) return out[0].toUpperCase() + out.slice(1);
  return out;
}

/** Cleans one piece of text. Safe to run more than once. */
export function humanize(text: string): string {
  let s = text;
  // Curly quotes and apostrophes become straight ones.
  s = s.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"');
  // Em and en dashes used as punctuation become commas; number ranges keep a plain hyphen.
  s = s.replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2");
  s = s.replace(/\s*[—–]\s*/g, ", ").replace(/\s+--\s+/g, ", ");
  // Markdown bold and emoji decorations.
  s = s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]️?/gu, "");
  for (const [re, to] of SWAPS) s = s.replace(re, (m, ...g) => matchCase(m, to.replace(/\$(\d)/g, (_, i) => (g[Number(i) - 1] as string | undefined) ?? "")));
  s = s.replace(OPENERS, (_, lead: string, first: string) => `${lead}${first.toUpperCase()}`);
  s = s.replace(SIGNOFFS, " ");
  // Tidy the punctuation the fixes can leave behind.
  return s.replace(/,\s*,/g, ",").replace(/\s+([,.!?])/g, "$1").replace(/,([.!?])/g, "$1").replace(/[ \t]{2,}/g, " ").trim();
}

/** Cleans every string inside a structured answer, leaving IDs and enum values alone. */
export function humanizeDeep<T>(value: T, skipKeys: ReadonlySet<string> = SKIP): T {
  if (typeof value === "string") return humanize(value) as T;
  if (Array.isArray(value)) return value.map((v) => humanizeDeep(v, skipKeys)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = skipKeys.has(k) ? v : humanizeDeep(v, skipKeys);
    return out as T;
  }
  return value;
}

// Fields that hold IDs or fixed choices, not prose.
const SKIP = new Set(["position", "verdict", "ruling", "cites", "addressing", "headline"]);
