import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function PressKit() {
  return (
    <MarketingInfoPage
      eyebrow="Press Kit"
      title="Brand and product facts for media use"
      description="Everything needed for coverage, product listings, and reference links in one place."
      sections={[
        {
          title: "Company summary",
          cards: [
            {
              kicker: "What we do",
              title: "AI-assisted job search execution",
              description: "AutoApply CV helps users run high-quality applications with automation controls, resume optimization, and tracking.",
            },
            {
              kicker: "Primary audience",
              title: "Software engineers and tech professionals",
              description: "Designed for users who need speed without sacrificing quality or review control.",
            },
            {
              kicker: "Website",
              title: "https://www.autoapplycv.in",
              description: "Canonical public site and product onboarding entry point.",
            },
          ],
        },
        {
          title: "Brand assets",
          bullets: [
            "Wordmark: AutoApply CV",
            "Primary logo files: PNG app icons in /public/logos",
            "Recommended primary color: #6047f5",
            "Tagline: Apply smarter, not blindly.",
          ],
        },
        {
          title: "Press inquiries",
          cards: [
            {
              kicker: "Media",
              title: "press@autoapplycv.in",
              description: "Interview requests, product announcements, and launch coverage requests.",
            },
          ],
        },
        {
          title: "Boilerplate",
          description: "AutoApply CV is an AI job search platform that helps software engineers and tech professionals apply to LinkedIn Easy Apply, Naukri, and Indeed jobs faster without losing control. Its Chrome extension fills repetitive application forms with saved, truthful answers, skips jobs the user already applied to, and pauses when a question needs human input, while the dashboard tailors resumes for applicant tracking systems and tracks every application from submission to interview. The Pro plan adds daily recruiter contacts from public LinkedIn hiring posts and Interview Call AI, which shows short answers from the user's own notes during live calls.",
        },
        {
          title: "Product facts",
          bullets: [
            "Product: AutoApply CV, a web dashboard plus the AutoApply CV Chrome extension (works on LinkedIn, Naukri, and Indeed).",
            "Distribution: Chrome Web Store.",
            "Platforms: LinkedIn Easy Apply; Naukri (applies with Naukri's own Apply and answers its recruiter chatbot); Indeed (\"Easily apply\" jobs only). All from the same Chrome extension.",
            "Pricing: Free plan with 3 auto-apply actions per day plus 30 free recruiter messages on signup; Starter at ₹99 for 7 days of unlimited auto-apply; Pro at ₹499 per month (Starter plus HR Contacts and Interview Call AI); pay-as-you-go Hires wallet.",
            "Core features: LinkedIn, Naukri, and Indeed auto-apply, answer bank, duplicate prevention, WhatsApp and email recruiter outreach, HR Contacts (the full list of recruiter contacts matching your roles, on Pro), Interview Call AI, LinkedIn auto-commenter, AI resume tailoring, application tracker.",
          ],
        },
        {
          title: "Logo usage",
          bullets: [
            "Use the logo files as provided, without stretching, recoloring, or adding effects.",
            "Leave clear space around the logo equal to at least half its height.",
            "Write the name as AutoApply CV, with a space before CV.",
          ],
        },
        {
          title: "Short description",
          description: "AutoApply CV is a Chrome extension and web dashboard that helps job seekers in India apply to jobs on LinkedIn, Naukri and Indeed. It fills application forms with the user's saved answers, inside the user's own browser, and charges only for applications that are actually submitted.",
        },
        {
          title: "How the product works",
          cards: [
            {
              kicker: "1. Set up",
              title: "Profile, resume and answer bank",
              description: "Users save their resume and common screening answers once, such as notice period, expected CTC, experience and relocation.",
            },
            {
              kicker: "2. Target",
              title: "Dashboard filters",
              description: "Users choose job titles, skills, exclude words, blacklisted companies, experience, location, work mode, date posted and salary.",
            },
            {
              kicker: "3. Apply",
              title: "Extension in the user's browser",
              description: "The extension works on the real job sites, signed in as the user, at a human pace. It is not a headless bot or a server-side scraper. Users can pause or stop at any time.",
            },
            {
              kicker: "4. Track",
              title: "Applications tracker",
              description: "Each job is recorded as applied, skipped or failed, with company, title, date and site.",
            },
          ],
        },
        {
          title: "Feature list",
          bullets: [
            "LinkedIn: applies to Easy Apply jobs, fills forms and answers screening questions.",
            "Naukri: applies with Naukri's own Apply button, answers the recruiter chatbot, and stays within Naukri's daily apply limit.",
            "Indeed: applies to \"Easily apply\" jobs in the same tab and pauses for \"verify you're human\" checks.",
            "Screening answer bank, with AI answers for new questions based on the user's resume and saved answers.",
            "AI resume builder and ATS optimisation using keywords from job descriptions.",
            "AI Assistant in the dashboard that knows the user's account.",
            "Recruiter outreach by WhatsApp and email from the user's own WhatsApp Web and Gmail, plus a LinkedIn auto-commenter.",
            "HR Contacts (Pro): every recruiter contact from public LinkedIn hiring posts that matches the user's target roles, with new ones emailed every morning.",
            "Interview Call AI (Pro): a live-call copilot that understands English, Hindi and Hinglish and shows short answers from the user's own notes and resume.",
            "Upwork Proposal Copilot (Pro): drafts cover letters and answers client questions. The user always reviews and submits.",
            "Chrome side panel support for the extension.",
            "Team plans for agencies, with a team dashboard, bulk import, encrypted saved logins with consent and white label branding.",
          ],
        },
        {
          title: "Plans and prices (INR)",
          bullets: [
            "Free: ₹0, with 3 auto-applies per day and 30 free recruiter messages on signup.",
            "Starter: ₹99 for 7 days, unlimited auto-apply on LinkedIn, Naukri and Indeed, plus unlimited recruiter outreach.",
            "Pro: ₹499 per month, everything in Starter plus HR Contacts, Interview Call AI and Upwork Proposal Copilot.",
            "Hires: pay as you go, ₹1 = 1 Hire, minimum top-up ₹49. 1 Hire per successful application or recruiter message.",
            "Team plans: Team 50 at ₹5,000, Team 150 at ₹13,500 and Team 300 at ₹24,000 per month. 500+ candidates on a custom plan.",
            "Starter is a one-time payment for 7 days. Pro and Max are paid monthly, or yearly at the price of 10 months. Skipped or failed applications are never charged.",
          ],
        },
        {
          title: "Notes for accurate coverage",
          bullets: [
            "AutoApply CV runs in the user's own browser. It does not run applications from a server.",
            "Individual users are never asked for their job-site passwords.",
            "The product helps people apply faster. It does not guarantee interviews or job offers.",
            "Each job site has its own rules, and users are encouraged to keep daily volumes reasonable.",
            "The extension is on the Chrome Web Store. A Microsoft Edge listing is pending review.",
            "The Upwork Proposal Copilot never submits proposals automatically.",
          ],
        },
        {
          title: "Other contacts",
          cards: [
            {
              kicker: "Product support",
              title: "help@autoapplycv.in",
              description: "For questions about how a feature works while you test the product.",
            },
            {
              kicker: "Agencies and partners",
              title: "partners@autoapplycv.in",
              description: "For team plans, agency workflows and partnership questions.",
            },
            {
              kicker: "Billing",
              title: "billing@autoapplycv.in",
              description: "For questions about plans, Hires and payments.",
            },
          ],
        },
      ]}
      ctaTitle="Need custom assets or a statement?"
      ctaDescription="Send publication details and deadlines so we can respond with the right format quickly."
      primaryAction={{ label: "Contact Press Team", to: "/contact" }}
      secondaryAction={{ label: "About Company", to: "/about" }}
    />
  );
}
