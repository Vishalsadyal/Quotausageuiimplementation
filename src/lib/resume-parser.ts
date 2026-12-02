import PDFJS from "pdf-parse/lib/pdf.js/v2.0.550/build/pdf.js";
import mammoth from "mammoth";

export type ParsedResume = {
  text: string;
  extracted: {
    name?: string;
    email?: string;
    phone?: string;
    linkedinUrl?: string;
    portfolioUrl?: string;
    currentCity?: string;
  };
};

function normalizeWhitespace(input: string) {
  return input
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .replace(/\t/g, " ")
    .replace(/ /g, " ") // no-break spaces (resume templates use them between columns)
    .replace(/[ ]{2,}/g, " ")
    .trim();
}

function sanitizeField(input?: string) {
  if (!input) return undefined;
  const value = input.replace(/\u0000/g, "").trim();
  return value || undefined;
}

function firstNonEmptyLine(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
}

function extractEmail(text: string) {
  const m = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  return m?.[0];
}

// Any run of digits with phone punctuation, kept only when it has 10-13 digits (so dates and
// years such as "2019 – 2023" never match, and "+91 98055 59015" is not cut short).
function extractPhone(text: string) {
  const candidates = text.match(/\+?\(?\d[\d\s().-]{8,20}\d/g) || [];
  for (const raw of candidates) {
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) continue;
    if (/^(19|20)\d{2}\D+(19|20)\d{2}$/.test(raw.trim())) continue;
    return raw.trim();
  }
  return undefined;
}

// Accepts "linkedin.com/in/name" without a scheme and returns a full https URL.
function extractLinkedIn(text: string) {
  const m = text.match(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|pub)\/[^\s)|,]+/i);
  if (!m) return undefined;
  const url = m[0].replace(/[.;]+$/, "");
  return /^https?:\/\//i.test(url) ? url : `https://${url.replace(/^www\./i, "www.")}`;
}

// Contact block: the lines before the first section heading (SUMMARY, EXPERIENCE, SKILLS, ...).
function headerLines(text: string) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const heading = /^(summary|profile|objective|about( me)?|experience|work experience|employment|education|skills|core skills|technical skills|projects?)\b/i;
  const end = lines.findIndex((line, i) => i > 0 && heading.test(line) && line.length < 40);
  return lines.slice(0, end > 0 ? Math.min(end, 12) : 8);
}

// A personal site from the contact block only: links further down are usually client or project sites.
function extractUrl(text: string) {
  const header = headerLines(text).join(" ").replace(/\S+@\S+/g, " "); // emails out: their domain is not a site
  const links: string[] = header.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s|,]*)?/gi) || [];
  // "Node.js" or "Three.js" in a title line look like domains: accept explicit links or real web endings only.
  const webTld = /\.(com|in|co|io|dev|me|org|net|app|ai|tech|site|xyz|info|page|design|online|pro|us|uk|ca|au|de|so|link|blog|portfolio)(\/|$)/i;
  const site = links.find(
    (link) =>
      !/linkedin\.com|@|gmail\.|yahoo\.|outlook\.|hotmail\./i.test(link) &&
      (/^(https?:\/\/|www\.)/i.test(link) || webTld.test(link.replace(/^https?:\/\//i, ""))),
  );
  if (!site) return undefined;
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}

// "Palampur, Himachal Pradesh, India" from a contact line like "City, State | +91 ... | email".
function extractCity(text: string) {
  for (const line of headerLines(text).slice(1)) {
    for (const part of line.split(/[|•·]/).map((p) => p.trim())) {
      if (/^[A-Za-z][A-Za-z .'-]*(,\s*[A-Za-z][A-Za-z .'-]*){1,2}$/.test(part) && part.length <= 60) return part;
    }
  }
  return undefined;
}

// PDFs are read with pdf.js directly, not through pdf-parse(): pdf-parse hands pdf.js a Node Buffer and never closes
// a document that failed to load, and with a damaged PDF (broken xref table) it then returned the text of the PDF read
// just BEFORE it. That put one person's CV text on another person. Here the bytes go in as a fresh Uint8Array and
// the document is always destroyed. Extra guard: the creation / modified date returned must be one of the dates
// written in these bytes. Reads go one at a time (pdf.js keeps shared state), so parallel uploads can't mix.
PDFJS.disableWorker = true;
// Font notes like "Warning: TT: undefined function" are harmless; keep the server log clean.
PDFJS.verbosity = 0;
async function readPdf(buf: Buffer): Promise<{ text: string; info?: Record<string, unknown> }> {
  const task = PDFJS.getDocument({ data: new Uint8Array(buf), disableFontFace: true, verbosity: 0 });
  let doc: any;
  try {
    doc = await task.promise;
    const meta = await doc.getMetadata().catch(() => null);
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false }).catch(() => ({ items: [] }));
      let lastY: number | undefined;
      for (const item of content.items as Array<{ str: string; transform: number[] }>) {
        text += lastY === item.transform[5] || lastY === undefined ? item.str : `\n${item.str}`;
        lastY = item.transform[5];
      }
      text += "\n\n";
    }
    return { text, info: meta?.info };
  } finally {
    try {
      if (doc) await doc.destroy();
      else await task.destroy();
    } catch {
      // already closed
    }
  }
}
let pdfQueue: Promise<unknown> = Promise.resolve();
function rawDates(bytes: Buffer, key: string) {
  const re = key === "CreationDate" ? /\/CreationDate\s*\((D:[^)]*)\)/g : /\/ModDate\s*\((D:[^)]*)\)/g;
  return Array.from(bytes.toString("latin1").matchAll(re), (m) => m[1]);
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function pdfParse(buf: Buffer, _opts?: Record<string, unknown>): Promise<{ text: string; info?: Record<string, unknown> }> {
  const run = async () => {
    const parsed = await readPdf(buf);
    for (const key of ["CreationDate", "ModDate"]) {
      const raw = rawDates(buf, key);
      const got = parsed.info?.[key];
      if (raw.length && typeof got === "string" && got.startsWith("D:") && !raw.includes(got)) {
        throw new Error("bad XRef entry (stale document text)");
      }
    }
    return parsed;
  };
  const p = pdfQueue.then(run, run);
  pdfQueue = p.catch(() => undefined);
  return p;
}

async function parsePdfBuffer(bytes: Buffer): Promise<string> {
  // Strategy 1: Standard parse with modern PDFJS version
  try {
    const parsed = await pdfParse(bytes, { max: 0, version: "v2.0.550" });
    if (parsed.text && parsed.text.trim()) return parsed.text;
  } catch (err1) {
    const msg = err1 instanceof Error ? err1.message : String(err1);
    // If it failed with bad XRef entry, repair CRLF/LF line ending offsets caused by Windows file handling
    if (/xref/i.test(msg)) {
      try {
        const fixedLf = Buffer.from(bytes.toString("binary").replace(/\r\n/g, "\n"), "binary");
        const parsed = await pdfParse(fixedLf, { max: 0, version: "v2.0.550" });
        if (parsed.text && parsed.text.trim()) return parsed.text;
      } catch {
        try {
          const fixedCrlf = Buffer.from(bytes.toString("binary").replace(/(?<!\r)\n/g, "\r\n"), "binary");
          const parsed = await pdfParse(fixedCrlf, { max: 0, version: "v2.0.550" });
          if (parsed.text && parsed.text.trim()) return parsed.text;
        } catch {
          // Fall through to Strategy 2
        }
      }
    }
  }

  // Strategy 2: Fallback to default PDFJS version with both original and LF-normalized buffers
  try {
    const parsed = await pdfParse(bytes);
    if (parsed.text && parsed.text.trim()) return parsed.text;
  } catch {
    try {
      const fixedLf = Buffer.from(bytes.toString("binary").replace(/\r\n/g, "\n"), "binary");
      const parsed = await pdfParse(fixedLf);
      if (parsed.text && parsed.text.trim()) return parsed.text;
    } catch {
      // Fall through
    }
  }

  throw new Error("This PDF could not be read (corrupted XRef table). Please open and re-save it as PDF or DOCX.");
}

export async function parseResumeFile(fileName: string, bytes: Buffer): Promise<ParsedResume> {
  const lower = fileName.toLowerCase();
  let text = "";

  // Go by what the file really is (a ".doc" is often a renamed DOCX, RTF or HTML), then by its extension.
  const kind = sniffKind(bytes);
  if (kind === "pdf" || (kind === "unknown" && lower.endsWith(".pdf"))) {
    text = await parsePdfBuffer(bytes);
  } else if (kind === "zip" && /\.(docx?|dotx|odt)$/.test(lower)) {
    const parsed = await mammoth.extractRawText({ buffer: bytes });
    text = parsed.value || "";
  } else if (kind === "rtf") {
    text = rtfToText(bytes.toString("latin1"));
  } else if (kind === "html") {
    text = htmlToText(bytes.toString("utf8"));
  } else if (kind === "ole" && /\.(doc|dot)$/.test(lower)) {
    text = oldWordText(bytes);
  } else if (lower.endsWith(".txt")) {
    text = bytes.toString("utf8");
  } else {
    throw new Error("Unsupported file type. Upload PDF, Word (DOC or DOCX), or TXT");
  }
  if (!text.trim()) throw new Error("Could not read any text in this file. If it is a scanned image, save it as a text PDF or DOCX.");

  const cleaned = normalizeWhitespace(text);
  const possibleName = firstNonEmptyLine(cleaned);
  const name =
    possibleName && possibleName.length <= 60 && !/@|http/i.test(possibleName)
      ? possibleName
      : undefined;

  return {
    text: cleaned,
    extracted: {
      name: sanitizeField(name),
      email: sanitizeField(extractEmail(cleaned)),
      phone: sanitizeField(extractPhone(cleaned)),
      linkedinUrl: sanitizeField(extractLinkedIn(cleaned)),
      portfolioUrl: sanitizeField(extractUrl(cleaned)),
      currentCity: sanitizeField(extractCity(cleaned)),
    },
  };
}

// ---- File type sniffing and readers for Word 97-2003 (.doc), RTF and HTML-saved Word files. No extra packages. ----

function sniffKind(b: Buffer): "pdf" | "zip" | "ole" | "rtf" | "html" | "unknown" {
  const head = b.subarray(0, 1024).toString("latin1");
  if (head.includes("%PDF-")) return "pdf";
  if (b[0] === 0x50 && b[1] === 0x4b) return "zip";
  if (b.length > 8 && b.readUInt32BE(0) === 0xd0cf11e0 && b.readUInt32BE(4) === 0xa1b11ae1) return "ole";
  if (head.startsWith("{\\rtf")) return "rtf";
  if (/^\s*(<\?xml|<!doctype html|<html)/i.test(head) || /<html[\s>]/i.test(head)) return "html";
  return "unknown";
}

function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function rtfToText(rtf: string) {
  // Drop groups that hold no body text (fonts, colours, styles, pictures, metadata), innermost first.
  let out = rtf;
  for (let i = 0; i < 6; i++) {
    const next = out.replace(/\{\\(\*|fonttbl|colortbl|stylesheet|info|pict|listtable|listoverridetable|rsidtbl|themedata|datastore|latentstyles)[^{}]*\}/g, "");
    if (next === out) break;
    out = next;
  }
  return out
    .replace(/\\par[d]?\b ?|\\line\b ?/g, "\n")
    .replace(/\\tab\b ?/g, " ")
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode((Number(n) + 65536) % 65536))
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "");
}

/**
 * Word 97-2003 (.doc): the text sits in the WordDocument stream as plain 8-bit or UTF-16 runs. Reading the full
 * binary format needs the piece table; picking out readable runs is enough for names, emails, phones and skills.
 */
function oldWordText(b: Buffer) {
  const runs: string[] = [];
  let cur = "";
  for (let i = 0; i + 1 < b.length; i += 2) {
    const c = b[i] | (b[i + 1] << 8);
    const ok = (c >= 0x20 && c < 0x7f) || c === 0x0d || c === 0x0a || c === 0x09 || (c >= 0xa0 && c < 0x250) || c === 0x2013 || c === 0x2022 || c === 0x2019;
    if (ok) cur += c === 0x0d ? "\n" : String.fromCharCode(c);
    else {
      if (cur.replace(/\s/g, "").length >= 6) runs.push(cur);
      cur = "";
    }
  }
  if (cur.replace(/\s/g, "").length >= 6) runs.push(cur);
  const wide = runs.join("\n");
  const narrowRuns = (b.toString("latin1").match(/[\x20-\x7e\r\n\t]{12,}/g) || []).filter((r) => /[a-z]{3,}\s+[a-z]{2,}/i.test(r));
  const narrow = narrowRuns.join("\n").replace(/\r/g, "\n");
  const words = (t: string) => (t.match(/[A-Za-z]{3,}/g) || []).length;
  const text = words(wide) >= words(narrow) ? wide : narrow;
  return text
    .split("\n")
    .filter((l) => !/^(Normal|Default Paragraph Font|Table Normal|No List|Times New Roman|Calibri|Arial|Symbol|Courier New|Wingdings|Heading \d|Title|Microsoft (Office )?Word.*|Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|CompObj|1Table|0Table)\s*$/i.test(l.trim()))
    .join("\n");
}

