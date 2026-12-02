import { escapeHtml as e, wrap, type ResumeData } from "./resume-templates";

/**
 * 12 more resume designs (15 with Classic, Modern Split and Professional in resume-templates.ts).
 * One renderer, many styles: every design shows the same data the same way, only the look changes,
 * so a fix to (say) the experience block reaches all of them. Text stays real text (no images,
 * no tables for layout) so ATS parsers can read it.
 */

type Section = "summary" | "skills" | "experience" | "projects" | "education";

type Style = {
  layout: "single" | "header" | "sidebar-left" | "sidebar-right";
  font: string;
  accent: string; // 6-digit hex
  ink?: string;
  muted?: string;
  base?: number; // body font size, pt
  align?: "left" | "center";
  heading: "underline" | "bar" | "caps" | "band" | "double" | "leftbar" | "mono";
  skills: "chips" | "inline" | "columns" | "grouped";
  order?: Section[];
  timeline?: boolean;
  nameSize?: number;
  nameWeight?: number;
  nameUpper?: boolean;
  headerBg?: string;
  headerInk?: string;
  sideBg?: string;
  sideInk?: string;
  sideAccent?: string;
  pad?: string;
};

const DEFAULT_ORDER: Section[] = ["summary", "skills", "experience", "projects", "education"];

const tint = (hex: string, alpha = "1a") => `${hex}${alpha}`;

function contactItems(d: ResumeData, linkColor: string) {
  return [
    d.currentCity && e(d.currentCity),
    d.phone && e(d.phone),
    d.email && e(d.email),
    d.linkedinUrl && `<a href="${e(d.linkedinUrl)}" style="color:${linkColor};text-decoration:none">LinkedIn</a>`,
    d.portfolioUrl && `<a href="${e(d.portfolioUrl)}" style="color:${linkColor};text-decoration:none">Portfolio</a>`,
  ].filter(Boolean) as string[];
}

function heading(title: string, st: Style, ink = st.ink || "#111") {
  const base = st.base || 10;
  const common = `font-size:${base + 0.5}pt;font-weight:700;margin:18px 0 8px;`;
  switch (st.heading) {
    case "underline":
      return `<h2 style="${common}text-transform:uppercase;letter-spacing:.6px;color:${st.accent};padding-bottom:3px;border-bottom:1.5px solid ${st.accent}">${title}</h2>`;
    case "bar":
      return `<h2 style="${common}text-transform:uppercase;letter-spacing:.8px;color:${ink}"><span style="display:inline-block;width:20px;height:3px;background:${st.accent};vertical-align:middle;margin-right:8px"></span>${title}</h2>`;
    case "caps":
      return `<h2 style="${common}font-size:${base - 0.5}pt;text-transform:uppercase;letter-spacing:1.5px;color:${st.muted || "#777"};font-weight:600">${title}</h2>`;
    case "band":
      return `<h2 style="${common}text-transform:uppercase;letter-spacing:.8px;color:${st.accent};background:${tint(st.accent)};padding:4px 10px;border-radius:3px">${title}</h2>`;
    case "double":
      return `<h2 style="${common}text-transform:uppercase;letter-spacing:2px;color:${ink};text-align:center;border-top:1px solid ${st.accent};border-bottom:1px solid ${st.accent};padding:3px 0">${title}</h2>`;
    case "leftbar":
      return `<h2 style="${common}text-transform:uppercase;letter-spacing:.6px;color:${ink};border-left:4px solid ${st.accent};padding-left:8px">${title}</h2>`;
    case "mono":
      // Code look from the font and a dashed rule only: the heading text stays a plain standard word for ATS.
      return `<h2 style="${common}font-family:Consolas,'Courier New',monospace;color:${ink};padding-bottom:3px;border-bottom:1.5px dashed ${st.accent}">${title}</h2>`;
  }
}

function skillsBody(d: ResumeData, st: Style, ink: string) {
  const s = d.skills;
  const all = [...s.frontend, ...s.backend, ...s.other];
  if (!all.length) return "";
  switch (st.skills) {
    case "chips":
      return `<div style="line-height:2">${all
        .map((sk) => `<span style="display:inline-block;line-height:1.4;margin:0 2px 4px 0;padding:2px 9px;border-radius:999px;font-size:8.5pt;background:${tint(st.accent)};color:${ink};border:1px solid ${tint(st.accent, "40")}">${e(sk)}</span>`)
        .join(" ")}</div>`;
    case "inline":
      return `<p style="color:${ink}">${all.map(e).join(` <span style="color:${st.accent}">&middot;</span> `)}</p>`;
    case "columns":
      return `<ul style="columns:3;column-gap:18px;margin:0 0 0 16px;color:${ink}">${all.map((sk) => `<li style="margin:0 0 2px">${e(sk)}</li>`).join("")}</ul>`;
    case "grouped": {
      const groups: Array<[string, string[]]> = [["Frontend", s.frontend], ["Backend", s.backend], ["Tools & other", s.other]];
      return groups
        .filter(([, list]) => list.length)
        .map(([label, list]) => `<p style="margin:0 0 3px;color:${ink}"><strong>${label}:</strong> ${list.map(e).join(", ")}</p>`)
        .join("");
    }
  }
}

function dates(start?: string, end?: string) {
  if (!start && !end) return "";
  return `${e(start || "")}${start ? " – " : ""}${e(end || "Present")}`;
}

function experienceBody(d: ResumeData, st: Style, ink: string) {
  const muted = st.muted || "#666";
  return d.experience
    .map((job) => {
      const inner = `
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline">
        <h3 style="font-size:${(st.base || 10) + 0.5}pt;color:${ink}">${e(job.title)}&nbsp;</h3>
        <span style="font-size:8.5pt;color:${muted};white-space:nowrap">${dates(job.startDate, job.endDate)}</span>
      </div>
      <div style="color:${st.accent};font-weight:600;margin:0 0 3px">${e(job.company)}${job.location ? `<span style="color:${muted};font-weight:400"> &middot; ${e(job.location)}</span>` : ""}</div>
      ${job.description?.length ? `<ul style="margin:2px 0 0 16px;color:${ink}">${job.description.map((x) => `<li style="margin:0 0 2px">${e(x)}</li>`).join("")}</ul>` : ""}`;
      return st.timeline
        ? `<div style="position:relative;padding:0 0 12px 18px;border-left:2px solid ${tint(st.accent, "55")};margin-left:5px"><span style="position:absolute;left:-7px;top:3px;width:12px;height:12px;border-radius:50%;background:${st.accent};border:2px solid #fff"></span>${inner}</div>`
        : `<div style="margin:0 0 12px">${inner}</div>`;
    })
    .join("");
}

function projectsBody(d: ResumeData, st: Style, ink: string) {
  const muted = st.muted || "#666";
  return d.projects
    .map(
      (p) => `<div style="margin:0 0 10px">
      <h3 style="font-size:${(st.base || 10) + 0.5}pt;color:${ink}">${e(p.name)}${p.link ? ` <a href="${e(p.link)}" style="color:${st.accent};font-size:8.5pt;text-decoration:none">Link</a>` : ""}</h3>
      ${p.description ? `<p style="margin:2px 0;color:${ink}">${e(p.description)}</p>` : ""}
      ${p.technologies?.length ? `<div style="font-size:8.5pt;color:${muted}">${p.technologies.map(e).join(" &bull; ")}</div>` : ""}
    </div>`,
    )
    .join("");
}

function educationBody(d: ResumeData, st: Style, ink: string) {
  const muted = st.muted || "#666";
  return d.education
    .map(
      (ed) => `<div style="margin:0 0 7px;color:${ink}">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline">
        <strong>${e(ed.degree)}${ed.field ? ` in ${e(ed.field)}` : ""}&nbsp;</strong>
        <span style="font-size:8.5pt;color:${muted};white-space:nowrap">${e(ed.endDate || "")}</span>
      </div>
      <div style="color:${muted}">${e(ed.institution)}${ed.location ? ` &middot; ${e(ed.location)}` : ""}</div>
    </div>`,
    )
    .join("");
}

const TITLES: Record<Section, string> = {
  summary: "Summary",
  skills: "Skills",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
};

function section(name: Section, d: ResumeData, st: Style, ink = st.ink || "#111") {
  let body = "";
  if (name === "summary") body = d.summary ? `<p style="color:${ink};line-height:1.5">${e(d.summary)}</p>` : "";
  if (name === "skills") body = skillsBody(d, st, ink);
  if (name === "experience") body = experienceBody(d, st, ink);
  if (name === "projects") body = projectsBody(d, st, ink);
  if (name === "education") body = educationBody(d, st, ink);
  return body ? `${heading(TITLES[name], st, ink)}${body}` : "";
}

function nameBlock(d: ResumeData, st: Style, ink: string, accent: string, align = st.align || "left") {
  const name = st.nameUpper ? e(d.name).toUpperCase() : e(d.name);
  return `<h1 style="font-size:${st.nameSize || 22}pt;font-weight:${st.nameWeight || 700};color:${ink};letter-spacing:${st.nameUpper ? "2px" : ".2px"};text-align:${align};line-height:1.15">${name}</h1>
  ${d.headline ? `<div style="font-size:${(st.base || 10) + 1.5}pt;color:${accent};margin:3px 0 6px;text-align:${align}">${e(d.headline)}</div>` : ""}`;
}

function render(st: Style) {
  return (d: ResumeData): string => {
    const ink = st.ink || "#111";
    const muted = st.muted || "#666";
    const order = st.order || DEFAULT_ORDER;
    const pad = st.pad || "40px 48px";
    const css = `html,body{font-family:${st.font};font-size:${st.base || 10}pt;color:${ink}}h3{font-weight:700}`;

    if (st.layout === "single" || st.layout === "header") {
      const align = st.align || "left";
      const contacts = contactItems(d, st.layout === "header" ? st.headerInk || "#fff" : st.accent);
      const contactLine = (color: string) =>
        // Plain text with " | " between items: a flex row would glue them into one word in PDF text.
        `<div style="font-size:9pt;color:${color};text-align:${align}">${contacts.join(" &nbsp;|&nbsp; ")}</div>`;
      const top =
        st.layout === "header"
          ? `<div style="background:${st.headerBg};padding:32px 48px 26px">${nameBlock(d, st, st.headerInk || "#fff", st.sideAccent || st.headerInk || "#fff", align)}${contactLine(st.headerInk || "#fff")}</div>`
          : `<div style="padding-bottom:6px">${nameBlock(d, st, ink, st.accent, align)}${contactLine(muted)}</div>`;
      const body = order.map((s) => section(s, d, st)).join("");
      return wrap(
        d,
        st.layout === "header"
          ? `<div style="max-width:816px;margin:0 auto">${top}<div style="padding:10px 48px 36px">${body}</div></div>`
          : `<div style="max-width:816px;margin:0 auto;padding:${pad}">${top}${body}</div>`,
        css,
      );
    }

    // Sidebar layouts: contact, skills and education in the side column; the rest in the main one.
    const sideInk = st.sideInk || "#fff";
    const sideSt: Style = { ...st, accent: st.sideAccent || st.accent, muted: sideInk, heading: st.heading === "mono" ? "caps" : st.heading };
    const left = st.layout === "sidebar-left";
    const side = `<div style="width:250px;flex-shrink:0;background:${st.sideBg};color:${sideInk};padding:36px 22px">
      ${left ? `<div style="margin-bottom:14px">${nameBlock(d, { ...st, nameSize: (st.nameSize || 22) - 4 }, sideInk, st.sideAccent || sideInk)}</div>` : ""}
      ${heading("Contact", sideSt, sideInk)}
      <div style="font-size:9pt;line-height:1.7">${contactItems(d, st.sideAccent || sideInk).map((c) => `<div>${c}</div>`).join("")}</div>
      ${section("skills", d, { ...sideSt, skills: st.skills === "columns" ? "inline" : st.skills }, sideInk)}
      ${section("education", d, sideSt, sideInk)}
    </div>`;
    const main = `<div style="flex:1;padding:36px 34px">
      ${left ? "" : `<div style="margin-bottom:6px">${nameBlock(d, st, ink, st.accent)}</div>`}
      ${order.filter((s) => s !== "skills" && s !== "education").map((s) => section(s, d, st)).join("")}
    </div>`;
    return wrap(
      d,
      `<div style="display:flex;min-height:1056px;max-width:816px;margin:0 auto">${left ? side + main : main + side}</div>`,
      css,
    );
  };
}

const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "Arial,Helvetica,sans-serif";
const MODERN = "'Segoe UI',Roboto,Arial,sans-serif";

export const EXTRA_TEMPLATES: Array<{ id: string; name: string; description: string; render: (d: ResumeData) => string }> = [
  {
    id: "executive",
    name: "Executive",
    description: "Centered serif name, navy rules, built for senior roles",
    render: render({ layout: "single", font: SERIF, accent: "#1e3a5f", align: "center", heading: "underline", skills: "inline", nameSize: 24 }),
  },
  {
    id: "harvard",
    name: "Harvard",
    description: "The classic campus-placement format, plain and fully ATS-safe",
    render: render({ layout: "single", font: "'Times New Roman',Times,serif", accent: "#000000", align: "center", heading: "double", skills: "grouped", base: 10.5, nameUpper: true, nameSize: 18 }),
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Lots of white space, quiet grey headings",
    render: render({ layout: "single", font: MODERN, accent: "#111827", muted: "#6b7280", heading: "caps", skills: "inline", nameWeight: 300, nameSize: 26, pad: "52px 60px" }),
  },
  {
    id: "compact",
    name: "Compact",
    description: "Dense one-pager that fits a lot on a single page",
    render: render({ layout: "single", font: SANS, accent: "#111111", heading: "underline", skills: "columns", base: 9, nameSize: 18, pad: "28px 36px" }),
  },
  {
    id: "elegant",
    name: "Elegant",
    description: "Serif with a burgundy accent bar on each section",
    render: render({ layout: "single", font: SERIF, accent: "#7f1d1d", heading: "leftbar", skills: "inline", nameSize: 26 }),
  },
  {
    id: "tech",
    name: "Developer",
    description: "Code-style headings and skill chips for tech roles",
    render: render({ layout: "single", font: MODERN, accent: "#059669", heading: "mono", skills: "chips", order: ["summary", "skills", "projects", "experience", "education"] }),
  },
  {
    id: "fresher",
    name: "Fresher",
    description: "Education and projects first, for students and new grads",
    render: render({ layout: "single", font: MODERN, accent: "#16a34a", heading: "band", skills: "chips", order: ["summary", "education", "skills", "projects", "experience"] }),
  },
  {
    id: "timeline",
    name: "Timeline",
    description: "Career shown as a timeline with purple markers",
    render: render({ layout: "single", font: MODERN, accent: "#7c3aed", heading: "bar", skills: "chips", timeline: true }),
  },
  {
    id: "corporate",
    name: "Corporate",
    description: "Charcoal header with a gold accent",
    render: render({ layout: "header", font: SANS, accent: "#b45309", heading: "bar", skills: "grouped", headerBg: "#1f2937", headerInk: "#ffffff", sideAccent: "#fbbf24" }),
  },
  {
    id: "creative",
    name: "Creative",
    description: "Coral header and rounded skill chips",
    render: render({ layout: "header", font: MODERN, accent: "#e11d48", heading: "band", skills: "chips", headerBg: "linear-gradient(90deg,#f43f5e,#fb923c)", headerInk: "#ffffff" }),
  },
  {
    id: "teal-sidebar",
    name: "Teal Sidebar",
    description: "Teal side column for contact, skills and education",
    render: render({ layout: "sidebar-left", font: MODERN, accent: "#0f766e", heading: "leftbar", skills: "inline", sideBg: "#134e4a", sideInk: "#e6fffa", sideAccent: "#5eead4" }),
  },
  {
    id: "slate-right",
    name: "Slate Right",
    description: "Name up top, slate side column on the right",
    render: render({ layout: "sidebar-right", font: SANS, accent: "#334155", heading: "underline", skills: "grouped", sideBg: "#f1f5f9", sideInk: "#1e293b", sideAccent: "#475569" }),
  },
];
