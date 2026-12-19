// Hand-written bodies for search-driven guides (Nov 2026), keyed by slug.
// Each one answers a query Search Console showed us ranking for without a matching page.
export const GUIDE_ARTICLES: Record<string, string> = {
  // GSC Oct 2026: "automatically update ats from linkedin", 69 impressions at position 18.5, landing on the home page.
  "automatically-update-ats-from-linkedin": `
    <p>To <strong>sync LinkedIn with your ATS</strong> and keep it updated automatically, there are two routes, depending on which side of the hiring table you sit. <strong>Recruiters</strong> connect LinkedIn to their applicant tracking system with an official integration, so candidates, InMails and notes flow into the ATS without copy-paste. <strong>Job seekers</strong> cannot write into an employer's ATS, but every LinkedIn Easy Apply sends your profile and resume straight into it, so the way to "update the ATS" is to update what LinkedIn sends, and then track your own applications automatically on your side. This guide covers both.</p>

    <h2>For recruiters: sync LinkedIn with your ATS</h2>

    <h3>1. Check whether your ATS has a LinkedIn integration</h3>
    <p>Most widely used applicant tracking systems list LinkedIn on their integrations or marketplace page. LinkedIn's own programs for this are <strong>Recruiter System Connect</strong>, which links LinkedIn Recruiter to the ATS, and <strong>Apply Connect</strong>, which lets candidates apply on LinkedIn while the application lands in your ATS. Search your ATS's help centre for "LinkedIn" to see which of these it supports and on which plan.</p>

    <h3>2. Turn it on from both ends</h3>
    <p>The setup is usually done by an admin: enable the integration inside the ATS, then confirm it from LinkedIn Recruiter's admin settings. Expect to map a few things, such as which jobs sync, which stages exist, and who in the team can see synced records.</p>

    <h3>3. What syncs once it is on</h3>
    <ul>
      <li>Candidates you save or message in LinkedIn Recruiter can be exported to the ATS as profiles.</li>
      <li>ATS activity (stage, notes, who owns the candidate) can show up inside LinkedIn Recruiter, so recruiters stop contacting someone a colleague is already talking to.</li>
      <li>With Apply Connect, applications to your LinkedIn job posts arrive in the ATS directly instead of in a separate LinkedIn inbox.</li>
    </ul>
    <p>Exactly which fields sync depends on the ATS and the contract, so test with one job and one candidate before rolling it out to the whole team.</p>

    <h3>4. No integration? The fallback</h3>
    <p>If your ATS has no LinkedIn connector, the usual fallback is to post jobs with an "apply on company website" link, so applications go through the ATS form, and to add sourced candidates by importing their resume rather than retyping the profile. Avoid scraping tools that copy LinkedIn profiles in bulk: they break LinkedIn's terms and can get the recruiter account restricted.</p>

    <h2>For job seekers: what reaches the employer's ATS from LinkedIn</h2>
    <p>When you use <strong>Easy Apply</strong>, the employer receives your answers to the screening questions, the resume you attached and your contact details. If the employer uses Apply Connect or a similar integration, that goes straight into their ATS. So the employer's record of you is only as current as what LinkedIn sent on the day you applied.</p>

    <h3>Keep what LinkedIn sends up to date</h3>
    <ul>
      <li><strong>Resume:</strong> upload your latest version in LinkedIn's job application settings and delete the old ones, so Easy Apply does not pick an outdated file.</li>
      <li><strong>Contact details:</strong> the phone number and email in your LinkedIn profile are what recruiters will use. Check them before a round of applications.</li>
      <li><strong>Screening answers:</strong> notice period, expected salary and years of experience change. Old answers saved in a browser autofill are a common source of wrong data in ATS records.</li>
      <li><strong>Profile headline and current role:</strong> recruiters often see these next to your application. If you changed jobs, update them first.</li>
    </ul>
    <p>Already applied with old details? You cannot edit a submitted application on LinkedIn. Message the recruiter or reply to the confirmation email with the correction, and attach the updated resume.</p>

    <h3>Track your own applications automatically</h3>
    <p>Employers have an ATS, and you should have the job seeker's version of one: a tracker that records every application without you typing it in. <a href="/auto-apply-linkedin">AutoApply CV</a> does this as part of auto-applying. Each LinkedIn Easy Apply, Naukri or Indeed application it submits is logged in your dashboard with the company, role, date and outcome, and the answers you give once are reused on the next form, so the details employers receive stay consistent.</p>

    <h2>Quick answers</h2>
    <h3>How do I sync LinkedIn with my ATS?</h3>
    <p>Check your ATS's integrations page for LinkedIn (usually Recruiter System Connect and Apply Connect), have an admin enable it in the ATS, then confirm it in LinkedIn Recruiter's admin settings. Test with one job before turning it on for the whole team.</p>
    <h3>Can LinkedIn update an ATS automatically?</h3>
    <p>Yes, if the ATS supports a LinkedIn integration such as Recruiter System Connect or Apply Connect and an admin has turned it on. Without one, nothing syncs automatically.</p>
    <h3>Does Easy Apply go into the company's ATS?</h3>
    <p>With Apply Connect or a similar integration, yes. Otherwise the application stays in LinkedIn's applicant list, where recruiters review it or move it to their ATS themselves.</p>
    <h3>How do I update my resume after applying on LinkedIn?</h3>
    <p>Upload the new file in your LinkedIn job application settings for future applications. For one you already sent, email or message the recruiter with the updated resume.</p>

    <p><strong>Next step:</strong> fix your resume and screening answers once, then let the <a href="/auto-apply-chrome-extension">AutoApply CV extension</a> reuse them on every application and keep the tracker for you. It is <a href="/signup">free to start</a>.</p>
  `,

  // GSC Nov 2026: "auto-applied" 92 impressions at #6.9 on the home page, 1 click: people want the meaning.
  "what-does-auto-applied-mean": `
    <p><strong>"Auto-applied" means an application was sent for you automatically</strong>, by a job portal feature or an auto apply tool, instead of you opening the job and pressing Apply yourself. The employer receives a normal application: your profile, resume and answers. It does not mean you were shortlisted, and it does not mean the recruiter has seen it yet.</p>

    <h2>Where you see "auto-applied"</h2>
    <ul>
      <li><strong>In an auto apply tool's tracker.</strong> Tools like <a href="/auto-apply-linkedin">a LinkedIn apply bot</a> list every job they applied to for you, usually with the date, company and role.</li>
      <li><strong>On job portals that apply on your behalf.</strong> Some portals and recruitment services send your profile to matching jobs and label those applications differently from the ones you sent by hand.</li>
      <li><strong>In emails.</strong> A confirmation such as "your application was sent" for a job you don't remember opening usually means a tool or a portal setting applied for you.</li>
    </ul>

    <h2>Auto-applied vs applied: what is the difference?</h2>
    <p>For the employer there is usually no difference: the application lands in the same list or applicant tracking system (ATS) as everyone else's. The difference is on your side: you did not read that job description before it was sent. That is why the quality of the tool's filters matters more than how many jobs it applies to.</p>

    <h2>Is auto-applying bad for your chances?</h2>
    <p>Not by itself. It hurts when applications go to jobs you don't fit, with an old resume or wrong answers to screening questions. It helps when the tool only applies to jobs that match your titles, location and experience, and answers questions the way you would. Before you rely on any tool, check that it:</p>
    <ul>
      <li>applies only to jobs that match the filters you set, and skips the rest;</li>
      <li>uses your latest resume and your saved answers (notice period, expected CTC, years of experience);</li>
      <li>works at a human pace and respects each site's daily limits;</li>
      <li>logs every application, so you know where you applied.</li>
    </ul>

    <h2>What to do after you were auto-applied</h2>
    <ol>
      <li><strong>Open your tracker</strong> and read the job descriptions of the roles you were applied to, so you are ready if a recruiter calls.</li>
      <li><strong>Follow up on the best matches.</strong> A short message to the recruiter often matters more than the application itself. Many recruiters share their WhatsApp number or email in hiring posts; see our <a href="/hr-whatsapp-contacts">HR WhatsApp contacts</a> page.</li>
      <li><strong>Fix wrong answers at the source.</strong> If a tool answered a screening question badly, update the saved answer so the next application is right.</li>
    </ol>

    <h2>Quick answers</h2>
    <h3>Does "auto-applied" mean the recruiter saw my application?</h3>
    <p>No. It only means it was sent. "Viewed" or "seen" statuses, where a portal shows them, are the ones that tell you a recruiter opened it.</p>
    <h3>Can I withdraw an auto-applied application?</h3>
    <p>Where the portal lets you withdraw any application, you can withdraw this one the same way. Otherwise reply to the confirmation email or message the recruiter.</p>
    <h3>How do I auto apply on LinkedIn, Naukri and Indeed?</h3>
    <p>Use a browser extension that works in your own logged-in session, such as AutoApply CV for <a href="/auto-apply-linkedin">LinkedIn Easy Apply</a>, <a href="/naukri-auto-apply">Naukri</a> and <a href="/indeed-auto-apply">Indeed</a>. It is <a href="/signup">free to start</a> with 3 auto-applies a day.</p>
  `,

  // GSC Nov 2026: "which auto apply tool actually works" 24 impressions at #7.8 on the home page, 0 clicks.
  "which-auto-apply-tool-actually-works": `
    <p>The auto apply tool that "actually works" is the one that gets you <strong>interviews</strong>, not the one that sends the most applications. Most tools can press Apply. The difference is whether they pick the right jobs, answer screening questions correctly and keep you out of trouble with the job site. Use this checklist on any tool before you pay for it.</p>

    <h2>The 7-point checklist</h2>
    <h3>1. Does it apply only to jobs that match you?</h3>
    <p>Look for filters on job title, location, experience, work mode, date posted, exclude words and companies to avoid. A tool that applies to "everything" fills recruiters' inboxes with mismatched applications and gets you very few replies.</p>
    <h3>2. Does it answer screening questions with your real answers?</h3>
    <p>Notice period, expected CTC, years of experience and work authorization decide whether you get filtered out. The tool should reuse answers you saved and ask you when it doesn't know, not guess.</p>
    <h3>3. Does it work in your own browser session?</h3>
    <p>Tools that ask for your LinkedIn or Naukri password and log in from their servers put your account at risk. Browser extensions that work in your own logged-in tab don't need your password.</p>
    <h3>4. Does it respect daily limits and pace?</h3>
    <p>LinkedIn, Naukri and Indeed all limit how fast and how much you can apply. A good tool waits between jobs, stops at the site's daily limit and pauses for human checks instead of trying to get around them.</p>
    <h3>5. Does it cover the sites you actually use?</h3>
    <p>In India most job seekers use Naukri and LinkedIn, often Indeed too. A tool that only works on one site means juggling several tools and trackers. Compare them in our <a href="/blog/linkedin-vs-naukri-vs-indeed-auto-apply-jobs-india">LinkedIn vs Naukri vs Indeed guide</a>.</p>
    <h3>6. Does it track every application?</h3>
    <p>You need a list of where you applied, when, and the outcome, so you can follow up and prepare when a recruiter calls.</p>
    <h3>7. Is the price fair for what you get?</h3>
    <p>Starting prices vary a lot. From public reviews (approximate, November 2026): LiftmyCV about $9.99/month, JobCopilot from about $28/month, AIApply about $49/month for 100 applications, LazyApply about $99/year paid upfront. Check what is limited on each plan: number of applications, sites and AI answers.</p>

    <h2>Red flags</h2>
    <ul>
      <li>Promises of a guaranteed job or a fixed number of interviews.</li>
      <li>Asking for your job site password.</li>
      <li>"Unlimited applications per hour" with no pace control.</li>
      <li>No way to see or edit the answers it gives employers.</li>
      <li>No list of the applications it sent.</li>
    </ul>

    <h2>How AutoApply CV measures up</h2>
    <p>AutoApply CV is a Chrome extension that works in your own logged-in tab on <a href="/auto-apply-linkedin">LinkedIn Easy Apply</a>, <a href="/naukri-auto-apply">Naukri</a> and <a href="/indeed-auto-apply">Indeed</a>. It applies only to jobs that match your dashboard filters, answers screening questions from your saved answers (and asks you when it isn't sure), waits between jobs, stops at daily limits and logs every application in one tracker. It is free to start with 3 auto-applies a day, and Starter is ₹99 for 7 days for unlimited applies. See <a href="/pricing">pricing</a>.</p>

    <h2>Quick answers</h2>
    <h3>Do auto apply tools really work?</h3>
    <p>They save time on the form-filling. Whether they get you interviews depends on your resume, the jobs they pick and the answers they give. Set them up carefully and check the first few applications.</p>
    <h3>Is it safe to use an auto apply tool on LinkedIn or Naukri?</h3>
    <p>No tool can promise an account will never be restricted. Lower the risk with a tool that works in your own browser, keeps a human pace and stays within daily limits.</p>
    <h3>What is the best free auto apply tool?</h3>
    <p>Look for a free plan that lets you try the real thing on the sites you use. AutoApply CV's free plan gives 3 auto-applies a day on LinkedIn, Naukri and Indeed. <a href="/signup">Start free</a>.</p>
  `,

  // GSC 19 Dec 2026: people searching other tools' names ("robot apply", "applybot", "applyvia",
  // "let me apply chrome extension", about 120 impressions a month) land on our home page. Neutral comparison:
  // no claims about what those tools do or cost, only what to check, and what AutoApply CV does.
  "letmeapply-applyvia-robot-apply-alternative": `
    <p>If you searched for <strong>LetMeApply</strong>, <strong>ApplyVia</strong>, <strong>Robot Apply</strong> or another <strong>apply bot</strong>, you want a tool that fills job applications for you. AutoApply CV is a free alternative built for job seekers in India: one Chrome extension that auto applies on <a href="/auto-apply-linkedin">LinkedIn Easy Apply</a>, <a href="/naukri-auto-apply">Naukri</a> and <a href="/indeed-auto-apply">Indeed</a>, with prices in rupees. Below is how to compare any of these tools fairly, and what AutoApply CV does on each point.</p>
    <p>Tools change their features and prices often, so check each one's own website on the day you decide. We don't make claims here about what other tools do.</p>

    <h2>Compare on these 6 points</h2>

    <h3>1. Which job sites it works on</h3>
    <p>In India most openings are on Naukri and LinkedIn. Many apply bots are built for US job boards. Check that the tool supports the sites you actually use.</p>
    <p><strong>AutoApply CV:</strong> LinkedIn Easy Apply, Naukri (including the recruiter chatbot questions) and Indeed, from one extension and one dashboard.</p>

    <h3>2. Whether it applies only to jobs that fit you</h3>
    <p>Volume without matching gets you very few replies. Look for filters on title, experience, location, work mode, date posted, exclude words and companies to skip.</p>
    <p><strong>AutoApply CV:</strong> all of these filters, plus a list of companies to avoid. It skips a job and tells you why when the job doesn't match.</p>

    <h3>3. How it answers screening questions</h3>
    <p>Wrong answers to questions like notice period or expected CTC get an application rejected even when the resume fits. Check where the answers come from and whether you can review them.</p>
    <p><strong>AutoApply CV:</strong> answers from the answer bank you save once. One saved value is used for current and expected CTC. It uses AI only when nothing is saved, and asks you in the sidebar when it is unsure.</p>

    <h3>4. Where it runs, and your account's safety</h3>
    <p>A tool that asks for your LinkedIn or Naukri password, or runs on someone else's server, puts your account at more risk. No tool can promise an account will never be restricted.</p>
    <p><strong>AutoApply CV:</strong> runs in your own logged-in Chrome tab, never asks for your job-site password, moves at a human pace and stays within daily limits.</p>

    <h3>5. Tracking and follow-up</h3>
    <p>You should be able to see every application it sent, and do something useful after applying.</p>
    <p><strong>AutoApply CV:</strong> an Applications tracker for all three sites. Pro adds <a href="/hr-whatsapp-contacts">HR WhatsApp and email contacts</a> and <a href="/interview-call-ai">Interview Call AI</a>.</p>

    <h3>6. Price in rupees, and what is free</h3>
    <p>Check whether there is a real free plan and whether the paid price is in INR or converted from dollars.</p>
    <p><strong>AutoApply CV:</strong> Free gives 3 auto-applies a day. Starter is ₹99 for 7 days with unlimited auto apply. See <a href="/pricing">all plans</a>.</p>

    <h2>How to test any apply bot in one day</h2>
    <ol>
      <li>Set strict filters: 2 to 3 job titles, your city or remote, your real experience.</li>
      <li>Fill your answer bank honestly.</li>
      <li>Run 3 to 5 applications and open each one on the job site to check what was sent.</li>
      <li>Keep the tool only if every answer was right and every job fit.</li>
    </ol>

    <h2>Questions</h2>
    <h3>Is AutoApply CV the same as LetMeApply, ApplyVia or Robot Apply?</h3>
    <p>No. AutoApply CV is a separate product, not connected to those tools.</p>
    <h3>Is there a free apply bot for Naukri and LinkedIn?</h3>
    <p>Yes. AutoApply CV's free plan works on LinkedIn, Naukri and Indeed with 3 auto-applies a day. <a href="/signup">Start free</a> or see the <a href="/auto-apply-chrome-extension">Chrome extension</a>.</p>
  `,
};
