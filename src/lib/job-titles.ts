// Search titles from a CV, by rules (no AI, no cost): the CV's own title split into clean titles, plus the
// titles recruiters post for the same work. "AWS & Azure DevOps Engineer" (5 yrs) ->
// AWS DevOps Engineer, Azure DevOps Engineer, DevOps Engineer, Cloud Engineer, Site Reliability Engineer.
// Used on every CV upload (team) and when a CV fills a row on Add candidates.

type Family = { test: RegExp; titles: string[] };

// First match wins: more specific families first.
const FAMILIES: Family[] = [
  { test: /\b(devsecops)\b/i, titles: ["DevSecOps Engineer", "DevOps Engineer", "Cloud Security Engineer"] },
  { test: /\b(devops|ci\/?cd)\b/i, titles: ["DevOps Engineer", "Cloud Engineer", "Site Reliability Engineer", "Platform Engineer"] },
  { test: /\b(sre|site reliability)\b/i, titles: ["Site Reliability Engineer", "DevOps Engineer", "Platform Engineer"] },
  // Data before cloud: "Azure Data Engineer" is a data job.
  { test: /\b(data (ai )?engineer|etl|big data|databricks|spark)\b/i, titles: ["Data Engineer", "Big Data Engineer", "ETL Developer"] },
  { test: /\b(data scien|machine learning|ml engineer|\bai\b|gen ?ai|deep learning)\b/i, titles: ["Data Scientist", "Machine Learning Engineer", "AI Engineer"] },
  { test: /\b(data analyst|power ?bi|tableau|business intelligence|bi developer)\b/i, titles: ["Data Analyst", "Power BI Developer", "Business Intelligence Analyst"] },
  { test: /\b(cloud)\b.*\b(architect)\b/i, titles: ["Cloud Architect", "Solutions Architect", "Cloud Engineer"] },
  { test: /\b(cloud|aws|azure|gcp)\b/i, titles: ["Cloud Engineer", "DevOps Engineer", "Cloud Administrator"] },
  { test: /\b(business analyst)\b/i, titles: ["Business Analyst", "Functional Consultant", "Product Analyst"] },
  { test: /\b(automation test|selenium|sdet)\b/i, titles: ["Automation Test Engineer", "QA Automation Engineer", "SDET", "QA Engineer"] },
  { test: /\b(qa|quality assurance|tester|testing|test engineer)\b/i, titles: ["QA Engineer", "Software Test Engineer", "Manual Tester", "Automation Test Engineer"] },
  { test: /\b(servicenow)\b/i, titles: ["ServiceNow Developer", "ServiceNow Administrator", "ServiceNow Consultant"] },
  { test: /\b(salesforce)\b/i, titles: ["Salesforce Developer", "Salesforce Administrator", "Salesforce Consultant"] },
  { test: /\b(sharepoint)\b/i, titles: ["SharePoint Developer", "SharePoint Administrator", "Power Platform Developer"] },
  { test: /\b(sap)\b.*\b(sd)\b|\bsd consultant\b/i, titles: ["SAP SD Consultant", "SAP Functional Consultant", "SAP Consultant"] },
  { test: /\b(sap)\b.*\b(mm)\b/i, titles: ["SAP MM Consultant", "SAP Functional Consultant", "SAP Consultant"] },
  { test: /\b(sap)\b.*\b(fico|fi\/co|fi co)\b/i, titles: ["SAP FICO Consultant", "SAP Functional Consultant", "SAP Consultant"] },
  { test: /\b(sap)\b.*\b(abap)\b|\babap\b/i, titles: ["SAP ABAP Developer", "SAP Technical Consultant", "ABAP Consultant"] },
  { test: /\b(sap)\b/i, titles: ["SAP Consultant", "SAP Functional Consultant", "SAP Technical Consultant"] },
  { test: /\b(full ?stack|mern|mean)\b/i, titles: ["Full Stack Developer", "Software Engineer", "Web Developer"] },
  { test: /\b(react|angular|vue|front ?end|ui developer)\b/i, titles: ["Frontend Developer", "React Developer", "UI Developer"] },
  { test: /\b(node|express)\b/i, titles: ["Node.js Developer", "Backend Developer", "Software Engineer"] },
  { test: /\b(java|spring|j2ee)\b/i, titles: ["Java Developer", "Java Backend Developer", "Spring Boot Developer", "Software Engineer"] },
  { test: /\b(\.net|dotnet|c#|asp\.net)\b/i, titles: [".NET Developer", "C# Developer", "Software Engineer"] },
  { test: /\b(python|django|flask)\b/i, titles: ["Python Developer", "Backend Developer", "Software Engineer"] },
  { test: /\b(php|laravel|wordpress)\b/i, titles: ["PHP Developer", "Web Developer", "Laravel Developer"] },
  { test: /\b(android|kotlin)\b/i, titles: ["Android Developer", "Mobile App Developer", "Kotlin Developer"] },
  { test: /\b(ios|swift)\b/i, titles: ["iOS Developer", "Mobile App Developer", "Swift Developer"] },
  { test: /\b(flutter|react native)\b/i, titles: ["Flutter Developer", "Mobile App Developer", "React Native Developer"] },
  { test: /\b(linux|unix|system admin|sysadmin|system administrator)\b/i, titles: ["Linux Administrator", "System Administrator", "Linux Engineer"] },
  { test: /\b(network|ccna|ccnp)\b/i, titles: ["Network Engineer", "Network Administrator", "Network Support Engineer"] },
  { test: /\b(security|soc|cyber)\b/i, titles: ["Security Analyst", "SOC Analyst", "Cyber Security Engineer"] },
  { test: /\b(dba|database admin|oracle dba|sql dba)\b/i, titles: ["Database Administrator", "SQL DBA", "Oracle DBA"] },
  { test: /\b(sql developer|pl\/?sql)\b/i, titles: ["SQL Developer", "PL/SQL Developer", "Database Developer"] },
  { test: /\b(support|helpdesk|help desk|desktop)\b/i, titles: ["Technical Support Engineer", "IT Support Engineer", "Desktop Support Engineer"] },
  { test: /\b(project manager|scrum master|program manager)\b/i, titles: ["Project Manager", "Scrum Master", "Delivery Manager"] },
  { test: /\b(software engineer|software developer|developer|programmer)\b/i, titles: ["Software Engineer", "Software Developer", "Application Developer"] },
];

const NICE: Record<string, string> = { aws: "AWS", azure: "Azure", gcp: "GCP", "google cloud": "Google Cloud" };

// Words kept in capitals (or their usual spelling) when a CV writes the title in ALL CAPS.
const KEEP: Record<string, string> = {
  aws: "AWS", gcp: "GCP", qa: "QA", sap: "SAP", sdet: "SDET", ai: "AI", ml: "ML", etl: "ETL", sql: "SQL", ios: "iOS", ui: "UI", ux: "UX",
  devops: "DevOps", devsecops: "DevSecOps", sre: "SRE", it: "IT", bi: "BI", mm: "MM", sd: "SD", fico: "FICO", abap: "ABAP", hr: "HR", erp: "ERP",
  crm: "CRM", api: "API", soc: "SOC", dba: "DBA", servicenow: "ServiceNow", sharepoint: "SharePoint", mern: "MERN", mean: "MEAN", ".net": ".NET",
};
function smartCase(t: string) {
  const letters = t.replace(/[^A-Za-z]/g, "");
  const shouting = letters.length > 3 && letters === letters.toUpperCase();
  return t
    .split(" ")
    .map((w) => {
      const k = w.toLowerCase();
      if (KEEP[k]) return KEEP[k];
      return shouting ? k.charAt(0).toUpperCase() + k.slice(1) : w;
    })
    .join(" ");
}
// CV fluff in front of the title, level codes after it, half-open brackets.
const FLUFF = /^(results?[- ]driven|dedicated|experienced|passionate|certified|motivated|skilled|dynamic|seasoned|highly skilled|detail[- ]oriented)\s+/i;
const tidy = (s: string) =>
  smartCase(
    s
      .replace(/\s+/g, " ")
      .replace(/\s*\([^)]*$/, "") // "Full-Stack Developer (MERN" -> "Full-Stack Developer"
      .replace(FLUFF, "")
      .replace(/\s+(l\d|level \d|grade \w+)$/i, "") // "Software Engineer L2"
      .replace(/^[^A-Za-z0-9.#]+|[^A-Za-z0-9.#+)]+$/g, "")
      .trim(),
  );

/** "AWS & Azure DevOps Engineer" -> ["AWS DevOps Engineer", "Azure DevOps Engineer"]; "Java / Spring Developer" -> both. */
function splitTitle(title: string) {
  const t = tidy(title);
  if (!t) return [];
  // Several separate titles: "QA Engineer | Automation Tester", "DevOps Engineer, SRE".
  const parts = t.split(/\s*(?:\||,|;|\/\/)\s*/).map(tidy).filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    // "AWS & Azure DevOps Engineer" / "AWS and GCP DevOps Engineer": one title per cloud, plus the plain one.
    const m = /^(aws|azure|gcp|google cloud)\s+(?:&|and)\s+(aws|azure|gcp|google cloud)\s+(.+)$/i.exec(part);
    if (m) {
      out.push(`${NICE[m[1].toLowerCase()]} ${m[3]}`, `${NICE[m[2].toLowerCase()]} ${m[3]}`, m[3]);
      continue;
    }
    // "DevOps & Cloud Engineer": two roles sharing the last word.
    const two = /^(.*?)(\S+)\s+(?:&|and)\s+(\S+)\s+(engineer|developer|administrator|consultant|analyst|tester)$/i.exec(part);
    if (two && !/^(manual|automation)$/i.test(two[2])) {
      out.push(`${two[1]}${two[2]} ${two[4]}`, `${two[1]}${two[3]} ${two[4]}`);
      continue;
    }
    // "ServiceNow Developer & Administrator": one product, two roles.
    const role2 = /^(.*?\S)\s+(developer|engineer)\s+(?:&|and)\s+(administrator|admin|consultant|architect)$/i.exec(part);
    if (role2) {
      out.push(`${role2[1]} ${role2[2]}`, `${role2[1]} ${/^admin$/i.test(role2[3]) ? "Administrator" : role2[3]}`);
      continue;
    }
    // "Java / Spring Developer": keep as one title (the slash usually joins skills, not roles).
    out.push(part.replace(/\s*\/\s*/g, " / "));
  }
  return out.filter((x) => x.length >= 3 && x.length <= 60);
}

/**
 * 3-5 search titles. `given` = titles the agency already typed (kept first, never dropped); `cvTitle` = the
 * title read from the CV; skills help pick the family when the title is vague ("Consultant").
 */
export function suggestJobTitles(input: { given?: string; cvTitle?: string; skills?: string[]; years?: string | number; max?: number }) {
  const max = input.max ?? 5;
  const list: string[] = [];
  const seen = new Set<string>();
  const add = (t: string) => {
    const v = tidy(t);
    const k = v.toLowerCase().replace(/[^a-z0-9+#]/g, "");
    if (!v || seen.has(k) || list.length >= max) return;
    seen.add(k);
    list.push(v);
  };
  for (const t of splitTitle(input.given || "")) add(t);
  for (const t of splitTitle(input.cvTitle || "")) add(t);

  const basis = `${input.given || ""} ${input.cvTitle || ""}`;
  const fam = FAMILIES.find((f) => f.test.test(basis)) || (input.skills?.length ? FAMILIES.find((f) => f.test.test(input.skills!.slice(0, 15).join(" "))) : undefined);
  const years = Number(String(input.years ?? "").replace(/[^\d.]/g, ""));
  if (fam) {
    // Senior candidates also match "Senior <main title>".
    if (Number.isFinite(years) && years >= 7 && list.length < max) add(`Senior ${fam.titles[0]}`);
    for (const t of fam.titles) add(t);
  }
  return list;
}

/** The same list as one comma-separated value (what the Job titles field / search terms hold). */
export function jobTitlesText(input: Parameters<typeof suggestJobTitles>[0]) {
  return suggestJobTitles(input).join(", ");
}
