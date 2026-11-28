// One way to reach every outside service.
//
// Inside a Sprite, calls go through the Sprites gateway:
//   https://api.sprites.dev/v1/gateway/<provider>/<connection_id>/<path>
// The gateway recognises the calling Sprite and attaches the stored credential,
// so no key ever lives on the box. Outside a Sprite we call the service directly
// with keys from .env.

import { config, type Provider } from "../config.js";

const GATEWAY = "https://api.sprites.dev/v1/gateway";

const DIRECT: Record<Provider, { base: () => string; headers: () => Record<string, string> }> = {
  github: {
    base: () => "https://api.github.com",
    headers: () => ({
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(config.keys.github ? { Authorization: `Bearer ${config.keys.github}` } : {}),
    }),
  },
  anthropic: {
    base: () => "https://api.anthropic.com",
    headers: () => ({ "x-api-key": config.keys.anthropic }),
  },
  ollama: {
    base: () => "https://ollama.com",
    headers: () => ({ Authorization: `Bearer ${config.keys.ollama}` }),
  },
  openrouter: {
    base: () => "https://openrouter.ai/api",
    headers: () => ({ Authorization: `Bearer ${config.keys.openrouter}` }),
  },
  openai: {
    base: () => "https://api.openai.com",
    headers: () => ({ Authorization: `Bearer ${config.keys.openai}` }),
  },
  typesafe: {
    base: () => config.typesafeBaseUrl,
    headers: () => ({ Authorization: `Bearer ${config.keys.typesafe}` }),
  },
  pinecone: {
    base: () => "https://api.pinecone.io",
    headers: () => ({ "Api-Key": config.pinecone.key }),
  },
  fishaudio: {
    base: () => "https://api.fish.audio",
    headers: () => ({ Authorization: `Bearer ${config.fish.key}` }),
  },
  elevenlabs: {
    base: () => "https://api.elevenlabs.io",
    headers: () => ({ "xi-api-key": config.elevenlabs.key }),
  },
  apify: {
    base: () => "https://api.apify.com",
    headers: () => ({ Authorization: `Bearer ${config.apifyToken}` }),
  },
  sprites: {
    base: () => "https://api.sprites.dev",
    headers: () => ({ Authorization: `Bearer ${config.spritesToken}` }),
  },
};

/** Whether a provider can be reached at all in this mode (connected connector, or a local key). */
export async function available(provider: Provider): Promise<boolean> {
  if (config.mode === "standin" && provider !== "github") return false;
  if (provider === "sprites" && config.spritesToken) return true;
  if (config.mode === "gateway") {
    try { return (await loadGateway()).has(provider); } catch { return false; }
  }
  const key: Record<Provider, string> = {
    github: "always", anthropic: config.keys.anthropic, ollama: config.keys.ollama, openrouter: config.keys.openrouter,
    typesafe: config.keys.typesafe, openai: config.keys.openai, pinecone: config.pinecone.key && config.pinecone.indexHost, fishaudio: config.fish.key, elevenlabs: config.elevenlabs.key, apify: config.apifyToken, sprites: config.spritesToken,
  };
  return Boolean(key[provider]);
}

// Names a provider might have in the gateway list.
const SLUG_HINTS: Record<Provider, string[]> = {
  github: ["github"],
  anthropic: ["anthropic"],
  ollama: ["ollama"],
  openrouter: ["openrouter"],
  typesafe: ["typesafe"],
  openai: ["openai"],
  pinecone: ["pinecone"],
  fishaudio: ["fishaudio", "fish-audio", "fish audio", "fish.audio", "fish"],
  elevenlabs: ["elevenlabs"],
  apify: ["apify"],
  sprites: ["sprites"],
};

let gatewayBases: Map<Provider, string> | null = null;
let gatewayLoadedAt = 0;
const GATEWAY_TTL_MS = 60_000;

/** Reads GET /v1/gateway/list and remembers each connected provider's base URL for a minute,
 *  so a connector connected in the dashboard starts working without a restart. */
async function loadGateway(): Promise<Map<Provider, string>> {
  if (gatewayBases && Date.now() - gatewayLoadedAt < GATEWAY_TTL_MS) return gatewayBases;
  const res = await fetch(`${GATEWAY}/list`);
  if (!res.ok) throw new Error(`Sprites gateway list failed: ${res.status} ${await res.text()}`);
  const body: unknown = await res.json();
  const entries: Array<Record<string, unknown>> = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.gateway_base_url === "string") entries.push(o);
      Object.values(o).forEach(walk);
    }
  };
  walk(body);
  const map = new Map<Provider, string>();
  for (const p of Object.keys(SLUG_HINTS) as Provider[]) {
    const override = process.env[`GATEWAY_SLUG_${p.toUpperCase()}`];
    const hints = override ? [override] : SLUG_HINTS[p];
    const hit = entries.find((e) => {
      const url = String(e.gateway_base_url).toLowerCase();
      // Custom API connectors carry the name the user gave them, so match on every name field.
      const names = [e.provider, e.name, e.slug, e.display_name, e.provider_account_name].map((x) => String(x ?? "").toLowerCase());
      return hints.some((h) => names.some((n) => n === h || (n.includes(h) && n !== "custom_api")) || url.includes(`/gateway/${h}`));
    });
    if (hit) map.set(p, String(hit.gateway_base_url).replace(/\/$/, ""));
  }
  gatewayBases = map;
  gatewayLoadedAt = Date.now();
  return map;
}

/** Base URL and headers for a provider in the current mode. */
export async function endpoint(provider: Provider): Promise<{ base: string; headers: Record<string, string> }> {
  // The Sprites API itself is reached with a token when one is set; otherwise through a Custom API connector.
  if (provider === "sprites" && config.spritesToken) return { base: DIRECT.sprites.base(), headers: DIRECT.sprites.headers() };
  if (config.mode === "gateway") {
    const base = (await loadGateway()).get(provider);
    // Public GitHub data can be read without a connector (at a lower rate limit).
    if (!base && provider === "github") return { base: DIRECT.github.base(), headers: DIRECT.github.headers() };
    if (!base) throw new Error(`No Sprites connector is connected for "${provider}". Connect it in the Fly.io dashboard.`);
    return { base, headers: {} };
  }
  return { base: DIRECT[provider].base(), headers: DIRECT[provider].headers() };
}

export async function connectorFetch(provider: Provider, path: string, init: RequestInit = {}): Promise<Response> {
  const { base, headers } = await endpoint(provider);
  return fetch(`${base}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  });
}

export async function connectorJson<T>(provider: Provider, path: string, init: RequestInit = {}): Promise<T> {
  const res = await connectorFetch(provider, path, init);
  if (!res.ok) throw new Error(`${provider} ${path} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}
