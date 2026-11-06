// Groq chat request that survives a model's daily token limit.
//
// Groq counts tokens per model, per day, for the whole account (free tier: 200,000/day for gpt-oss-120b).
// Every AI feature here shares one key, so a busy day of extension answers used to leave resume uploads
// and keyword profiles with nothing. On a 429 (rate limit) this retries the same request on the next
// model, which has its own daily allowance. It also moves on when a model can't produce valid JSON
// (400 json_validate_failed, which gpt-oss-20b does now and then on long prompts). Other errors are
// returned as they are.
//
// Several keys from SEPARATE Groq accounts (GROQ_API_KEY, GROQ_API_KEY1, GROQ_API_KEY2, ...) are used in
// rotation: each request starts on the next key, and on a limit the same model is tried on the other
// keys before dropping to a weaker model. Keys from the same account share one limit and add nothing.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// Every GROQ_API_KEY<number> in the environment, found automatically: GROQ_API_KEY first, then
// GROQ_API_KEY1, GROQ_API_KEY2, GROQ_API_KEY3, ... in number order. Gaps are fine (1, 2, 5 works) and
// there is no upper limit. To add an account, add the next GROQ_API_KEYn and restart / redeploy.
// Empty values and the same key twice are skipped.
function groqKeys(extra?: string): string[] {
  const keys: string[] = [];
  const add = (k?: string) => { const v = (k || "").trim(); if (v && !keys.includes(v)) keys.push(v); };
  add(extra);
  add(process.env.GROQ_API_KEY);
  Object.keys(process.env)
    .map((name) => ({ name, n: name.match(/^GROQ_API_KEY(\d+)$/)?.[1] }))
    .filter((e): e is { name: string; n: string } => Boolean(e.n))
    .sort((a, b) => Number(a.n) - Number(b.n))
    .forEach((e) => add(process.env[e.name]));
  return keys;
}

// Round-robin start, so the load spreads over the accounts instead of always draining the first one.
let nextKeyIndex = 0;
function rotatedKeys(extra?: string): string[] {
  const pool = groqKeys(extra);
  if (pool.length === 0) return [""];
  const start = nextKeyIndex++ % pool.length;
  return [...pool.slice(start), ...pool.slice(0, start)];
}

/** True when at least one Groq key is set (GROQ_API_KEY or any GROQ_API_KEY<number>). */
export function hasGroqKey(): boolean {
  return groqKeys().length > 0;
}

const isLimited = (status: number) => status === 429 || status === 413;

/**
 * Whisper transcription with the same key rotation. Only the account changes on a limit: the model is
 * kept, then whisper-large-v3 is tried if the turbo model is limited on every key.
 */
export async function groqTranscribe(
  form: FormData,
  opts: { signal?: AbortSignal; models?: readonly string[] } = {},
): Promise<Response> {
  const first = String(form.get("model") || "whisper-large-v3-turbo");
  const models = [first, ...(opts.models ?? ["whisper-large-v3-turbo", "whisper-large-v3"]).filter((m) => m !== first)];
  const keys = rotatedKeys();
  let last: Response | null = null;
  for (const model of models) {
    form.set("model", model);
    for (const [i, apiKey] of keys.entries()) {
      last = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: opts.signal,
      });
      if (!isLimited(last.status)) return last;
      console.warn(`Groq ${model} rate limited (${last.status}) on key ${i + 1}/${keys.length}`);
    }
  }
  return last as Response;
}

// Best first. Checked against this account's model list on 2026-11-05 (llama-3.3-70b is not on it).
// qwen is fast but reads long resumes less completely, so it is the last resort.
export const GROQ_FALLBACK_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
] as const;

// For long JSON (a whole resume, a keyword profile). qwen's 1000 output tokens per minute cuts these off
// mid-way, and a half-read resume would replace good data, so it is left out: better to fail and say so.
export const LONG_OUTPUT_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"] as const;

// Request options only some models accept; dropped for the others so the fallback doesn't fail with 400.
const GPT_OSS_ONLY = ["reasoning_effort"];

// Free-tier tokens per minute for the backup models. Groq counts a request as prompt + max_tokens, so a
// resume read asking for 8192 output tokens is refused (413) before it runs. qwen also caps OUTPUT at
// 1000 tokens per minute.
const FALLBACK_LIMITS: Record<string, { tpm: number; maxOutput?: number }> = {
  "openai/gpt-oss-20b": { tpm: 8000 },
  "qwen/qwen3.8-27b": { tpm: 8000, maxOutput: 1000 },
};

// About 3.5 characters per token for English text; rounded up so the estimate errs on the safe side.
function estimateTokens(messages: unknown): number {
  const text = Array.isArray(messages)
    ? messages.map((m) => String((m as { content?: unknown })?.content ?? "")).join("\n")
    : "";
  return Math.ceil(text.length / 3.5) + 50;
}

// Shrinks a request so a backup model accepts it: max_tokens fits under the per-minute limit, and the
// model thinks briefly (gpt-oss spent ~5,000 of 6,400 output tokens reasoning on a resume).
function fitFallbackRequest(payload: Record<string, unknown>, model: string) {
  const limits = FALLBACK_LIMITS[model];
  if (!limits) return;
  if (model.startsWith("openai/gpt-oss")) payload.reasoning_effort = "low";
  const room = limits.tpm - estimateTokens(payload.messages) - 200;
  const asked = typeof payload.max_tokens === "number" ? payload.max_tokens : 4096;
  payload.max_tokens = Math.max(256, Math.min(asked, room, limits.maxOutput ?? Infinity));
}

export async function groqChat(
  body: Record<string, unknown>,
  // fetchImpl: tests pass a fake fetch.
  opts: { apiKey?: string; signal?: AbortSignal; models?: readonly string[]; fetchImpl?: typeof fetch } = {},
): Promise<Response> {
  const doFetch = opts.fetchImpl ?? fetch;
  const keys = rotatedKeys(opts.apiKey);
  const first = typeof body.model === "string" ? body.model : GROQ_FALLBACK_MODELS[0];
  const models = [first, ...(opts.models ?? GROQ_FALLBACK_MODELS).filter((m) => m !== first)];

  let last: Response | null = null;
  for (const model of models) {
    const payload: Record<string, unknown> = { ...body, model };
    if (model !== first) fitFallbackRequest(payload, model);
    if (!model.startsWith("openai/gpt-oss")) for (const key of GPT_OSS_ONLY) delete payload[key];

    let badJson = false;
    for (const [i, apiKey] of keys.entries()) {
      last = await doFetch(GROQ_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: opts.signal,
      });
      // 429 = over a limit now; 413 = this request alone is bigger than the model's per-minute limit.
      // Either way the next account may still have room on the same model.
      if (isLimited(last.status)) {
        console.warn(`Groq ${model} rate limited (${last.status}) on key ${i + 1}/${keys.length}`);
        continue;
      }
      if (last.status === 400 && model !== models[models.length - 1]) {
        const text = await last.clone().text().catch(() => "");
        if (text.includes("json_validate_failed")) {
          // The model's fault, not the account's: another key would fail the same way.
          console.warn(`Groq ${model} returned invalid JSON, trying the next model`);
          badJson = true;
          break;
        }
      }
      return last;
    }
    if (!badJson) console.warn(`Groq ${model} is limited on every key, trying the next model`);
  }
  return last as Response;
}
