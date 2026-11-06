// Hand-written bodies for search-driven guides (Nov 2026), keyed by slug.
// Each one answers a query Search Console showed us ranking for without a matching page.
export const GUIDE_ARTICLES: Record<string, string> = {
  // GSC Oct 2026: "automatically update ats from linkedin", 69 impressions at position 18.5, landing on the home page.
  "automatically-update-ats-from-linkedin": `
    <p>You can automatically update an ATS from LinkedIn in two ways, depending on which side of the hiring table you sit. <strong>Recruiters</strong> connect LinkedIn to their applicant tracking system with an official integration, so candidates, InMails and notes flow into the ATS without copy-paste. <strong>Job seekers</strong> cannot write into an employer's ATS, but every LinkedIn Easy Apply sends your profile and resume straight into it, so the way to "update the ATS" is to update what LinkedIn sends, and then track your own applications automatically on your side. This guide covers both.</p>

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
    <h3>Can LinkedIn update an ATS automatically?</h3>
    <p>Yes, if the ATS supports a LinkedIn integration such as Recruiter System Connect or Apply Connect and an admin has turned it on. Without one, nothing syncs automatically.</p>
    <h3>Does Easy Apply go into the company's ATS?</h3>
    <p>With Apply Connect or a similar integration, yes. Otherwise the application stays in LinkedIn's applicant list, where recruiters review it or move it to their ATS themselves.</p>
    <h3>How do I update my resume after applying on LinkedIn?</h3>
    <p>Upload the new file in your LinkedIn job application settings for future applications. For one you already sent, email or message the recruiter with the updated resume.</p>

    <p><strong>Next step:</strong> fix your resume and screening answers once, then let the <a href="/auto-apply-chrome-extension">AutoApply CV extension</a> reuse them on every application and keep the tracker for you. It is <a href="/signup">free to start</a>.</p>
  `,
};
