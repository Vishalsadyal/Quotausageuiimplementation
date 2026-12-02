import { ACTION_VERBS, type AtsCheck } from "src/lib/ats-score";

/**
 * Clicking an ATS tip ("+12 Measurable results ...") jumps to the form field that fixes it: switches the
 * editor tab (ResumeDataForm's data-resume-tab buttons), then scrolls to, focuses and briefly highlights the
 * field. Fields are found by their placeholders in ResumeDataForm / ExperienceEditor / ProjectsEditor /
 * EducationEditor / SkillsInput; when a section has no entry yet, its "Add ..." button gets the focus.
 */

type Tab = "personal" | "summary" | "skills" | "experience" | "projects" | "education";

const SEL = {
  email: 'input[placeholder="Email"]',
  phone: 'input[placeholder="Phone Number"]',
  linkedin: 'input[placeholder^="https://linkedin"]',
  summary: 'textarea[placeholder^="Write 2-4 sentences"]',
  skill: 'input[placeholder="Type and press Enter..."]',
  bullet: 'input[placeholder^="Describe key achievement"]',
  jobTitle: 'input[placeholder="e.g. Full Stack Developer"]',
  project: 'input[placeholder="e.g. Social Media Clones"]',
  degree: 'input[placeholder^="e.g. B.Tech"]',
};

const verbStart = new RegExp(`^(${ACTION_VERBS.join("|")})\\b`, "i");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buttonWithText(root: ParentNode, ...texts: string[]) {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>("button"));
  for (const t of texts) {
    const b = buttons.find((x) => x.textContent?.trim().includes(t));
    if (b) return b;
  }
  return null;
}

function flash(el: HTMLElement) {
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
  const prev = { outline: el.style.outline, offset: el.style.outlineOffset, transition: el.style.transition };
  el.style.transition = "outline-color 300ms";
  el.style.outline = "3px solid #f59e0b";
  el.style.outlineOffset = "2px";
  window.setTimeout(() => {
    el.style.outline = prev.outline;
    el.style.outlineOffset = prev.offset;
    el.style.transition = prev.transition;
  }, 2200);
}

async function openTab(root: ParentNode, tab: Tab) {
  const btn = root.querySelector<HTMLButtonElement>(`[data-resume-tab="${tab}"]`);
  if (btn && !btn.className.includes("gradient-primary")) {
    btn.click();
    await wait(60); // let React render the tab's fields
  }
}

/** Which tab and which field fix this check. */
function plan(check: AtsCheck): Array<{ tab: Tab; find: (root: ParentNode) => HTMLElement | null }> {
  const q = (sel: string) => (root: ParentNode) => root.querySelector<HTMLElement>(sel);
  const empty = (sel: string) => (root: ParentNode) => {
    const el = root.querySelector<HTMLInputElement>(sel);
    return el && !el.value.trim() ? el : null;
  };
  const bullets = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLInputElement>(SEL.bullet));
  const experience = (pick: (b: HTMLInputElement[]) => HTMLElement | undefined) => ({
    tab: "experience" as Tab,
    find: (root: ParentNode) =>
      pick(bullets(root)) ||
      bullets(root).find((b) => !b.value.trim()) ||
      buttonWithText(root, "Add bullet point", "Add First Experience", "Add Role") ||
      root.querySelector<HTMLElement>(SEL.jobTitle),
  });

  switch (check.id) {
    case "contact":
      return [
        { tab: "personal", find: empty(SEL.email) },
        { tab: "personal", find: empty(SEL.phone) },
        { tab: "personal", find: empty(SEL.linkedin) },
        { tab: "personal", find: q(SEL.phone) },
      ];
    case "sections": {
      const missing = (check.tip.split("Missing:")[1] || "").toLowerCase();
      const steps: Array<{ tab: Tab; find: (root: ParentNode) => HTMLElement | null }> = [];
      if (missing.includes("summary")) steps.push({ tab: "summary", find: q(SEL.summary) });
      if (missing.includes("skills")) steps.push({ tab: "skills", find: q(SEL.skill) });
      if (missing.includes("experience")) steps.push(experience(() => undefined));
      if (missing.includes("projects")) steps.push({ tab: "projects", find: (r) => r.querySelector<HTMLElement>(SEL.project) || buttonWithText(r, "Add First Project", "Add Project") });
      if (missing.includes("education")) steps.push({ tab: "education", find: (r) => r.querySelector<HTMLElement>(SEL.degree) || buttonWithText(r, "Add First Education", "Add Education") });
      return steps;
    }
    case "length":
      return [
        { tab: "summary", find: (r) => { const t = r.querySelector<HTMLTextAreaElement>(SEL.summary); return t && t.value.trim().length < 250 ? t : null; } },
        experience((b) => b[b.length - 1]),
      ];
    case "impact":
      // A bullet without a number in it.
      return [experience((b) => b.find((x) => x.value.trim() && !/\d/.test(x.value)))];
    case "verbs":
      // A bullet that doesn't start with an action verb.
      return [experience((b) => b.find((x) => x.value.trim() && !verbStart.test(x.value.trim())))];
    case "format":
      return [experience((b) => b.find((x) => /\b(I|me|my)\b/.test(x.value)))];
    case "keywords":
      return [{ tab: "skills", find: q(SEL.skill) }];
    case "placeholders": {
      // "[X]" left by Fix with AI: the first bullet (or the summary) that still has one, with [X] selected.
      const withX = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
        const at = el?.value.indexOf("[X]") ?? -1;
        if (!el || at < 0) return null;
        window.setTimeout(() => el.setSelectionRange(at, at + 3), 0);
        return el;
      };
      return [
        { tab: "experience", find: (r) => withX(Array.from(r.querySelectorAll<HTMLInputElement>(SEL.bullet)).find((b) => b.value.includes("[X]")) || null) },
        { tab: "summary", find: (r) => withX(r.querySelector<HTMLTextAreaElement>(SEL.summary)) },
      ];
    }
    default:
      return [];
  }
}

export async function focusAtsField(root: HTMLElement | null, check: AtsCheck) {
  if (!root) return;
  for (const step of plan(check)) {
    await openTab(root, step.tab);
    const el = step.find(root);
    if (el) {
      flash(el);
      return;
    }
  }
}
