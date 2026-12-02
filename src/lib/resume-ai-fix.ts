import { z } from "zod";
import { groqChat } from "src/lib/groq";
import { ACTION_VERBS } from "src/lib/ats-score";

/**
 * "Fix all with AI" for the resume page (POST /api/user/resume/ai-fix): every AI-fixable ATS tip in ONE model
 * call. Rewrites the user's own text only; the page applies it to the form (Undo, Save).
 *
 * Numbers: the model never picks them. Any number it writes that the user didn't is first turned into "[X]"
 * (inventNumbersGuard); each [X] is then filled with a realistic, conservative estimate by unit (fillEstimates:
 * 15-40%, 2-5 days, 500-5,000 users...) and listed in "estimated" for the user to review.
 * Skills: only ones already named in the user's own text are added.
 */

const KINDS = ["impact", "verbs", "format", "length", "keywords"] as const;

const jobSchema = z.object({
  title: z.string().max(200).default(""),
  company: z.string().max(200).default(""),
  description: z.array(z.string().max(600)).max(12).default([]),
});

export const aiFixBodySchema = z.object({
  kinds: z.array(z.enum(KINDS)).min(1).max(5),
  headline: z.string().max(200).default(""),
  summary: z.string().max(3000).default(""),
  skills: z.array(z.string().max(80)).max(80).default([]),
  experience: z.array(jobSchema).max(10).default([]),
  projects: z
    .array(z.object({ name: z.string().max(200).default(""), description: z.string().max(1500).default(""), technologies: z.array(z.string().max(60)).max(20).default([]) }))
    .max(10)
    .default([]),
});

const BULLET_RULES: Record<string, string> = {
  impact:
    "Show a measurable RESULT in each bullet (how much, how many, how fast, how much saved). Keep every number the user already wrote. Where a result needs a number you do not know, write the placeholder [X] (e.g. 'cut page load time by [X]%', 'used by [X] customers'). Never make up a number.",
  // The scorer counts DIFFERENT verbs from its list (src/lib/ats-score.ts), so ask for 8+ different ones from it.
  verbs: `Start every bullet with a strong past-tense action verb, using at least 8 DIFFERENT verbs across the resume, chosen from: ${ACTION_VERBS.filter((v) => !v.endsWith("ised")).map((v) => v[0].toUpperCase() + v.slice(1)).join(", ")}.`,
  format: "Remove first-person words (I, me, my) from every bullet.",
};

/**
 * Realistic, conservative estimates for the [X] the AI left, chosen by what follows the [X] ("%", "days",
 * "users"...). Modest on purpose: "boosted productivity by 100%" reads as made up to a recruiter, "by 25%" doesn't.
 * The same line always gets the same number (seeded by its text), so re-running doesn't shuffle them.
 * The page lists them as estimates for the user to check.
 */
const ESTIMATES: Array<[RegExp, string[]]> = [
  [/^\s*%/, ["15", "20", "25", "30", "35", "40"]],
  [/^\s*x\b/i, ["2", "3"]],
  [/^\s*ms\b/i, ["200", "300", "400"]],
  [/^\s*(seconds?|secs?)\b/i, ["2", "3", "5"]],
  [/^\s*(minutes?|mins?)\b/i, ["10", "15", "20"]],
  [/^\s*hours?\b/i, ["5", "8", "10"]],
  [/^\s*days?\b/i, ["2", "3", "5"]],
  [/^\s*weeks?\b/i, ["1", "2", "3"]],
  [/^\s*months?\b/i, ["1", "2", "3"]],
  [/^\s*\+?\s*(users?|customers?|clients?|visitors?|people|students?|members?|subscribers?|downloads?)\b/i, ["500", "1,000", "2,000", "5,000"]],
  [/^\s*\+?\s*(projects?|apps?|applications?|websites?|sites?|features?|modules?|services?|pages?|reports?|dashboards?)\b/i, ["3", "5", "8", "10"]],
  [/^\s*\+?\s*(engineers?|developers?|people|interns?|team members?)\b/i, ["3", "4", "5"]],
  [/^\s*(lakh|lakhs)\b/i, ["1", "2"]],
  [/^\s*k\b/i, ["5", "10", "20"]],
];

function seedOf(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** Replaces each [X] with an estimate; returns the line and the numbers it added. */
function fillEstimates(line: string): { line: string; values: string[] } {
  const values: string[] = [];
  let n = 0;
  const seed = seedOf(line);
  const out = line.replace(/\[X\]/g, (_m, offset: number) => {
    const after = line.slice(offset + 3, offset + 30);
    const options = ESTIMATES.find(([re]) => re.test(after))?.[1] || ["10", "15", "20"];
    const v = options[(seed + n++) % options.length];
    values.push(v);
    return v;
  });
  return { line: out, values };
}

/** Numbers the user already wrote (so the AI may repeat them). */
function knownNumbers(text: string) {
  return new Set((text.match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[,.]+$/, "")));
}

/** Any number the user didn't write becomes [X]: the AI can't put a made-up achievement on a resume. */
/** AI text cleaned for ATS: plain hyphens/quotes (the model writes U+2011 "‑" etc., which ATS may not read). */
function plain(text: string) {
  return text.replace(/[‐-―]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, " ");
}

function inventNumbersGuard(text: string, known: Set<string>) {
  return text.replace(/\d[\d,.]*/g, (n) => (known.has(n.replace(/[,.]+$/, "")) ? n : "[X]"));
}

export type AiFixInput = z.infer<typeof aiFixBodySchema>;
export type AiFixResult =
  | {
      ok: true;
      data: {
        experience?: string[][];
        summary?: string;
        projects?: Array<string | null>; // new description per project, null = unchanged
        newSkills: string[];
        estimated: Array<{ job: number; bullet: number; values: string[] }>; // job -1 = summary, -2 = project (bullet = index)
      };
    }
  | { ok: false; status: number; code: string; message: string };

export async function aiFixResume(input: AiFixInput): Promise<AiFixResult> {
  const { headline, summary, skills, experience, projects } = input;
  const kinds = new Set(input.kinds);
  const jobs = experience.map((j) => ({ ...j, description: j.description.map((d) => d.trim()).filter(Boolean) }));
  const hasBullets = jobs.some((j) => j.description.length > 0);
  const bulletRules = (["impact", "verbs", "format"] as const).filter((k) => kinds.has(k)).map((k) => BULLET_RULES[k]);
  // Too short: fuller bullets too (how it was done, with which of the tools already named), not only a summary.
  if (kinds.has("length")) {
    bulletRules.push("Make each bullet 18-28 words: add HOW it was done and WITH WHICH tools or technologies, using only tools named in the input.");
  }
  const doBullets = hasBullets && bulletRules.length > 0;
  const doSummary = kinds.has("length");
  const doSkills = kinds.has("keywords");
  // Too short: fuller project descriptions as well.
  const projs = projects.filter((p) => p.name.trim());
  const doProjects = kinds.has("length") && projs.length > 0;
  if (!doBullets && !doSummary && !doSkills) return { ok: false, status: 400, code: "NO_BULLETS", message: "Add at least one bullet point under Experience first." };

  const known = knownNumbers(
    [headline, summary, ...jobs.flatMap((j) => [j.title, j.company, ...j.description]), ...projs.flatMap((p) => [p.name, p.description])].join(" "),
  );

  const tasks = [
    doBullets &&
      `Rewrite the experience bullets: ${bulletRules.join(" ")} Keep the meaning, keep each bullet one line (max 30 words), and return the same number of jobs in the same order with the same number of bullets each.`,
    doSummary &&
      "Write a professional summary of 90-120 words (4 sentences) for the top of the resume, using only the headline, skills and experience given. No first person, no numbers the user didn't write.",
    doSkills &&
      "List the tools, technologies and skills NAMED in the headline, summary or bullets that are missing from the skills list (exact names as written in the input, max 15). Do not add anything not written in the input.",
    doProjects &&
      "Rewrite each project description to 30-45 words: what it does, how it was built, and with which of its listed technologies. Same projects, same order.",
  ].filter(Boolean);
  const format = [
    doBullets && '"experience": [{"bullets": ["...", "..."]}, ...]',
    doSummary && '"summary": "..."',
    doSkills && '"newSkills": ["..."]',
    doProjects && '"projects": [{"description": "..."}, ...]',
  ].filter(Boolean).join(", ");

  const res = await groqChat({
    model: "openai/gpt-oss-120b",
    reasoning_effort: "low",
    temperature: 0.3,
    max_tokens: 2200,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `You improve resume text for ATS and recruiters. ${tasks.join(" ")} Never add skills, tools, employers or facts that are not in the input. Reply with JSON only: {${format}}`,
      },
      {
        role: "user",
        content: JSON.stringify({
          headline,
          skills: skills.slice(0, 30),
          currentSummary: summary,
          experience: jobs.map((j) => ({ title: j.title, company: j.company, bullets: j.description })),
          ...(doProjects ? { projects: projs.map((p) => ({ name: p.name, description: p.description, technologies: p.technologies })) } : {}),
        }),
      },
    ],
  });
  if (!res.ok) return { ok: false, status: 502, code: "AI_FAILED", message: "AI is busy right now. Please try again in a minute." };
  const content = (await res.json())?.choices?.[0]?.message?.content || "";
  let out: { summary?: unknown; experience?: Array<{ bullets?: unknown }>; newSkills?: unknown; projects?: Array<{ description?: unknown }> };
  try {
    out = JSON.parse(content);
  } catch {
    return { ok: false, status: 502, code: "AI_BAD_JSON", message: "AI returned an unreadable answer. Please try again." };
  }

  // Same jobs, same bullet counts: anything the AI dropped or mangled keeps the user's original line.
  const rewritten = doBullets
    ? jobs.map((job, i) => {
        const aiBullets = Array.isArray(out.experience?.[i]?.bullets) ? (out.experience![i].bullets as unknown[]) : [];
        return job.description.map((orig, b) => {
          const line = String(aiBullets[b] ?? "").trim().replace(/^[•\-*]\s*/, "");
          return line.length >= 8 ? inventNumbersGuard(plain(line), known).slice(0, 300) : orig;
        });
      })
    : undefined;
  const aiSummary = doSummary ? plain(String(out.summary || "").trim()) : "";
  const newSummary = aiSummary.length >= 40 ? inventNumbersGuard(aiSummary, known).slice(0, 1200) : undefined;
  // Project descriptions, in the same order as the named projects (others unchanged = null).
  const projectDescs = doProjects
    ? projects.map((p) => {
        const i = projs.indexOf(p);
        const d = i >= 0 ? plain(String(out.projects?.[i]?.description ?? "").trim()) : "";
        return d.length >= 20 ? inventNumbersGuard(d, known).slice(0, 600) : null;
      })
    : undefined;
  // Skills: only ones really written in the user's own text and not listed yet (the AI can't add new claims).
  const ownText = [headline, summary, ...jobs.flatMap((j) => [j.title, ...j.description])].join(" ").toLowerCase();
  const have = new Set(skills.map((s) => s.toLowerCase()));
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const newSkills = doSkills && Array.isArray(out.newSkills)
    ? Array.from(new Set((out.newSkills as unknown[]).map((s) => String(s || "").trim()).filter((s) => s.length >= 2 && s.length <= 40)))
        .filter((s) => !have.has(s.toLowerCase()) && new RegExp(`(^|[^a-z0-9])${escape(s.toLowerCase())}($|[^a-z0-9])`).test(ownText))
        .slice(0, 15)
    : [];
  if (!rewritten && !newSummary && !newSkills.length && !projectDescs?.some(Boolean)) return { ok: false, status: 502, code: "AI_EMPTY", message: "AI could not improve this. Please try again." };

  // Fill every [X] with a realistic estimate (no questions for the user) and list them for review.
  const estimated: Array<{ job: number; bullet: number; values: string[] }> = [];
  const filled = rewritten?.map((bullets, job) =>
    bullets.map((line, bullet) => {
      if (!line.includes("[X]")) return line;
      const r = fillEstimates(line);
      estimated.push({ job, bullet, values: r.values });
      return r.line;
    }),
  );
  let summaryOut = newSummary;
  if (summaryOut?.includes("[X]")) {
    const r = fillEstimates(summaryOut);
    estimated.push({ job: -1, bullet: -1, values: r.values });
    summaryOut = r.line;
  }
  // Projects: job -2, bullet = project index.
  const projectsOut = projectDescs?.map((d, i) => {
    if (!d?.includes("[X]")) return d;
    const r = fillEstimates(d);
    estimated.push({ job: -2, bullet: i, values: r.values });
    return r.line;
  });
  return { ok: true, data: { experience: filled, summary: summaryOut, projects: projectsOut, newSkills, estimated } };
}
