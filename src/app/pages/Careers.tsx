import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function Careers() {
  return (
    <MarketingInfoPage
      eyebrow="Careers"
      title="Help build the job search platform people trust"
      description="We are building practical automation tools for modern job seekers. If you like shipping product with real user feedback, we should talk."
      metrics={[
        { label: "Work style", value: "Remote-first" },
        { label: "Team model", value: "Small, senior, shipping-focused" },
        { label: "Hiring focus", value: "Product + engineering + growth" },
      ]}
      sections={[
        {
          title: "Why join",
          bullets: [
            "Direct customer impact with short feedback loops.",
            "Ownership over end-to-end product areas, not isolated tickets.",
            "Pragmatic engineering culture focused on reliability and outcomes.",
            "Transparent roadmap prioritization tied to user pain points.",
          ],
        },
        {
          title: "Open roles",
          cards: [
            {
              kicker: "Engineering",
              title: "Frontend Engineer (React + TypeScript)",
              description: "Own UX reliability for public pages and dashboard workflows with production-grade polish.",
            },
            {
              kicker: "Engineering",
              title: "Automation Engineer",
              description: "Improve browser workflow robustness, validation handling, and run-state recovery behavior.",
            },
            {
              kicker: "Product/Growth",
              title: "Product Growth Analyst",
              description: "Drive activation, retention, and conversion improvements using event data and experiment design.",
            },
          ],
        },
        {
          title: "What we look for",
          bullets: [
            "You have shipped real products and can show the work: links, repositories, or write-ups.",
            "You care about the people using the product, not just the code or the metric.",
            "You write clearly. Most decisions are made in writing in a remote-first team.",
            "You are comfortable owning a problem end to end, from investigation to release.",
          ],
        },
        {
          title: "How to apply",
          bullets: [
            "Email the team through the contact page with the role name in the subject line.",
            "Include your resume or LinkedIn profile and two or three links to work you are proud of.",
            "Add a few sentences on the problem area you would want to own at AutoApply CV.",
            "If there is no open role that fits, tell us anyway. We keep strong profiles on file.",
          ],
        },
        {
          title: "What we work on",
          description: "AutoApply CV helps job seekers in India apply faster on LinkedIn, Naukri and Indeed without giving up control. The work spans a few areas.",
          cards: [
            {
              kicker: "Browser extension",
              title: "Applying on real job sites",
              description: "A Chrome extension that runs in the user's own browser, fills application forms, answers screening questions from saved answers, and pauses when a person needs to step in.",
            },
            {
              kicker: "Web dashboard",
              title: "Filters, answers and tracking",
              description: "Where users set job filters, keep their screening answer bank, build and optimise resumes, and see every application as applied, skipped or failed.",
            },
            {
              kicker: "AI features",
              title: "Helpful, honest assistance",
              description: "AI that answers new screening questions from the user's resume, tailors resumes to job descriptions, writes Upwork proposal drafts for review, and shows short answers during interview calls.",
            },
            {
              kicker: "Outreach",
              title: "Connecting with recruiters",
              description: "Tools that help users message recruiters from public LinkedIn hiring posts, sent from the user's own WhatsApp Web or Gmail.",
            },
            {
              kicker: "Teams",
              title: "Agency workflows",
              description: "A team dashboard for placement agencies that manage many candidates, with bulk import, a daily planner and white label branding.",
            },
            {
              kicker: "Trust",
              title: "Billing and privacy",
              description: "Clear plans in rupees, charging only for successful submissions, and never asking individual users for their job-site passwords.",
            },
          ],
        },
        {
          title: "How to express interest",
          description: "You do not need to wait for a listed role. If you want to help build this, send a short note.",
          bullets: [
            "Write to help@autoapplycv.in with \"Careers\" and the area you are interested in in the subject line.",
            "Say in two or three sentences what you would like to work on and why.",
            "Share links to things you have built or written. A small, finished project says more than a long resume.",
            "Tell us where you are based and when you could start.",
            "If you use AutoApply CV yourself, tell us one thing you would change. Real user insight is valuable to us.",
          ],
        },
        {
          title: "What happens next",
          bullets: [
            "We read notes as they come in.",
            "If there is a fit, we will reply by email to set up a conversation.",
            "We may ask you to talk through past work or a small, relevant problem.",
            "If there is no fit right now, we may keep your note and get in touch when something opens up.",
          ],
        },
      ]}
      ctaTitle="No matching role right now?"
      ctaDescription="Send a short note with your profile and the problem area you want to own."
      primaryAction={{ label: "Contact Hiring Team", to: "/contact" }}
      secondaryAction={{ label: "Read About Us", to: "/about" }}
    />
  );
}
