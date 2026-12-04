// Salary questions in another currency ("expected monthly salary in USD?", or a job in Dubai that just asks for
// the expected salary). The user saves one yearly figure in their own currency; this converts it to what the form
// wants. Before, 6 lakh a year was answered as "50000" to a question in dollars.

// Rupees per unit. Approximate on purpose: answers are rounded, so a few percent don't matter.
const RUPEES = {
  INR: 1, USD: 90, EUR: 104, GBP: 120, AED: 24.5, SAR: 24, QAR: 24.7, KWD: 293, OMR: 234, BHD: 239,
  CAD: 65, AUD: 59, NZD: 52, SGD: 69, HKD: 11.5, MYR: 21, CHF: 112,
} as const;
export type Currency = keyof typeof RUPEES;

// Currencies where pay is normally quoted per month when the question doesn't say.
const MONTHLY = new Set<Currency>(["AED", "SAR", "QAR", "KWD", "OMR", "BHD", "SGD", "HKD", "MYR"]);

const IN_TEXT: Array<[Currency, RegExp]> = [
  ["SGD", /\bsgd\b|\bs\$/i], ["HKD", /\bhkd\b|\bhk\$/i], ["AUD", /\baud\b|\ba\$/i], ["NZD", /\bnzd\b|\bnz\$/i],
  ["CAD", /\bc(ad|dn)?\$|\b(in|\() ?cad\b|canadian dollar/i], // "CAD" alone is usually the drawing software
  ["EUR", /€|\beur\b|\beuros?\b/i], ["GBP", /£|\bgbp\b|\bpounds?\b/i], ["AED", /\baed\b|dirham/i], ["SAR", /\bsar\b|saudi ri(y)?al/i],
  ["QAR", /\bqar\b|qatari ri(y)?al/i], ["KWD", /\bkwd\b/i], ["OMR", /\bomr\b/i], ["BHD", /\bbhd\b/i], ["MYR", /\bmyr\b|ringgit/i], ["CHF", /\bchf\b/i],
  ["USD", /\$|\busd\b|\bdollars?\b/i],
  ["INR", /₹|\b(inr|rs|rupees?|lpa|lakhs?|lacs?|crores?|ctc)\b/i],
];
const PLACES: Array<[Currency, RegExp]> = [
  ["INR", /\bindia\b/i],
  ["AED", /united arab emirates|\buae\b|dubai|abu dhabi|sharjah/i], ["SAR", /saudi arabia|riyadh|jeddah/i], ["QAR", /qatar|doha/i], ["KWD", /kuwait/i],
  ["OMR", /\boman\b|muscat/i], ["BHD", /bahrain/i], ["SGD", /singapore/i], ["HKD", /hong kong/i], ["MYR", /malaysia|kuala lumpur/i],
  ["GBP", /united kingdom|\buk\b|england|scotland|london/i], ["CHF", /switzerland/i], ["CAD", /canada|toronto|vancouver/i],
  ["AUD", /australia|sydney|melbourne/i], ["NZD", /new zealand/i], ["USD", /united states|\busa\b|\bu\.s\.a?\b/i],
  ["EUR", /germany|france|netherlands|ireland|spain|italy|portugal|belgium|austria|finland|greece/i],
];
const find = (list: Array<[Currency, RegExp]>, text: string) => list.find(([, re]) => re.test(text))?.[0] || null;

export const currencyOfPlace = (place: string) => find(PLACES, place);
export const currencyInText = (text: string) => find(IN_TEXT, text);

type Period = "hour" | "month" | "year";
const PER_YEAR: Record<Period, number> = { hour: 2080, month: 12, year: 1 };
function periodIn(text: string): Period | null {
  if (/\bhour|\bhrly\b|\/ ?hr\b|\bper hr\b/i.test(text)) return "hour";
  if (/month|\/ ?mo\b|\bpm\b|in.hand|take.home/i.test(text)) return "month";
  if (/year|annual|annum|\/ ?yr\b|\bp\.?a\.?\b/i.test(text)) return "year";
  return null;
}

/** What a question about pay wants: the currency, and whether the question itself names it. */
export function askedCurrency(question: string, jobLocation: string, home: Currency): { currency: Currency; named: boolean } {
  if (/local currency|your currency/i.test(question)) return { currency: home, named: true };
  const named = currencyInText(question);
  // "$" in Canada, Australia or Singapore means their dollar.
  if (named === "USD" && !/\busd\b|us ?\$|us dollar/i.test(question)) {
    const local = currencyOfPlace(jobLocation);
    if (local && ["CAD", "AUD", "NZD", "SGD", "HKD"].includes(local)) return { currency: local, named: true };
  }
  if (named) return { currency: named, named: true };
  return { currency: currencyOfPlace(jobLocation) || home, named: false };
}

export const convertMoney = (amount: number, from: Currency, to: Currency) => (amount * RUPEES[from]) / RUPEES[to];

/** Yearly amount from "$3000 per month", "60000 USD", "$15/hour", "$60k": the highest one in the text. */
export function yearlyForeignMoney(text: string): number | null {
  const amounts = [...text.replace(/(\d),(?=\d{3})/g, "$1").matchAll(/(\d+(?:\.\d+)?)\s*(k\b)?/gi)].map((m) => Number(m[1]) * (m[2] ? 1000 : 1)).filter((n) => n >= 5);
  if (!amounts.length) return null;
  const n = Math.max(...amounts);
  return n * PER_YEAR[periodIn(text) || (n < 200 ? "hour" : n < 15000 ? "month" : "year")];
}

/** The lower end of a pay range the job states ("$60,000 - $80,000 per year"), per year, else null. */
function statedMinimum(text: string, currency: Currency): number | null {
  const range = /(.{0,12}?)(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:-|–|—|to)\s*(?:[^\d\s]{1,4}\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|m|b)?\b(.{0,30})/gi;
  for (const m of text.matchAll(range)) {
    const around = `${m[1]} ${m[0].slice(m[1].length)}`;
    const period = periodIn(m[6]);
    if (!period || /m|b/i.test(m[5] || "")) continue;
    const found = currencyInText(around);
    if (found !== currency && !(found === "USD" && /\$/.test(around) && ["CAD", "AUD", "NZD", "SGD", "HKD"].includes(currency))) continue;
    const low = Number(m[2].replace(/,/g, "")) * (m[3] || m[5] ? 1000 : 1) * PER_YEAR[period];
    const rupees = low * RUPEES[currency];
    if (rupees > 100_000 && rupees < 50_000_000) return low;
  }
  return null;
}

function rounded(n: number) {
  const step = n >= 10000 ? 500 : n >= 1000 ? 50 : n >= 100 ? 10 : 1;
  return n <= 0 ? 0 : Math.max(1, Math.round(n / step) * step);
}

/**
 * The user's yearly pay as the form wants it. For an expected salary, a range the job states lifts the answer to
 * the range's lower end, so nobody asks for less than the job pays anyone.
 */
export function payInCurrency(input: { yearly: number; home: Currency; currency: Currency; named: boolean; question: string; type: string; expected: boolean; jobText: string }) {
  const { currency, question } = input;
  const period = periodIn(question) || (MONTHLY.has(currency) ? "month" : "year");
  const own = convertMoney(input.yearly, input.home, currency);
  const stated = input.expected ? statedMinimum(question, currency) ?? statedMinimum(input.jobText, currency) : null;
  const amount = rounded(Math.max(own, stated || 0) / PER_YEAR[period]);
  // A text field that doesn't name the currency needs it said.
  const answer = input.named || !/^text/.test(input.type) ? String(amount) : `${currency} ${amount} per ${period}`;
  return { answer, jobOnly: !input.named || Boolean(stated && stated > own) };
}
