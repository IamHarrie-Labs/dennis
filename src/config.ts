import { existsSync, readFileSync } from "node:fs";

// Load .env for local development (a Sprite gets its settings from the service definition).
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined && m[2] !== "") process.env[m[1]] = m[2];
  }
}

const env = (k: string, d = "") => process.env[k] ?? d;

export const IN_SPRITE = existsSync("/.sprite");

export type Mode = "gateway" | "direct" | "standin";

function detectMode(): Mode {
  const forced = env("COURT_MODE");
  if (forced === "gateway" || forced === "direct" || forced === "standin") return forced;
  if (IN_SPRITE) return "gateway";
  if (env("ANTHROPIC_API_KEY") || env("OLLAMA_API_KEY") || env("OPENROUTER_API_KEY")) return "direct";
  return "standin";
}

export const config = {
  mode: detectMode(),
  port: Number(env("PORT", "8080")),
  publicUrl: env("PUBLIC_URL", "http://localhost:8080"),
  dbPath: env("DB_PATH", "data/court.db"),
  keys: {
    github: env("GITHUB_TOKEN"),
    anthropic: env("ANTHROPIC_API_KEY"),
    ollama: env("OLLAMA_API_KEY"),
    openrouter: env("OPENROUTER_API_KEY"),
    typesafe: env("TYPESAFE_API_KEY"),
    openai: env("OPENAI_API_KEY"),
  },
  typesafeBaseUrl: env("TYPESAFE_BASE_URL"),
  /** userLimit: how many numbers Photon's plan lets the shared line talk to (Free 10, Pro 100). */
  photon: { projectId: env("PHOTON_PROJECT_ID"), projectSecret: env("PHOTON_PROJECT_SECRET"), userLimit: Number(env("PHOTON_USER_LIMIT", "10")) || 10 },
  /** Telegram bot from @BotFather. The username is only a fallback; Dennis asks Telegram for it. */
  telegram: { token: env("TELEGRAM_BOT_TOKEN"), username: env("TELEGRAM_BOT_USERNAME") },
  /** The iMessage number people text, shown on the site. */
  dennisLine: env("DENNIS_LINE"),
  /** Sprites API token for vault Sprites. Leave empty to use a Custom API connector named "sprites". */
  spritesToken: env("SPRITES_TOKEN"),
  elevenlabs: { key: env("ELEVENLABS_API_KEY"), voiceId: env("ELEVENLABS_VOICE_ID", "JBFqnCBsd6RMkjVDRZzb") },
  /** Fish Audio text-to-speech, reached through a Sprites Custom API connector named "fishaudio". */
  fish: { key: env("FISH_API_KEY"), voiceId: env("FISH_VOICE_ID", "5f8f95aa2dc24a8c96a61bf34938f0f0"), model: env("FISH_MODEL", "s2.1-pro-free") },
  pinecone: { key: env("PINECONE_API_KEY"), indexHost: env("PINECONE_INDEX_HOST"), index: env("PINECONE_INDEX", "dennis-precedents") },
  apifyToken: env("APIFY_TOKEN"),
  /** Demo controls (hold court now, advance a day). On by default so judges can try it. */
  demoControls: env("DEMO_CONTROLS", "on") !== "off",
  models: {
    // Every role names a provider and a model, so Dennis runs on whichever connectors are connected.
    haleProvider: env("JUDGE_HALE_PROVIDER", "anthropic") as Provider,
    hale: env("JUDGE_HALE_MODEL", "claude-opus-5-5"),
    mercyProvider: env("JUDGE_MERCY_PROVIDER", "ollama") as Provider,
    mercy: env("JUDGE_MERCY_MODEL", "gpt-oss:120b"),
    /** Sprites connectors include OpenAI and TypeSafe but not OpenRouter, so Tim defaults to OpenAI. */
    ledgerProvider: env("JUDGE_LEDGER_PROVIDER", "openai") as Provider,
    ledger: env("JUDGE_LEDGER_MODEL", ({ openai: "gpt-5-mini", openrouter: "openai/gpt-oss-120b", ollama: "deepseek-v3.1:671b" } as Record<string, string>)[env("JUDGE_LEDGER_PROVIDER", "openai")] ?? "gpt-5-mini"),
    chiefProvider: env("CHIEF_JUSTICE_PROVIDER", "anthropic") as Provider,
    chief: env("CHIEF_JUSTICE_MODEL", "claude-opus-5-5"),
    crierProvider: env("CRIER_PROVIDER", "anthropic") as Provider,
    crier: env("CRIER_MODEL", "claude-opus-5-5"),
    /** If Dennis's writer fails (no credit, provider down), this one writes the message instead of the scripted lines. */
    crierBackupProvider: env("CRIER_BACKUP_PROVIDER", "anthropic") as Provider,
    crierBackup: env("CRIER_BACKUP_MODEL", "claude-sonnet-5-5"),
  },
};

export type Provider = "anthropic" | "ollama" | "openrouter" | "typesafe" | "openai" | "pinecone" | "fishaudio" | "github" | "elevenlabs" | "apify" | "sprites";
