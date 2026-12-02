import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function Roadmap() {
  return (
    <MarketingInfoPage
      eyebrow="Roadmap"
      title="What we are shipping next"
      description="The roadmap focuses on reliability, smarter fit scoring, and better workflow speed for serious job seekers."
      metrics={[
        { label: "Cadence", value: "Weekly updates" },
        { label: "Focus", value: "Reliability + quality" },
        { label: "Now", value: "v3.1.x hardening" },
      ]}
      sections={[
        {
          title: "Now in progress",
          cards: [
            {
              kicker: "Reliability",
              title: "Smarter LinkedIn page-state handling",
              description: "Reduce refresh loops and sticky job state issues on long runs across paginated search results.",
            },
            {
              kicker: "Validation",
              title: "Field-level error feedback",
              description: "Push exact validation messages from Easy Apply into dashboard answer flows for faster correction.",
            },
            {
              kicker: "Sync",
              title: "Cross-surface preference consistency",
              description: "Keep dashboard, extension, and active run settings aligned for search term + location behavior.",
            },
          ],
        },
        {
          title: "Next up",
          cards: [
            {
              kicker: "Targeting",
              title: "Better role-fit ranking",
              description: "Improve ranking of jobs by skill/experience overlap to prioritize stronger applications first.",
            },
            {
              kicker: "Workflow",
              title: "Saved strategy presets",
              description: "Store reusable search + filter strategies for different role tracks and geographies.",
            },
            {
              kicker: "Reporting",
              title: "Weekly performance digest",
              description: "Get summary insights for submitted, skipped reasons, and interview conversion trend.",
            },
          ],
        },
        {
          title: "Planned",
          bullets: [
            "Team workspace improvements for coach-led workflows.",
            "Extended interview preparation module with targeted question packs.",
            "Public API endpoints for external reporting and automation hooks.",
          ],
        },
        {
          title: "Recently shipped",
          cards: [
            {
              kicker: "October 2026",
              title: "Naukri auto-apply",
              description: "The extension sidebar on naukri.com applies to jobs with Naukri's own Apply, answers the recruiter chatbot from your answer bank or AI, and stays within Naukri's daily apply limit.",
            },
            {
              kicker: "October 2026",
              title: "Indeed auto-apply",
              description: "Applies to Indeed \"Easily apply\" jobs in the same tab, fills screening questions, and skips jobs already applied or where a required qualification isn't met.",
            },
            {
              kicker: "October 2026",
              title: "Pro Connect with HR Contacts",
              description: "A ₹499 per month plan: everything in Pro plus the full list of recruiter contacts from public LinkedIn hiring posts that match your roles, with new ones emailed every morning.",
            },
            {
              kicker: "October 2026",
              title: "Interview Call AI",
              description: "Formerly Call Copilot. Listens during an interview or client call and shows short answers from your own notes. Included in Pro Connect.",
            },
            {
              kicker: "September 2026",
              title: "Chrome Web Store release (v3.1.x)",
              description: "The LinkedIn Copilot installs directly from the Chrome Web Store, with tighter permissions and no manual package loading.",
            },
            {
              kicker: "September 2026",
              title: "Extension status in the jobs dashboard",
              description: "The dashboard now shows whether the extension is installed and links straight to the install page when it is not.",
            },
            {
              kicker: "September 2026",
              title: "Pro plan and billing updates",
              description: "A ₹99 per month Pro plan with unlimited auto-apply, plus clearer plan and billing screens.",
            },
            {
              kicker: "August 2026",
              title: "Rebuilt dashboard",
              description: "A modular dashboard for profile, analytics, settings, and job management.",
            },
          ],
        },
        {
          title: "Also available today",
          description: "These features are part of AutoApply CV now, alongside the releases listed above.",
          cards: [
            {
              kicker: "Pro Connect",
              title: "Upwork Proposal Copilot",
              description: "Finds the newest matching Upwork jobs, writes AI cover letters and answers client questions. It never submits on its own. You review and submit every proposal.",
            },
            {
              kicker: "Extension",
              title: "Chrome side panel",
              description: "The extension can show its panel in Chrome's side panel, so it stays out of the way of the job page.",
            },
            {
              kicker: "Agencies",
              title: "Team plans",
              description: "A team dashboard for agencies with bulk CV and spreadsheet import, encrypted saved logins with consent, one-click candidate login, a daily planner and white label branding.",
            },
            {
              kicker: "Dashboard",
              title: "AI Assistant",
              description: "An assistant inside the dashboard that knows your account, so you can ask it questions about your own setup.",
            },
            {
              kicker: "Resume",
              title: "AI resume builder and ATS optimisation",
              description: "Build a resume and add keywords from job descriptions so applicant tracking systems can read it well.",
            },
            {
              kicker: "Outreach",
              title: "WhatsApp, email and LinkedIn comments",
              description: "Message recruiters from public LinkedIn hiring posts through your own WhatsApp Web or Gmail, and use the LinkedIn auto-commenter.",
            },
          ],
        },
        {
          title: "Exploring",
          description: "Ideas we are looking into. Nothing here is promised or scheduled, and some ideas may change or be dropped.",
          bullets: [
            "A Microsoft Edge listing for the extension. It has been submitted and is waiting for review.",
            "Longer plan options. Today, plans are bought for 30 days at a time and there is no yearly plan.",
            "Clearer reasons in the Applications tracker when a job is skipped or fails.",
            "Ways to make screening answers easier to review and correct in bulk.",
          ],
        },
        {
          title: "How we decide what to build",
          bullets: [
            "We start from problems users report to support, not from feature lists.",
            "Reliability on the real job sites comes before new features.",
            "Anything that sends something on your behalf must stay under your control, with a clear way to pause or stop.",
            "Changes to billing must keep the rule that only successful submissions are charged.",
            "We would rather ship one feature that works well than several that half work.",
          ],
        },
        {
          title: "Send us your ideas",
          description: "The most useful feedback describes a real moment in your job search where the product got in the way.",
          bullets: [
            "Write to help@autoapplycv.in with \"Roadmap idea\" in the subject line.",
            "Describe the problem first: what you were trying to do and what made it hard.",
            "Say which job site it was on and how often it happens.",
            "Agencies and coaches can share team workflow needs at partners@autoapplycv.in.",
          ],
        },
      ]}
      ctaTitle="Want to influence the roadmap?"
      ctaDescription="Share the most painful workflow blockers and we will prioritize based on user impact."
      primaryAction={{ label: "Contact Product Team", to: "/contact" }}
      secondaryAction={{ label: "Join Community", to: "/community" }}
    />
  );
}
