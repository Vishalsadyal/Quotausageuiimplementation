# Upwork Applier: card + sidebar plan

Status: plan only, nothing built yet (2026-11-04).

Goal: add an "Upwork Proposal Copilot" card on `/dashboard/jobs/linkedin` and an "Upwork Proposals" entry in the dashboard sidebar. It follows the same pattern as the Naukri and Indeed cards.

## 1. Card on `/dashboard/jobs/linkedin`

File: `src/app/pages/dashboard/Jobs.tsx`

### 1.1 New entry in `extensionSuiteModules` (after the Indeed card)

```ts
{
  id: "upwork",
  name: "Upwork Proposal Copilot",
  tagline: "AI Proposals & Screening Answers",
  description: "Filters Upwork jobs to your skills, writes a tailored AI cover letter, answers the client's extra questions and logs every proposal. You review and click Submit.",
  icon: Laptop,                      // lucide-react
  badge: "Beta",
  badgeColor: "bg-green-100 text-green-800 border-green-200",
  activeRoute: "/dashboard/jobs/upwork",
  isCurrent: selectedProvider === "upwork",
  launchUrl: upworkSearchUrl(prefTitles[0] || "", {
    datePosted: prefDisplay("cp_pref_date_posted"),
  }),
  launchLabel: "Open Upwork Jobs",
  installed: upworkReady,            // same extension, new min version
  statusLabel: upworkStatus.label,
  statusColor: upworkStatus.color,
  storeUrl: extensionStoreUrl,
},
```

### 1.2 Search URL helper (next to `naukriSearchUrl` / `indeedSearchUrl`)

```ts
// Upwork job search for the first preferred title, newest first.
// The # marker tells the extension to show its Upwork panel.
function upworkSearchUrl(title: string, filters: { datePosted?: string }) {
  const params = new URLSearchParams({ q: title, sort: "recency" });
  return `https://www.upwork.com/nx/search/jobs/?${params.toString()}#autoapply-module=upwork`;
}
```

### 1.3 Other changes in `Jobs.tsx`

- **Icon colour:** add `module.id === "upwork" ? "bg-green-600"` to the icon colour chain (around line 3188).
- **Install status:** add `UPWORK_EXTENSION_VERSION`, the first extension version that has the Upwork module. Build `upworkReady` / `upworkStatus` the same way as `multiSiteReady` / `multiSiteStatus`. Until that version ships, the card shows "Update to vX" or "Not Detected".
- **Provider param:** `selectedProvider` (around line 824) only accepts `"indeed"` or `"linkedin"` today. Add `"upwork"`.
- **Beta gating:** add `"upwork"` to `HIDDEN_BETA_MODULES` at first. Remove it once the extension side works on the real site.

## 2. Sidebar

File: `src/app/layouts/DashboardLayout.tsx`

### 2.1 New top-level item, right after "Auto Apply"

```ts
{ name: 'Upwork Proposals', href: '/dashboard/jobs/upwork', icon: Laptop,
  matchPrefix: '/dashboard/jobs/upwork', badge: 'Beta' },
```

Import `Laptop` from `lucide-react`.

### 2.2 Active-state fix

"Auto Apply" currently uses `matchPrefix: '/dashboard/jobs'`, so it would also light up on `/dashboard/jobs/upwork`. Exclude the Upwork path from its match.

### 2.3 Sub-items

- `src/app/pages/dashboard/jobsSections.ts`: widen `JobsProvider` to `"linkedin" | "indeed" | "upwork"`.
- `DashboardLayout.tsx`: make `jobsProvider` detect `/dashboard/jobs/upwork`. Widen `showJobsSubItems` so the sub-items open under the Upwork entry too.
- Upwork shows Overview, Keywords, Screening Answers, Preferences and Applications. It does not show **Messages**, because the WhatsApp, email and comment outreach tools don't apply to Upwork.

### 2.4 Routing

No new route needed: `jobs/:provider` and `jobs/:provider/:section` already exist in `src/app/App.tsx`.

## 3. Small follow-ons

- `src/lib/extension-providers.ts`: add `"upwork"` to `ExtensionProvider` and an `upwork` config. It runs inside the main extension, like Naukri.
- `src/lib/job-source.ts`:
  - `parseUpworkJobId()`: parse the `~0…` job ID from `upwork.com/jobs/...` URLs.
  - `inferJobProvider()`: detect `upwork.com`.
  - `buildJobSourceUrl()`: return the Upwork job URL.
  - `jobProviderLabel()`: return `"Upwork"`.
- `src/content/assistantFaq.ts` and `src/content/assistantKnowledge.ts`: add `/dashboard/jobs/upwork` to the assistant's page list.

## 4. Before building the applier itself (extension, `src/upwork`)

- **Upwork's terms:** Upwork bans automated proposal submission, and accounts get suspended for it. Use **assist mode**: the extension writes the cover letter and fills the answers, and the user clicks Submit. The card copy should say "writes your proposal", not "auto-applies".
- **Connects:** every Upwork proposal costs Connects, which users pay Upwork for. The card should show a daily proposal limit.
- **Upwork-only preferences:** hourly rate or fixed bid amount, minimum client rating, require a verified payment method, and min/max client spend.
- **Cover letters:** generate them from the resume and job description with the existing AI pipeline. Store each one on the application row.

## 5. Feature set (based on "Upwork Application Agent" + competitor research)

Reference tool: "Upwork Application Agent" (Chrome extension). Its public listing names four features. Below, each one is mapped to how we'd build it on top of what AutoApply CV already has.

| Feature | What it means | How we build it |
|---|---|---|
| **Efficient Job Filtering** | Narrow the Upwork job search to relevant work | Reuse **Keywords** + **Preferences** sections. Add Upwork filters: hourly vs fixed, budget/rate range, client rating, verified payment, client spend, proposals count ("less than 5"), experience level. Extension scores each job card against the user's keywords and hides or dims low matches. |
| **Seamless Application Process** | One click to open the apply page; open the job description in a new tab; switch between the two | Panel button on each job card: **"Write proposal"**. It opens `/proposals/job/~0…/apply`, with the job description in a second tab. The panel keeps a "Back to job / Back to proposal" toggle. Same-tab flow like Indeed is the fallback. |
| **Automated Cover Letters** | LLM writes the cover letter; user can edit the prompt, review the result, then submit | Generate from resume + job description with the existing AI pipeline. **Editable prompt template** in Preferences (tone, length, opening line, portfolio links). Draft appears in the panel with **Regenerate / Shorter / More formal** buttons. Insert into Upwork's cover letter box. **The user clicks Submit.** |
| **Address Additional Questions** | Answer the client's extra screening questions | Read each question on the apply form. Answer from the **Screening Answers** bank first, then the LLM for new ones. New answers get saved back to the bank. Unanswerable questions pause the run, the same as LinkedIn pending questions. |

### Extras worth adding (seen in competitors: Upwrai, Upwork Helper, UpAlerts, Upwork Cover Letter Generator)

- **Generate button next to the field:** an inline "✨ Generate" button beside the cover letter box and each question box, not only in the panel.
- **Bid suggestion:** suggest an hourly rate or fixed bid from the client's budget and the user's rate in Preferences.
- **New-job alerts:** check the saved search every few minutes and notify on fresh matches. Being one of the first to apply matters on Upwork.
- **Proposal log:** every proposal is saved to Applications with job title, client, bid, Connects spent and cover letter text.

## 6. Upwork rules (research, 2026-11-04)

- Upwork's own help article ("Use bots and other automation properly") counts **any script, program, browser extension, or third-party service** that automatically sends requests, collects data, or acts faster or more often than a person could as a bot. Unauthorized use can lead to warnings or bans.
- Upwork's sanctioned route for automation is an **Upwork API key**, used within its intended scope.
- Industry consensus, from the vendor blogs: **AI-drafted, human-submitted** proposals are accepted. Extensions that **click Submit automatically** are treated as banned.
- **Decision:** we write the proposal and fill the fields, and **the user always clicks Submit**. No background scraping of many pages. Read only the page the user has open, at human speed. Market it as "Upwork Proposal Assistant", never "auto-apply bot".

Sources:
- [Upwork Help: Use bots and other automation properly](https://support.upwork.com/hc/en-us/articles/43342677368467-Use-bots-and-other-automation-properly)
- [Upwork Application Agent (ExtensionAuditor)](https://extensionauditor.com/scan/upwork-application-agent-jafoakdkfeenolpohnnielodcigmecjm)
- [Upwrai (Product Hunt)](https://www.producthunt.com/products/upwrai)
- [Upwork Helper (Chrome Web Store)](https://chromewebstore.google.com/detail/dhahaegmfhbfdgbobjanegohnmjmlcba)
- [UpAlerts (Chrome Web Store)](https://chromewebstore.google.com/detail/upalerts-ai-cover-letters/mohjajgdccdncohjeglnacfdchccegcg)
- [UpHunt: Upwork auto-apply, what's allowed vs banned](https://uphunt.io/blog/upwork-auto-apply-ethics-2026-whats-allowed-banned)
- [GigRadar: responsible automation on Upwork](https://gigradar.io/blog/responsible-automation-on-upwork)

## 7. Job filtering strategies (research, 2026-11-04)

Note: Reddit blocks our search tool, so these come from freelancer blogs and Upwork tool vendors (GigRadar, UpAlerts, BidPilotPro, UseOutbid, SnipeWork and others), not Reddit threads. Most of these sources sell Upwork tools. Their numbers are rough heuristics, not Upwork rules.

### 7.1 Strategies people use

1. **Bidding lanes.** Define 2–4 narrow lanes (service + industry + budget + tech stack) and run one saved search per lane. Don't use one broad search.
2. **Negative keywords.** Exclude noise words, for example "unpaid", "test task", "equity", "commission only", "long-term cheap", or tech the user doesn't do.
3. **Client quality first.** Most sources rank client signals above job text:
   - **Payment verified:** the strongest single signal. Unverified payment counts as a serious risk.
   - **Total spent:** $0 means unproven. Common "good" lines: **$500+**, or **$1,000+**.
   - **Hire rate:** below **20%** is a warning. **40–60%+** is good.
   - **Average hourly rate paid:** if the client always pays far below the user's rate, skip.
   - **Mismatch check:** for example, "big agency" in the post but under $100 spent.
4. **Low competition.** Prefer jobs with **fewer than 5 proposals**.
5. **Speed.** Apply within roughly **15–30 minutes** of posting. Vendors claim 3–5x better reply or hire rates for early proposals (unverified). Alerts on very specific searches are the usual way to do it.
6. **Scam filter.** Skip posts that push the conversation to WhatsApp, Telegram or email, ask for payment or crypto, or promise pay off-platform.
7. **60-second triage.** Fit → scope clear? → budget OK? → client signals OK? If any check fails, skip and save the Connects.

### 7.2 How we turn this into the product

**A. Hard filters, in the Upwork search URL.** These go into `upworkSearchUrl()` from Preferences. Verify the param names on the live site.

| Preference | Upwork search param (to verify) |
|---|---|
| Payment verified only | `payment_verified=1` |
| Client has hired before | `client_hires=1-9,10-` |
| Proposals under 5 / under 10 | `proposals=0-4` / `0-4,5-9` |
| Hourly vs fixed | `t=0` (hourly) / `t=1` (fixed) |
| Hourly rate range | `hourly_rate=MIN-MAX` |
| Fixed budget range | `amount=MIN-MAX` |
| Experience level | `contractor_tier=1,2,3` |
| Newest first | `sort=recency` |

**B. Soft score, in the extension, on each job card (0–100).** The panel shows the score and reasons as chips, e.g. "✅ $12k spent · ✅ 65% hire rate · ⚠️ 18 proposals".

| Signal | Weight (start) |
|---|---|
| Keyword / skill match with the user's lane | 30 |
| Payment verified | 15 |
| Client total spent (0 → $1k+) | 15 |
| Hire rate (20% → 60%+) | 10 |
| Avg rate paid vs user's rate | 10 |
| Proposals count (fewer = better) | 10 |
| Posted age (fresher = better) | 10 |

- Hide jobs below a **minimum score** (Preferences, default 50). Highlight jobs at 75+.
- **Hard skip**, whatever the score: negative keywords, scam phrases (WhatsApp, Telegram, crypto, "pay outside Upwork"), budget below the user's floor.

**B2. Client activity signals ("Activity on this job").** Upwork's job page shows a live activity box. The extension reads it and adds it to the score and chips.

| Field on Upwork | What it tells us | Score effect |
|---|---|---|
| **Last viewed by client**, e.g. "1 minute ago", "3 minutes ago", "2 hours ago", "yesterday" | The client is active right now and reading proposals | ≤ 15 min: **+10 (🔥 "Client active now")** · ≤ 1 hr: +5 · > 1 day: −5 · > 3 days: −10 |
| **Interviewing** (count) | The client has started talking to freelancers | 0: neutral · 1–3: +3 (serious client) · 5+: −5 (shortlist likely full) |
| **Invites sent** | The client is headhunting | More invites = more competition: −2 per 5 invites |
| **Unanswered invites** | Invited freelancers ignored the job, maybe a weak job | Many unanswered: −3 |
| **Hires** on this job | Already hired | ≥ 1 on a single-hire job: **hard skip** ("Already hired") |
| **Proposals** (range, e.g. "5 to 10") | Competition | Already in score B |
| **Client "member since" / last active** | Account age and activity | New account + $0 spent: −5 |

How it works:
- **Parse relative time.** "x minute(s)/hour(s)/day(s) ago", "yesterday" and "last week" become minutes. Store `clientLastViewedMin` on the job.
- **Chip examples:** "🔥 Viewed 1 min ago", "👀 Viewed 3 hrs ago", "💤 Not viewed in 4 days", "🗣 Interviewing 2", "✅ Hired, skip".
- **Sort option.** Preferences → "Sort by: Best score / Client active recently / Newest". "Client active recently" sorts by `clientLastViewedMin`.
- **Filter option.** "Only jobs the client viewed in the last X hours" (off / 1 h / 24 h / 3 days).
- **Where it's read.** The activity box is only on the job detail page or job slider, not the search list. The extension reads it **when the user opens a job** (or the job slider). It doesn't open jobs in bulk in the background, which keeps it within Upwork's bot rules (section 6). The values are cached per job ID for 10 minutes.
- **Refresh.** When the user returns to a job's tab, the extension re-reads "Last viewed". If it changed, for example from "2 hours ago" to "1 minute ago", the panel shows "Client just came back, good time to apply".
- **Saved to Applications.** The activity values at the moment of submitting are saved on the application row. Analytics can later show reply rate by "client viewed within X min".

**C. Lanes = saved searches.** In Preferences, users can create up to 4 lanes. Each lane has its own keywords, negative keywords and budget. The card's "Open Upwork Jobs" opens lane 1, and the panel switches between lanes.

**D. Speed.** Optional "new job" alert. While an Upwork tab is open, re-check the active lane's newest page at human speed (every few minutes, not faster), and show a browser notification for jobs scoring 75+. No background scraping (see section 6).

**E. Connects guard.** Show the job's Connects cost next to the score. Warn when a low-score job costs a lot of Connects. Keep a daily Connects budget in Preferences.

Sources:
- [GigRadar: Upwork search filters guide](https://gigradar.io/blog/the-ultimate-upwork-search-filters-guide)
- [GigRadar: how to get jobs on Upwork](https://gigradar.io/blog/how-to-get-jobs-on-upwork)
- [UpCat: Upwork search filters guide](https://upcat.app/upwork-search-filters-guide/)
- [Paul H Consulting: Upwork filtering and alerts](https://paulhconsulting.substack.com/p/upwork-filtering-and-alerts)
- [BidPilotPro: analyze an Upwork client before bidding](https://www.bidpilotpro.com/blogs/upwork-client-analysis-before-bidding)
- [UpAlerts: spot fake Upwork job posts](https://upalerts.app/blog/fake-upwork-jobs)
- [Upwex: Upwork scams 2026](https://upwex.io/blog/how-to-avoid-upwork-scams/)
- [Getmany: Upwork scams](https://getmany.com/blog/upwork-scams)
- [Moonlock: Upwork scams](https://moonlock.com/upwork-scams)
- [UseOutbid: the first 15 minutes](https://useoutbid.com/blog/what-happens-when-you-apply-late-on-upwork)
- [UseOutbid: why being first matters](https://useoutbid.com/blog/why-being-first-to-apply-on-upwork-matters)
- [SnipeWork: the speed advantage](https://snipework.com/blog/upwork-proposal-speed-advantage)

## 8. Open-source code to study (GitHub, 2026-11-04)

Use these to learn selectors, data shapes and UX. **Check each repo's license before copying any code.** Upwork's markup changes often, so expect any selector in these repos to be out of date.

### 8.1 Chrome extensions (closest to what we're building)

| Repo | What it does | What to learn from it |
|---|---|---|
| [lakpriya1s/upwork-helper-ai](https://github.com/lakpriya1s/upwork-helper-ai) | Highlights fresh jobs by age (1h / 2h / 4h colours), GPT cover letters from the user's profile, answers extra questions | **Closest match to our feature set.** Freshness colours, question-answer fill, profile → prompt |
| [siddiqqulhakim/upwork-analyzer-chrome-extension](https://github.com/siddiqqulhakim/upwork-analyzer-chrome-extension) | Scores jobs with a deterministic algorithm **before** calling the LLM, then writes proposals with Claude | **Same idea as our score (section 7.2 B).** Compare weights; score first, LLM only for jobs worth applying to (saves AI cost) |
| [jdc-cunningham/upwork-job-filter](https://github.com/jdc-cunningham/upwork-job-filter/) | Hides jobs by keyword or budget as you scroll | Hooking the **infinite-scroll job list** (MutationObserver on new cards), negative keywords |
| [sultanjewel/upwork-helper](https://github.com/sultanjewel/upwork-helper) | Gemini cover letters + pricing suggestion | Bid / price suggestion prompt |
| [dbbuilder/UpApply](https://github.com/dbbuilder/UpApply) | Extension + FastAPI backend for cover letters | Extension ↔ backend split (we use our Next.js API instead) |
| [neeilya/upwork-toolkit](https://github.com/neeilya/upwork-toolkit) | Published on Chrome Web Store: feed monitoring, cover letter templates | How a **store-approved** Upwork extension words its permissions and listing |
| [stekolshchykov/upwork-hunter](https://github.com/stekolshchykov/upwork-hunter) | RSS tracking + ChatGPT cover letters | Template system for cover letters |
| [richardadonnell/Upwork-Job-Scraper](https://github.com/richardadonnell/Upwork-Job-Scraper) | Extension that tracks new jobs, saves history, sends browser notifications or webhooks; has a `paymentVerified` field | **New-job alerts (section 7.2 D)**: "seen before" history and notifications |

### 8.2 Scrapers (for field names only, not for our approach)

| Repo | Useful part |
|---|---|
| [ScrapeUnblocker/upwork-jobs-scraper](https://github.com/ScrapeUnblocker/upwork-jobs-scraper) | Field list from the job page: `proposals`, `interviewing`, `invites_sent`, `hired`, `client_last_active_at`, payment verified, client spend and rating. **Matches our activity signals (section 7.2 B2).** It confirms these are on the job page only, one page fetch per job. |
| [omkarcloud/upwork-scraper](https://github.com/omkarcloud/upwork-scraper) | Job and client detail JSON shape (spend, hires, rating) |
| [villalonlester24-jpg/upwork-python-scrapy-scraper](https://github.com/villalonlester24-jpg/upwork-python-scrapy-scraper) | `payment_verified` in "detail mode"; again one request per job |

We **don't** build a server-side scraper. All of these fetch pages in bulk, which is exactly what Upwork's bot rules forbid (section 6).

### 8.3 Official Upwork GraphQL API (optional later path)

- [tryAGI/Upwork](https://github.com/tryAGI/Upwork) (C# SDK) wraps **`marketplaceJobPostingsSearch`**, with cursor pagination and sort by recency, plus a job-details call. Scopes needed: *Common Entities read-only* and *Read marketplace Job Postings*. The repo says `marketplaceJobPostings` (without "Search") is deprecated.
- Other repos using it ([logiagenesis/bpomax PR #29](https://github.com/logiagenesis/bpomax/pull/29), [hamed665/smartvisions PR #491](https://github.com/hamed665/smartvisions/pull/491), [NoatToan/job-seeking PR #58](https://github.com/NoatToan/job-seeking/pull/58)) add limits. They mention Upwork's API terms forbidding **continuous monitoring**, cap searches (e.g. 10 jobs per user-triggered search) and **delete Upwork job data after 24 hours**. That's their reading of the terms; verify it against Upwork's API terms.
- **Idea for v2:** request an Upwork API key and run the **job search and filtering** through the official API, user-triggered only. Proposal writing stays in the extension, and the user submits. This is the most ToS-safe way to do filtering and alerts. It depends on Upwork approving the key, and some repos say approval is slow.

### 8.4 Takeaways for our build

1. **Score first, LLM second** (from upwork-analyzer). Only generate a cover letter for jobs above the minimum score.
2. **MutationObserver on the job list** (from upwork-job-filter), so scores and chips appear as new cards load on scroll.
3. **Freshness colours** (from upwork-helper-ai): green < 1 h, yellow < 4 h, grey older. They go alongside our "Viewed x min ago" chip.
4. **"Seen" history** (from Upwork-Job-Scraper), so alerts never notify twice for the same job ID.
5. **Activity fields are job-page only**, confirmed by every scraper. Our "read when the user opens the job" design (section 7.2 B2) is the right one.

## 9. Watch & Score timer (capture new jobs, watch 15 min, then pass to apply)

Goal: catch a job as soon as it's posted, watch it for 15 minutes, and have the proposal ready by the end, so the user still applies inside the best 15–30 minute window.

```
Job posted ──► Captured (0 min)
                │
                ├─ Score #1 immediately
                │
                ├─ Score ≥ 80  → FAST LANE: draft proposal now, alert "Apply now 🔥"
                ├─ Score 50–79 → WATCH LANE: start 15-min timer
                └─ Score < 50  → drop

WATCH LANE:
   0 min   Score #1  + start drafting the cover letter + answers in the background
   5 min   Score #2  (re-read proposals, last viewed by client, interviewing, hires)
  10 min   Score #3
  15 min   Score #4 → final decision
            score still ≥ 50 and not falling → "Ready to apply" (draft already done)
            score fell / hired / job removed → drop, no Connects wasted
```

Rules:
1. **Fast lane.** Score 80+ jobs don't wait for the timer. Alert right away.
2. **Draft during the wait.** When the timer ends, the cover letter and answers are already written. The user only reviews and submits.
3. **Trend, not just score.** 70 → 75 → 82 means apply. 75 → 68 → 55 means skip, even though 55 passes. Drop if the score falls more than 15 points across checks.
4. **What each re-check catches:**
   - Client viewed the job: score up.
   - Proposals jump from under 5 to 10–15: score down.
   - Interviewing goes up: score down.
   - Hired: drop.
   - Job removed (often a scam taken down by Upwork): drop.
5. **Watch-list cap.** At most about 5 jobs watched at once. New captures queue behind them.
6. **The user always clicks Submit.** "Pass for applying" means a notification with the draft ready, never an auto-submit (section 6).

What the card shows:
`⏱ 7:32 left · Score 72 → 78 ↑ · 👀 Client viewed 2 min ago · 📝 Draft ready`

Saved per job: `capturedAt`, `scoreHistory[]` (time, score, reasons), `finalDecision`, `decidedAt`.

## 10. Always-on watcher (PC stays on)

The user leaves the PC on with an Upwork tab open, and the extension keeps watching. Alerts go out through **WhatsApp Web on the same PC**, the same way the WhatsApp outreach tool sends. No phone app needed.

1. **Human-like timing.** Don't check on an exact 5-minute rhythm all day and night. Use a random interval of about 4–7 minutes, pause in the user's quiet hours (Preferences, e.g. 1 am–7 am) and set a daily cap on page checks.
2. **Stay awake.** Use `chrome.alarms` for timers, because background tabs get slowed down. Onboarding adds a "Keep PC awake / don't sleep" step. If no check has run for 15+ minutes, the dashboard shows **"Watcher paused"**.
3. **WhatsApp alert with the draft included,** so the user can paste it into the Upwork mobile app if they're away from the PC:
   ```
   🔥 Score 86 · React dashboard fix · $500 fixed
   👀 Client viewed 2 min ago · 3 proposals
   📝 Cover letter: <draft>
   🔗 Open job: <link>
   ```
4. **Logged out or captcha.** Stop watching and send one WhatsApp alert, "Upwork needs you to log in". Never try to get past a captcha.
5. **Status on the dashboard card:** "Watching 3 jobs · last check 2 min ago · 14 captured today".

## 11. Extras

**Should have**
1. **Hidden instruction detection.** Clients hide tests in the post, like "Start your proposal with the word 🍌" or "Mention your favourite tool". Detect these lines, force the cover letter to follow them, and show a ✅ "Client instruction followed" check before submit.
2. **First-2-lines check.** The client only sees the opening lines in their list. Before submit, warn if the opening is generic ("Hi, I am a…", "Dear Sir") or doesn't mention the client's problem.
3. **Connects return tracking.** Track Connects spent against replies and hires, per lane and per score range. After about 20 proposals, show a tip like "Jobs scoring under 60 never replied, raise your minimum to 60".

**Nice to have**

4. **Boost suggestion.** Suggest extra Connects to boost only on fast-lane jobs with few proposals. Never by default.
5. **Repost detection.** If the same client reposts the same job, show a "Reposted" chip (maybe unclear scope or low budget).
6. **Specialized profile picker.** Each lane remembers which Upwork specialized profile and which resume to use.
7. **Time-zone overlap.** Show the client's local time, and add a small score bonus when their working hours overlap the user's.

## 12. Plan gating: Pro Connect only (OFF during testing)

- Upwork Proposal Copilot is a **Pro Connect** feature. Free and other plans see the card, but with a 🔒 "Pro Connect" lock and an upgrade button.
- **For now, while testing: no plan check.** Everyone who can see the card (beta flag, `HIDDEN_BETA_MODULES`) can use it.
- Add an `UPWORK_REQUIRES_PRO_CONNECT = false` flag next to the module list. Flip it to `true` at launch. Check the plan both on the dashboard card and on the API that drafts proposals.

## 13. Match jobs with the user's dashboard data

The user has already filled most of what we need on the dashboard for LinkedIn, Naukri and Indeed. Reuse it, so Upwork works without a second setup. Only Upwork-specific settings are new (prefix `cp_pref_upwork_*`).

### 13.1 What we reuse

| Dashboard data (where it lives today) | Used for on Upwork |
|---|---|
| **Resume**: `UserResume.parsedData` / `resumeText` (skills, titles, years, projects) | **Skill match** in the score; past projects and results quoted in the cover letter |
| **Keywords page** (keyword dictionary: include terms + excluded words) | Keyword match and **negative keywords** (hard skip) |
| `cp_pref_search_terms` (preferred job titles) | Default **lanes** (one saved Upwork search per title, max 4) |
| `cp_pref_excluded_keywords` | Negative keywords, merged with the Keywords page |
| `cp_pref_excluded_companies` | Excluded clients (by client name, when Upwork shows it) |
| `cp_pref_experience_levels` / `cp_pref_years_of_experience` | Upwork experience level filter (`contractor_tier`): Entry / Intermediate / Expert |
| `cp_pref_salary_min` / `cp_pref_desired_salary` | Starting point for the **minimum hourly rate / fixed budget** (converted to USD; the user confirms it once) |
| `cp_pref_preferred_countries` | Client country / **time-zone overlap** bonus (section 11) |
| `cp_pref_date_posted` | Max job age to show |
| **Screening Answers** bank | Answers to the client's extra questions (section 5) |
| `User.portfolioUrl`, `User.linkedinUrl` | Links added to the cover letter |
| **Applications** history (`Application`, provider `upwork`) | Never apply to the same job twice; reply/hire outcomes tune the score (section 11, Connects tracking) |

### 13.2 New, Upwork-only settings (Preferences → Upwork)

`cp_pref_upwork_hourly_min`, `cp_pref_upwork_fixed_min`, `cp_pref_upwork_payment_verified_only`, `cp_pref_upwork_min_client_spend`, `cp_pref_upwork_min_hire_rate`, `cp_pref_upwork_max_proposals`, `cp_pref_upwork_min_score`, `cp_pref_upwork_quiet_hours`, `cp_pref_upwork_daily_connects`, `cp_pref_upwork_lanes` (list of lanes: keywords, negative keywords, budget, specialized profile).

The first time the user opens Upwork, prefill these from 13.1 and show a "Check your Upwork settings" card.

### 13.3 How matching works (cheap first, AI last)

1. **Hard filters** (search URL + negative keywords + excluded clients + already applied) drop most jobs for free.
2. **Keyword / skill overlap.** Compare the job title, description and Upwork skill tags against resume skills + Keywords page terms. This is fast and runs in the extension, and it gives the "Profile match" part of the score (30 points, section 7.2 B).
3. **AI match, only for jobs scoring 50+.** Send the job + a short profile summary to our API. It returns a fit score (0–10) and one line, "why you fit". This catches matches keyword overlap misses (e.g. "Next.js" job, "React" resume).
4. **Show why.** Chips on the card: "✅ Matches: React, Node.js, Stripe · ✅ 5 yrs fits Expert · ⚠️ Missing: GraphQL".
5. **Use the same profile in the proposal.** The cover letter uses the matched skills and the most relevant resume project, so the match and the proposal tell the same story.

### 13.4 Sync

The extension already gets dashboard preferences and screening answers for the LinkedIn, Naukri and Indeed modules. The Upwork module reads the same sync, plus the new `cp_pref_upwork_*` keys. No new login or setup in the extension.

## 14. How we search (one tab, newest first, refresh about every minute)

Design: open **one** Upwork search page in the user's logged-in tab, sorted by newest, with all the user's keywords in one query. Refresh it about every minute, and pick out the related jobs.

### 14.1 The search page

```
https://www.upwork.com/nx/search/jobs/?q=(react OR "next.js" OR node OR stripe) -wordpress
  &sort=recency&payment_verified=1&proposals=0-4,5-9&t=0,1&hourly_rate=15-&contractor_tier=2,3
```

- **Keywords:** from the resume skills, the Keywords page and `cp_pref_search_terms` (section 13), joined with `OR`. Keep it to **8–10 keywords max**. Long queries give noisy results, so precision comes from our score, not the query.
- **Excluded words:** negative keywords as `-word`.
- **Filters:** Upwork filters from Preferences go into the URL (param names to verify on the live site, section 7.2 A).
- **Bonus feed (optional):** Upwork's own "Most Recent" / "Best Matches" feeds (`/nx/find-work/...`), which Upwork already matches to the user's profile.
- **Build it** with `upworkSearchUrl()` (section 1.2), extended with these params.

### 14.2 Refresh loop

| Rule | Value |
|---|---|
| Base refresh | **60–120 s, random**, never exactly 60 s |
| Quiet back-off | 3 refreshes with no new job: slow to 3–5 min. As soon as a new job appears, back to 60–120 s |
| Active hours | User setting, e.g. 9 am–11 pm; paused in quiet hours (section 10) |
| Daily cap | e.g. **600 refreshes/day**, then pause and tell the user |
| How | **Reload the page** (like pressing F5), using `chrome.alarms`. Don't call Upwork's internal search API directly: it looks more like a bot and breaks when Upwork changes it |
| Captcha / logged out | Stop at once, one WhatsApp alert, no retry loop |

### 14.3 On each refresh

1. Read the top job cards: job ID (`~0…`), title, posted time ("2 minutes ago"), budget/rate, skills, proposals, payment verified, client spend, country.
2. **New only:** skip job IDs in the "seen" list (kept 7 days), and skip jobs older than 60 min.
3. **Hard filters:** excluded words, excluded clients, scam phrases, already applied (section 13.1).
4. **Score** against the dashboard profile (sections 7.2 B and 13.3).
5. **50+:** open the job slider at human pace and read the activity box (section 7.2 B2), then start the **Watch & Score timer** (section 9). **80+:** fast lane, alert now.
6. Under 50: mark as seen and ignore.

### 14.4 Why this design

- One combined search means one reload covers every keyword, so a ~1 minute refresh catches jobs in their first 1–2 minutes. That's well inside the best 15–30 minute window.
- The random interval, back-off, active hours and daily cap keep it close to how a person refreshes. The risk is to the **user's Upwork account**, so these guards are not optional.
- Later (v2), if Upwork approves an API key, the official `marketplaceJobPostingsSearch` API can replace the page reading (section 8.3).

## 15. Order of work

1. **Dashboard (about 1 day)**
   - Card (section 1) and sidebar (section 2), behind `HIDDEN_BETA_MODULES`.
   - Provider, job-source and assistant updates (section 3).
   - Upwork Preferences: the `cp_pref_upwork_*` keys, prefilled from dashboard data (section 13.2).
   - `UPWORK_REQUIRES_PRO_CONNECT = false` (section 12).
2. **Extension, search and scoring:**
   - Search tab and refresh loop (section 14).
   - Read the job cards, the "seen" list, hard filters, keyword and skill score.
   - Score and reason chips on each card.
3. **Extension, client activity:** read the job slider's activity box (section 7.2 B2) and run the Watch & Score timer (section 9).
4. **Proposal writing:**
   - Our API: AI match (section 13.3), cover letter, answers to the client's questions.
   - Hidden instruction detection and the first-2-lines check (section 11).
   - Fill the Upwork form. **The user clicks Submit.**
5. **Alerts:** always-on watcher rules and WhatsApp Web alerts with the draft included (section 10).
6. **Tracking:** log proposals to Applications, Connects return tracking (section 11).
7. **Testing:** mock pages first, then the real site on a test Upwork account. Watch for captchas or warnings.
8. **Launch:**
   - Flip `UPWORK_REQUIRES_PRO_CONNECT = true` and remove the beta flag.
   - Add an Upwork landing page for SEO.
   - Run Prisma migrations if any were added.
