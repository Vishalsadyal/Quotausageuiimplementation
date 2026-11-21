import { createHash } from "crypto";
import { groqChat, hasGroqKey } from "src/lib/groq";
import { cacheGet, cacheSet } from "src/lib/cache";
import { suggestJobTitles } from "src/lib/job-titles";

// Job titles for a CV: rules first (free, about 95% of CVs); Groq only when the rules come up short, and then
// with a tiny prompt (title line + top of the CV + a few skills, ~300 tokens in, ~80 out) on the small model,
// cached by what was asked so the same title is never asked twice. Groq slow, down or out of credits = the rule
// titles are used; a CV upload never waits more than 6 seconds for it.

const memo = new Map<string, string[]>();
const CACHE_DAYS = 30;

type Input = { given?: string; cvTitle?: string; skills?: string[]; years?: string | number; cvText?: string };

/** Rules are "weak" when they found fewer than 3 titles (no title on the CV, or a job outside the known families). */
const weak = (rule: string[]) => rule.length < 3;

export async function smartJobTitles(input: Input): Promise<{ titles: string[]; source: "rules" | "ai" | "cache" }> {
  const rule = suggestJobTitles(input);
  if (!weak(rule) || !hasGroqKey()) return { titles: rule, source: "rules" };

  const skills = (input.skills || []).slice(0, 10);
  // The top of a CV (name, title, summary) is enough to know the job; never the whole CV.
  const head = String(input.cvText || "")
    .replace(/\S+@\S+|\+?\d[\d\s-]{8,}\d/g, " ") // no email / phone in the prompt
    .replace(/\s+/g, " ")
    .slice(0, 500);
  // Same title + skills = same answer for everyone (shared cache); the CV text only counts when there is no title.
  const basis = `${(input.cvTitle || "").toLowerCase()}|${skills.join(",").toLowerCase()}${input.cvTitle ? "" : `|${head.slice(0, 200).toLowerCase()}`}`;
  const key = `jobtitles:${createHash("sha1").update(basis).digest("hex")}`;

  const hit = memo.get(key) || (await cacheGet<string[]>(key).catch(() => null));
  if (hit?.length) {
    memo.set(key, hit);
    return { titles: merge(rule, hit), source: "cache" };
  }

  try {
    const res = await groqChat(
      {
        model: "openai/gpt-oss-20b",
        reasoning_effort: "low",
        temperature: 0.2,
        max_tokens: 300,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You name job titles for an Indian job search (Naukri). Reply only JSON: {"titles":["..."]} with 4 short, common job titles (2-4 words each) this person should search for, most fitting first. No company names, no seniority words unless the CV says senior/lead.',
          },
          { role: "user", content: `Title on CV: ${input.cvTitle || "(none)"}\nYears: ${input.years || "?"}\nSkills: ${skills.join(", ") || "?"}\nCV start: ${head}` },
        ],
      },
      { signal: AbortSignal.timeout(6000), models: ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"] },
    );
    if (!res.ok) return { titles: rule, source: "rules" };
    const json = (await res.json().catch(() => null)) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const raw = json?.choices?.[0]?.message?.content || "";
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { titles?: unknown };
    const ai = (Array.isArray(parsed.titles) ? parsed.titles : [])
      .map((t) => String(t || "").replace(/\s+/g, " ").trim())
      .filter((t) => t.length >= 3 && t.length <= 50 && /^[A-Za-z0-9 .+#/&()-]+$/.test(t))
      .slice(0, 5);
    if (!ai.length) return { titles: rule, source: "rules" };
    memo.set(key, ai);
    await cacheSet(key, ai, CACHE_DAYS * 86400).catch(() => null);
    return { titles: merge(rule, ai), source: "ai" };
  } catch {
    return { titles: rule, source: "rules" };
  }
}

/** Agency / CV titles first (from the rules), then the AI ones, no repeats, at most 5. */
function merge(rule: string[], ai: string[]) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of [...rule, ...ai]) {
    const k = t.toLowerCase().replace(/[^a-z0-9+#]/g, "");
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= 5) break;
  }
  return out;
}
