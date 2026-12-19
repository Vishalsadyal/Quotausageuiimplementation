/*
 * LinkedIn Jobs auto-apply - part 12: keywords
 *
 * Role keyword synonym dictionary: other names for a job title. The title check itself is cpTitleTargetReason
 * (src/shared/role-match.js), the same one Naukri and Indeed use.
 *
 * Plain content script: every part shares one scope and loads in numeric order (see manifest.json).
 * Functions here may call functions from any part; only 29-init.js runs code at load time.
 * Map of all parts and functions: docs/CODE_MAP.md
 */

const KEYWORD_SYNONYM_DICTIONARY = {
  joomla: [
    "joomla developer",
    "wordpress developer",
    "php developer",
    "cms developer",
    "drupal developer",
    "web developer",
    "backend developer",
    "full stack developer"
  ],
  drupal: [
    "drupal developer",
    "php developer",
    "cms developer",
    "wordpress developer",
    "backend developer",
    "web developer"
  ],
  wordpress: [
    "wordpress developer",
    "wordpress engineer",
    "php developer",
    "woocommerce developer",
    "elementor developer",
    "cms developer",
    "web developer",
    "frontend developer"
  ],
  php: [
    "php developer",
    "laravel developer",
    "wordpress developer",
    "backend developer",
    "web developer",
    "full stack developer"
  ],
  react: [
    "react developer",
    "react js developer",
    "frontend developer",
    "frontend engineer",
    "next.js developer",
    "full stack developer",
    "javascript developer",
    "ui developer"
  ],
  angular: [
    "angular developer",
    "frontend developer",
    "frontend engineer",
    "typescript developer",
    "javascript developer",
    "web developer"
  ],
  vue: [
    "vue developer",
    "vue.js developer",
    "frontend developer",
    "nuxt developer",
    "javascript developer",
    "web developer"
  ],
  javascript: [
    "javascript developer",
    "frontend developer",
    "react developer",
    "node.js developer",
    "full stack developer",
    "web developer"
  ],
  typescript: [
    "typescript developer",
    "frontend developer",
    "full stack developer",
    "backend developer",
    "react developer",
    "node developer"
  ],
  python: [
    "python developer",
    "backend developer",
    "django developer",
    "fastapi developer",
    "data engineer",
    "python engineer",
    "software engineer"
  ],
  node: [
    "node.js developer",
    "nodejs developer",
    "backend engineer",
    "full stack developer",
    "express developer",
    "backend developer"
  ],
  java: [
    "java developer",
    "backend developer",
    "spring boot developer",
    "software engineer",
    "java software engineer"
  ],
  "c#": [
    "c# developer",
    ".net developer",
    "dotnet developer",
    "asp.net developer",
    "backend developer",
    "software engineer"
  ],
  ".net": [
    ".net developer",
    "dotnet developer",
    "c# developer",
    "asp.net developer",
    "backend developer"
  ],
  flutter: [
    "flutter developer",
    "mobile app developer",
    "dart developer",
    "android developer",
    "ios developer"
  ],
  "react native": [
    "react native developer",
    "mobile app developer",
    "frontend developer",
    "cross platform developer"
  ],
  android: [
    "android developer",
    "mobile app developer",
    "kotlin developer",
    "flutter developer"
  ],
  ios: [
    "ios developer",
    "swift developer",
    "mobile app developer",
    "flutter developer"
  ],
  "software engineer": [
    "software developer",
    "full stack engineer",
    "full stack developer",
    "backend engineer",
    "frontend engineer",
    "web developer"
  ],
  "software developer": [
    "software engineer",
    "full stack developer",
    "backend developer",
    "frontend developer",
    "web developer"
  ],
  "full stack": [
    "full stack developer",
    "full stack engineer",
    "software developer",
    "web developer",
    "backend developer",
    "frontend developer"
  ],
  frontend: [
    "frontend developer",
    "frontend engineer",
    "ui developer",
    "web developer",
    "react developer",
    "javascript developer"
  ],
  backend: [
    "backend developer",
    "backend engineer",
    "api developer",
    "software engineer",
    "server side developer"
  ],
  "data analyst": [
    "data analyst",
    "business analyst",
    "bi analyst",
    "analytics engineer",
    "sql analyst",
    "data reporting analyst"
  ],
  "business analyst": [
    "business analyst",
    "data analyst",
    "product analyst",
    "business systems analyst",
    "operations analyst"
  ],
  "data engineer": [
    "data engineer",
    "etl developer",
    "big data engineer",
    "analytics engineer",
    "python data engineer"
  ],
  "data scientist": [
    "data scientist",
    "machine learning engineer",
    "ai engineer",
    "data analyst",
    "quantitative analyst"
  ],
  "machine learning": [
    "machine learning engineer",
    "ai engineer",
    "data scientist",
    "nlp engineer",
    "deep learning engineer"
  ],
  "ai": [
    "ai engineer",
    "artificial intelligence engineer",
    "machine learning engineer",
    "data scientist",
    "python engineer"
  ],
  "ui/ux": [
    "ui/ux designer",
    "product designer",
    "ux designer",
    "ui designer",
    "web designer",
    "figma designer"
  ],
  "ux designer": [
    "ux designer",
    "product designer",
    "ui/ux designer",
    "interaction designer",
    "user researcher"
  ],
  "graphic designer": [
    "graphic designer",
    "visual designer",
    "brand designer",
    "digital designer",
    "creative designer"
  ],
  devops: [
    "devops engineer",
    "cloud engineer",
    "site reliability engineer",
    "sre",
    "aws engineer",
    "infrastructure engineer"
  ],
  cloud: [
    "cloud engineer",
    "aws engineer",
    "azure engineer",
    "devops engineer",
    "cloud architect"
  ],
  qa: [
    "qa engineer",
    "qa tester",
    "quality assurance engineer",
    "software tester",
    "automation tester",
    "sdet"
  ],
  tester: [
    "software tester",
    "qa engineer",
    "qa analyst",
    "automation tester",
    "manual tester"
  ],
  "digital marketing": [
    "digital marketing specialist",
    "seo specialist",
    "performance marketer",
    "growth marketer",
    "social media manager",
    "content marketer"
  ],
  marketing: [
    "marketing specialist",
    "digital marketer",
    "performance marketer",
    "growth marketer",
    "marketing coordinator"
  ],
  seo: [
    "seo specialist",
    "seo expert",
    "search engine optimization",
    "content marketer",
    "digital marketing specialist"
  ],
  "social media": [
    "social media manager",
    "social media specialist",
    "content creator",
    "community manager",
    "digital marketing specialist"
  ],
  content: [
    "content writer",
    "copywriter",
    "content strategist",
    "technical writer",
    "content creator"
  ],
  "appointment setter": [
    "appointment setter",
    "lead generation specialist",
    "cold caller",
    "inside sales representative",
    "sales development representative"
  ],
  sales: [
    "sales representative",
    "business development representative",
    "bdr",
    "sdr",
    "account executive",
    "inside sales"
  ],
  "customer support": [
    "customer support specialist",
    "customer service representative",
    "customer success manager",
    "technical support specialist"
  ],
  "human resources": [
    "hr specialist",
    "hr generalist",
    "recruiter",
    "talent acquisition specialist",
    "hr coordinator"
  ],
  recruiter: [
    "technical recruiter",
    "talent acquisition specialist",
    "it recruiter",
    "hr recruiter",
    "sourcer"
  ],
  "project manager": [
    "project manager",
    "scrum master",
    "product manager",
    "technical project manager",
    "program manager"
  ],
  "product manager": [
    "product manager",
    "associate product manager",
    "product owner",
    "technical product manager"
  ],
  sql: [
    "sql developer",
    "database developer",
    "database administrator",
    "sql engineer",
    "data engineer",
    "data analyst",
    "bi developer",
    "backend developer",
    "mysql developer",
    "postgresql developer"
  ],
  database: [
    "database developer",
    "database administrator",
    "dba",
    "sql developer",
    "data engineer",
    "data analyst",
    "backend developer"
  ],
  mysql: [
    "mysql developer",
    "database developer",
    "sql developer",
    "backend developer",
    "php developer"
  ],
  postgresql: [
    "postgresql developer",
    "database developer",
    "sql developer",
    "backend developer"
  ],
  mongodb: [
    "mongodb developer",
    "nosql developer",
    "backend developer",
    "full stack developer"
  ]
};

// LinkedIn's own placeholder ("jobs") and other searches that name no role.
const GENERIC_SEARCH_RE = /^((all|any|latest|new|remote|easy apply|jobs?|search|work|hiring|openings?|vacanc(y|ies))(\s+|$))*$/i;

function isGenericSearchKeyword(keyword) {
  return GENERIC_SEARCH_RE.test(String(keyword || "").trim());
}

/**
 * Other names for the same role. Only when the dictionary entry names the whole role: "Sales Executive" gets the
 * "sales" list, "Sales Operations Manager" doesn't (it used to search and take any sales job).
 */
function getAlternativeKeywordsForTerm(term) {
  const role = cpRoleTokens(term).sort().join(" ");
  if (!role) return [];
  for (const [key, synonyms] of Object.entries(KEYWORD_SYNONYM_DICTIONARY)) {
    if (cpRoleTokens(key).sort().join(" ") === role) return synonyms;
  }
  return [];
}
