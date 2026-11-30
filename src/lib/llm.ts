// Ask a model for a structured answer, whichever provider serves it.
// Every answer is validated against a Zod schema before anything uses it.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config, type Provider } from "../config.js";
import { available, connectorJson, endpoint } from "./connectors.js";
import { humanizeDeep } from "./humanize.js";

export interface AskOptions<S extends z.ZodType> {
  provider: Provider;
  model: string;
  system: string;
  prompt: string;
  schema: S;
  /** Canned answer used in stand-in mode, so tests and local runs work offline. */
  standin: () => z.infer<S>;
}

export interface AskResult<T> {
  value: T;
  provider: Provider;
  model: string;
  standin: boolean;
}

export async function ask<S extends z.ZodType>(o: AskOptions<S>): Promise<AskResult<z.infer<S>>> {
  // A judge whose connector is not connected yet reads from the script, and the page labels it "demo".
  if (config.mode === "standin" || !(await available(o.provider))) {
    return { value: o.schema.parse(o.standin()), provider: o.provider, model: "stand-in", standin: true };
  }
  const once = () =>
    o.provider === "anthropic" ? askAnthropic(o)
    : o.provider === "ollama" ? askOllama(o)
    : askOpenAICompatible(o);
  // Free and shared models get rate-limited or return malformed JSON now and then.
  // Try twice; if the model still fails, that line comes from a script and the page labels it "demo".
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      // Every answer is cleaned of machine-writing tells before anyone sees it (lib/humanize.ts).
      return { value: humanizeDeep(await once()), provider: o.provider, model: o.model, standin: false };
    } catch (err) {
      console.warn(`[llm] ${o.provider}/${o.model} attempt ${attempt} failed: ${String((err as Error).message ?? err).slice(0, 200)}`);
      if (attempt === 1) await new Promise((r) => setTimeout(r, 2500));
    }
  }
  return { value: o.schema.parse(o.standin()), provider: o.provider, model: "stand-in", standin: true };
}

let anthropicClient: Anthropic | null = null;
async function anthropic(): Promise<Anthropic> {
  if (anthropicClient) return anthropicClient;
  const { base } = await endpoint("anthropic");
  anthropicClient =
    config.mode === "gateway"
      ? // The gateway attaches the real credential; the SDK just needs a placeholder.
        new Anthropic({ baseURL: base, apiKey: "sprites-gateway" })
      : new Anthropic({ apiKey: config.keys.anthropic });
  return anthropicClient;
}

async function askAnthropic<S extends z.ZodType>(o: AskOptions<S>): Promise<z.infer<S>> {
  const client = await anthropic();
  const res = await client.beta.messages.parse({
    model: o.model,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: o.system,
    messages: [{ role: "user", content: o.prompt }],
    output_config: { effort: "medium", format: betaZodOutputFormat(o.schema) },
  });
  if (res.stop_reason === "refusal") throw new Error(`${o.model} declined to answer`);
  if (res.parsed_output == null) throw new Error(`${o.model} returned no parseable output`);
  return res.parsed_output as z.infer<S>;
}

async function askOllama<S extends z.ZodType>(o: AskOptions<S>): Promise<z.infer<S>> {
  const body = await connectorJson<{ message?: { content?: string } }>("ollama", "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: o.model,
      stream: false,
      format: z.toJSONSchema(o.schema),
      messages: [
        { role: "system", content: o.system },
        { role: "user", content: o.prompt },
      ],
    }),
  });
  return parseJson(o.schema, body.message?.content, o.model);
}

async function askOpenAICompatible<S extends z.ZodType>(o: AskOptions<S>): Promise<z.infer<S>> {
  const path = o.provider === "openrouter" || o.provider === "openai" ? "/v1/chat/completions" : "/chat/completions";
  const body = await connectorJson<{ choices?: Array<{ message?: { content?: string } }> }>(o.provider, path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: o.model,
      // Without a cap, OpenRouter prices every request as if the model could write its longest answer,
      // and turns it away when the balance is low. Every answer here fits well inside this.
      ...(o.provider === "openai" ? { max_completion_tokens: 2000 } : { max_tokens: 2000 }),
      response_format: {
        type: "json_schema",
        json_schema: { name: "answer", strict: true, schema: z.toJSONSchema(o.schema) },
      },
      messages: [
        { role: "system", content: `${o.system}\n\nReply with JSON only.` },
        { role: "user", content: o.prompt },
      ],
    }),
  });
  return parseJson(o.schema, body.choices?.[0]?.message?.content, o.model);
}

function parseJson<S extends z.ZodType>(schema: S, text: string | undefined, model: string): z.infer<S> {
  if (!text) throw new Error(`${model} returned an empty answer`);
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error(`${model} did not return JSON`);
  return schema.parse(JSON.parse(text.slice(start, end + 1)));
}
