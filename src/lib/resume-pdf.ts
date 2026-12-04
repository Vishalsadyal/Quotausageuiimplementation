import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { pointsForRole, roleSorter, skillsForRole, summaryForRole } from "src/lib/resume-version";

// A one-column resume PDF from the saved resume details. Real text (not a picture), in reading order, so applicant
// tracking systems read it. Used by the resume link users send to recruiters (app/r).

export type ResumePdfData = {
  name: string;
  headline: string;
  contact: Array<{ text: string; link?: string }>;
  summary: string;
  skills: string[];
  experience: Array<{ title: string; company: string; location: string; dates: string; points: string[] }>;
  projects: Array<{ name: string; text: string; tech: string; link: string }>;
  education: Array<{ degree: string; school: string; dates: string }>;
  certifications: string[];
};

const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim() : "");
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === "string" && v.trim() ? v.split(/\n|•/) : v && typeof v === "object" ? Object.values(v).flat() : []);
const rows = (v: unknown) => (Array.isArray(v) ? v.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object") : []);
const webLink = (v: string) => (/^https?:\/\//i.test(v) ? v : `https://${v.replace(/^\/+/, "")}`);
const bareLink = (v: string) => v.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

type Profile = { name?: string | null; email?: string | null; phone?: string | null; currentCity?: string | null; linkedinUrl?: string | null; portfolioUrl?: string | null };

/** The saved resume (UserResume.parsedData) and profile as PDF content; null when there is too little for a resume. */
export function resumePdfData(parsed: unknown, profile: Profile): ResumePdfData | null {
  const r = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
  const period = (e: Record<string, unknown>, current: boolean) => [str(e.startDate), str(e.endDate) || (current && str(e.startDate) ? "Present" : "")].filter(Boolean).join(" - ");
  const experience = rows(r.experience).map((e) => ({
    title: str(e.title),
    company: str(e.company),
    location: str(e.location),
    dates: period(e, true),
    points: list(e.description).map(str).map((p) => p.replace(/^[-•*]\s*/, "")).filter(Boolean),
  })).filter((e) => e.title || e.company);
  const education = rows(r.education).map((e) => ({ degree: [str(e.degree), str(e.field) && !str(e.degree).toLowerCase().includes(str(e.field).toLowerCase()) ? str(e.field) : ""].filter(Boolean).join(", "), school: str(e.institution), dates: period(e, false) })).filter((e) => e.degree || e.school);
  const projects = rows(r.projects).map((p) => ({ name: str(p.name), text: str(p.description), tech: list(p.technologies).map(str).filter(Boolean).join(", "), link: str(p.link) })).filter((p) => p.name);
  const skills = [...new Set(list(r.skills).map(str).filter(Boolean))].slice(0, 40);
  const name = str(profile.name) || str(r.name);
  if (!name || (!experience.length && !projects.length && !education.length) || !skills.length) return null;

  const email = str(profile.email) || str(r.email);
  const phone = str(profile.phone) || str(r.phone);
  const city = str(profile.currentCity) || [str(r.city), str(r.state)].filter(Boolean).join(", ");
  const linkedin = str(profile.linkedinUrl) || str(r.linkedinUrl);
  const portfolio = str(profile.portfolioUrl) || str(r.portfolioUrl);
  return {
    name,
    headline: str(r.headline) || str(list(r.jobTitles)[0]) || experience[0]?.title || "",
    contact: [
      ...(email ? [{ text: email, link: `mailto:${email}` }] : []),
      ...(phone ? [{ text: phone, link: `tel:${phone.replace(/[^\d+]/g, "")}` }] : []),
      ...(city ? [{ text: city }] : []),
      ...(/linkedin\.com/i.test(linkedin) ? [{ text: bareLink(linkedin), link: webLink(linkedin) }] : []),
      ...(/\.[a-z]{2,}/i.test(portfolio) && !/\s/.test(portfolio) ? [{ text: bareLink(portfolio), link: webLink(portfolio) }] : []),
    ],
    summary: str(r.summary),
    skills,
    experience,
    projects,
    education,
    certifications: list(r.certifications).map((c) => (c && typeof c === "object" ? [str((c as Record<string, unknown>).name), str((c as Record<string, unknown>).issuer)].filter(Boolean).join(", ") : str(c))).filter(Boolean),
  };
}

/**
 * The same resume led by one role: its title under the name, in the summary, the skills and the jobs that back it,
 * and the matching skills, results and projects first. Employers' job titles stay as they are.
 */
export function leadWithRole(data: ResumePdfData, role: string): ResumePdfData {
  const { first } = roleSorter(role);
  return {
    ...data,
    headline: role,
    summary: summaryForRole(data.summary, role),
    skills: skillsForRole(first(data.skills, (s) => s), role),
    experience: data.experience.map((e) => ({ ...e, points: pointsForRole(e, role, data.skills) })),
    projects: first(data.projects, (p) => `${p.name} ${p.text} ${p.tech}`),
  };
}

const PAGE = { width: 595.28, height: 841.89, margin: 50 };
const INK = rgb(0.1, 0.12, 0.16);
const SOFT = rgb(0.36, 0.4, 0.46);
const ACCENT = rgb(0.02, 0.45, 0.33);
const LINE = rgb(0.8, 0.84, 0.86);

export async function buildResumePdf(data: ResumePdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(`${data.name} - Resume`, { showInWindowTitleBar: true });
  doc.setAuthor(data.name);
  doc.setCreator("AutoApply CV");

  // The built-in fonts know Western characters only: spell out the rest, drop what is left (emoji).
  const known = new Set(regular.getCharacterSet());
  const safe = (text: string) =>
    Array.from(text.replace(/₹\s?/g, "Rs ").replace(/[→➜]/g, "->").replace(/[\u2010\u2011\u2212]/g, "-").replace(/[\u00a0\u2002-\u200a\u202f]/g, " ").replace(/[≥]/g, ">=").replace(/[≤]/g, "<="))
      .filter((c) => known.has(c.codePointAt(0)!))
      .join("");

  let page: PDFPage = doc.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - PAGE.margin;
  const right = PAGE.width - PAGE.margin;
  const need = (height: number) => {
    if (y - height >= PAGE.margin) return;
    page = doc.addPage([PAGE.width, PAGE.height]);
    y = PAGE.height - PAGE.margin;
  };
  const wrap = (text: string, font: PDFFont, size: number, width: number) => {
    const lines: string[] = [];
    let line = "";
    for (let word of safe(text).split(" ").filter(Boolean)) {
      // A word longer than the line (a web address) is cut.
      while (font.widthOfTextAtSize(word, size) > width) {
        let n = word.length - 1;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
        if (line) lines.push(line);
        line = "";
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  const write = (text: string, o: { font?: PDFFont; size?: number; color?: typeof INK; indent?: number; gap?: number; width?: number } = {}) => {
    const { font = regular, size = 10, color = INK, indent = 0, gap = 4.2 } = o;
    for (const line of wrap(text, font, size, o.width ?? right - PAGE.margin - indent)) {
      need(size + gap);
      y -= size;
      page.drawText(line, { x: PAGE.margin + indent, y, size, font, color });
      y -= gap;
    }
  };
  const link = (url: string, x: number, width: number, size: number) => {
    const annot = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, y - 2, x + width, y + size], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) } }));
    const existing = page.node.Annots();
    if (existing) existing.push(annot);
    else page.node.set(PDFName.of("Annots"), doc.context.obj([annot]));
  };
  const heading = (text: string) => {
    need(48); // never a heading alone at the bottom
    y -= 11;
    write(text.toUpperCase(), { font: bold, size: 10.5, color: ACCENT, gap: 4 });
    page.drawLine({ start: { x: PAGE.margin, y }, end: { x: right, y }, thickness: 0.7, color: LINE });
    y -= 6;
  };
  /** Bold title with the dates on the same line, at the right. */
  const titleLine = (title: string, dates: string) => {
    const when = safe(dates);
    const w = when ? regular.widthOfTextAtSize(when, 9.5) : 0;
    need(34);
    const top = y;
    write(title, { font: bold, size: 10.5, width: right - PAGE.margin - w - 14, gap: 3.5 });
    if (when) page.drawText(when, { x: right - w, y: top - 10.5, size: 9.5, font: regular, color: SOFT });
  };

  write(data.name, { font: bold, size: 22, gap: 5 });
  if (data.headline) write(data.headline, { size: 12, color: ACCENT, gap: 6 });
  // Contact details, wrapped, each one a working link.
  let x = PAGE.margin;
  y -= 9.5;
  data.contact.forEach((c, i) => {
    const text = safe(c.text);
    const w = regular.widthOfTextAtSize(text, 9.5);
    const sep = i ? "   |   " : "";
    const sw = regular.widthOfTextAtSize(sep, 9.5);
    if (i && x + sw + w > right) {
      x = PAGE.margin;
      y -= 14;
    } else if (i) {
      page.drawText(sep, { x, y, size: 9.5, font: regular, color: LINE });
      x += sw;
    }
    page.drawText(text, { x, y, size: 9.5, font: regular, color: SOFT });
    if (c.link) link(c.link, x, w, 9.5);
    x += w;
  });
  y -= 5;

  if (data.summary) {
    heading("Summary");
    write(data.summary);
  }
  heading("Skills");
  write(data.skills.join(", "));
  const bullets = (points: string[]) => {
    for (const p of points) {
      need(14);
      page.drawText("•", { x: PAGE.margin + 4, y: y - 10, size: 10, font: regular, color: ACCENT });
      write(p, { indent: 15 });
    }
  };
  if (data.experience.length) {
    heading("Experience");
    data.experience.forEach((e, i) => {
      if (i) y -= 5;
      titleLine(e.title || e.company, e.dates);
      const where = [e.title ? e.company : "", e.location].filter(Boolean).join(", ");
      if (where) write(where, { color: SOFT });
      bullets(e.points);
    });
  }
  if (data.projects.length) {
    heading("Projects");
    data.projects.forEach((p, i) => {
      if (i) y -= 4;
      titleLine(p.name, "");
      if (p.text) write(p.text);
      if (p.tech) write(`Technologies: ${p.tech}`, { color: SOFT });
      if (/\.[a-z]{2,}/i.test(p.link)) write(bareLink(p.link), { color: ACCENT });
    });
  }
  if (data.education.length) {
    heading("Education");
    data.education.forEach((e, i) => {
      if (i) y -= 4;
      titleLine(e.degree || e.school, e.dates);
      if (e.degree && e.school) write(e.school, { color: SOFT });
    });
  }
  if (data.certifications.length) {
    heading("Certifications");
    bullets(data.certifications);
  }
  return doc.save();
}
