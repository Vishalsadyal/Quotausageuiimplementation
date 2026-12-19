import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function AutoApply() {
  return (
    <MarketingInfoPage
      showScreens
      eyebrow="Free Auto Apply CV Platform"
      title="Auto Apply Jobs Free: Automatically Apply to Jobs on LinkedIn, Naukri & Indeed"
      description="Automate your job search on LinkedIn, Naukri and Indeed from one Chrome extension. AutoApply CV is a free auto apply tool combining AI resume tailoring, automated screening question answers, recruiter outreach, and real-time job application tracking."
      metrics={[
        { label: "Cost", value: "100% Free", note: "Daily auto apply credits included" },
        { label: "Supported Platforms", value: "LinkedIn, Naukri, Indeed", note: "One Chrome extension" },
        { label: "Form Accuracy", value: "98%", note: "Verified screening answer bank" },
        { label: "Time Saved", value: "15+ hrs/wk", note: "Focus on interviews, not forms" },
      ]}
      sections={[
        {
          title: "What is Auto Apply CV and How Does It Work?",
          description:
            "AutoApply CV is an AI-powered career automation platform designed to submit high-quality job applications faster while keeping you in complete control.",
          bullets: [
            "Smart Job Search Automation: Target jobs by seniority, industry keywords, and compensation ranges.",
            "Automated Submissions on LinkedIn Easy Apply: Let the copilot fill application forms in seconds.",
            "Naukri and Indeed Auto Apply: The same extension applies to Naukri jobs with Naukri's own Apply (answering the recruiter chatbot) and to Indeed \"Easily apply\" jobs, using your dashboard filters.",
            "Reusable Screening Answer Bank: Store answers for notice periods, legal eligibility, and experience once.",
            "ATS Resume Tailoring: Automatically adjusts resume keywords to match what recruiters search for.",
            "Complete Pipeline Tracking: View all applied, skipped, and interviewed roles in one central hub.",
          ],
          // Descriptive anchor: "naukri auto apply" should rank /naukri-auto-apply, not this page or the homepage.
          link: { label: "Naukri auto apply: how the extension applies on Naukri", to: "/naukri-auto-apply" },
        },
        {
          title: "Auto Apply with Quality-First Guardrails",
          description:
            "Unlike generic bot scripts that spam irrelevant companies, AutoApply CV puts your career reputation first.",
          cards: [
            {
              kicker: "Targeting",
              title: "Relevance Filters",
              description:
                "Filter out unwanted roles, agencies, or low-match positions with customizable keyword blacklists.",
            },
            {
              kicker: "Safety",
              title: "Human-Paced Simulation",
              description:
                "Realistic delays and pauses mirror human browsing behavior, preventing automated account flagging.",
            },
            {
              kicker: "Intelligence",
              title: "AI Resume Optimization",
              description:
                "Highlights required skills and certifications to maximize your score in applicant tracking systems.",
            },
          ],
        },
        {
          title: "What You Get on the Free Plan",
          description:
            "You can start auto applying free, with no card and no trial clock. The free plan is a real plan, not a demo. Here is exactly what it includes and what the paid options add if you need more.",
          cards: [
            {
              kicker: "Free · ₹0",
              title: "Free Auto Apply, Every Day",
              description:
                "3 auto-applies every day on LinkedIn, Naukri or Indeed, plus 30 free recruiter messages on WhatsApp or email when you sign up. You also get the screening answer bank, your filters and the applications tracker.",
            },
            {
              kicker: "Hires · Pay as you go",
              title: "Top Up Only When You Need It",
              description:
                "Need a few more applications this week but not a monthly plan? Buy Hires. ₹1 is 1 Hire and the minimum top-up is ₹49. One Hire is used per successful application or per recruiter message.",
            },
            {
              kicker: "Starter · ₹99 for 7 days",
              title: "Unlimited Auto Apply",
              description:
                "Unlimited auto-apply on LinkedIn, Naukri and Indeed, unlimited recruiter outreach, the AI Assistant, AI resume tools and priority WhatsApp support. Paid monthly, or yearly at the price of 10 months.",
            },
            {
              kicker: "Pro · ₹499/month",
              title: "Unlimited Applies Plus Recruiter Contacts",
              description:
                "Everything in Starter, plus HR Contacts (the full list of recruiter contacts matching your roles), Interview Call AI for live interview calls, and the Upwork Proposal Copilot for freelancers.",
            },
          ],
        },
        {
          title: "How Your Free Daily Applies Are Counted",
          description:
            "A free auto apply tool is only useful if the limits are clear. AutoApply CV counts only what actually reaches the employer.",
          bullets: [
            "Only a successful submission uses 1 free daily apply (or 1 Hire if you are on pay as you go).",
            "Jobs skipped because they only have an external \"apply on company site\" option cost nothing.",
            "Jobs you have already applied to are skipped and cost nothing.",
            "If a form hits a validation error and is not submitted, it costs nothing.",
            "If you stop the run before a form is submitted, that job costs nothing.",
            "Your 3 free applies refresh every day, so a steady daily routine works well on the free plan.",
          ],
        },
        {
          title: "Set Up Free Auto Apply in Four Steps",
          description:
            "Most of the work is done once. After setup, a run is mostly you watching the sidebar and checking the tracker.",
          cards: [
            {
              kicker: "Step 1",
              title: "Install the Chrome Extension",
              description:
                "Add the AutoApply CV extension to Chrome and sign in at autoapplycv.in. The extension picks up your profile and answers from the dashboard. A Microsoft Edge listing is on the way.",
            },
            {
              kicker: "Step 2",
              title: "Set Your Job Filters",
              description:
                "Add the job titles and keywords you want, your skills, location, experience, work mode (remote, hybrid or on-site), date posted and salary. Add exclude words and companies you never want to apply to.",
            },
            {
              kicker: "Step 3",
              title: "Save Your Screening Answers",
              description:
                "Fill in the questions recruiters always ask: notice period, current and expected CTC, total years of experience, willingness to relocate. You save them once and edit them any time.",
            },
            {
              kicker: "Step 4",
              title: "Open a Job Site and Start",
              description:
                "Sign in to LinkedIn, Naukri or Indeed as you normally do, open the extension and press start. You can pause or stop at any moment, and every result lands in your tracker.",
            },
          ],
        },
        {
          title: "Three Ways to Apply for Jobs, Compared",
          description:
            "There are broadly three ways to send a lot of applications. Each has trade-offs. This is a neutral look at the approach, not at any particular product.",
          cards: [
            {
              kicker: "Manual",
              title: "Applying by Hand",
              description:
                "You control every word, which is great for a few dream roles. The cost is time: the same notice period, CTC and experience questions, typed again on every form. Most people run out of energy before they run out of good jobs.",
            },
            {
              kicker: "Cloud bots",
              title: "Server-Side Bots",
              description:
                "Some tools ask for your job-site password and apply from their own servers. That is hands-off, but you cannot see what is being sent, and your account is being used from a machine you do not control.",
            },
            {
              kicker: "AutoApply CV",
              title: "In-Browser Copilot",
              description:
                "AutoApply CV runs inside your own Chrome, on the real job site, signed in as you. You see every form being filled, you can pause any time, and it never asks for your job-site password.",
            },
          ],
        },
        {
          title: "Who Free Auto Apply Is For",
          bullets: [
            "Freshers and recent graduates who need to apply widely to get their first callbacks.",
            "Working professionals who want to keep a job search running without spending every evening on forms.",
            "People serving a notice period who want applications going out while they wrap up their current role.",
            "Job seekers switching cities, or looking for remote or hybrid work across India.",
            "Anyone who keeps answering the same Naukri chatbot and LinkedIn screening questions again and again.",
            "Candidates who want to try automation first on a free plan before paying for anything.",
          ],
        },
        {
          title: "Good Habits for Safe Auto Applying",
          description:
            "Every job site has its own rules. AutoApply CV works at a human pace with pauses, but how you use it matters too. No tool can promise that a job-site account will never be restricted, so we recommend these habits.",
          bullets: [
            "Keep daily volumes reasonable. Fewer, well-matched applications beat a flood of random ones.",
            "Use tight filters and exclude words so you only apply to jobs you would actually accept.",
            "Review your saved answers before a run, especially expected CTC and notice period.",
            "Watch the first few applications of a new run to check the answers look right.",
            "On Naukri, the extension stays within Naukri's own daily apply limit. Do not try to work around it.",
            "On Indeed, complete any \"verify you're human\" check yourself. The extension pauses and waits for you.",
            "Pause the run whenever you want to step in, edit an answer or apply to a job by hand.",
            "Keep your resume current so AI answers to new questions are based on accurate details.",
          ],
        },
        {
          title: "Frequently Asked Questions About AutoApply CV",
          bullets: [
            "Is AutoApply CV really free? Yes. We offer a 100% free plan with daily application credits, making advanced job search automation accessible to every professional.",
            "Is auto applying safe for my account? AutoApply CV is an assisted browser copilot with human-pacing guardrails, not a headless scraper. It keeps a human-like pace on LinkedIn, Naukri and Indeed, stays within Naukri's daily apply limit, and pauses for Indeed's \"verify you're human\" checks.",
            "How many jobs can I auto apply to each day? The Free plan includes 3 auto-applies a day plus 30 free WhatsApp / email recruiter messages on signup. Starter (₹99 for 7 days) is unlimited. On Naukri the extension also stays within Naukri's own daily apply limit.",
            "Which job sites are supported? LinkedIn Easy Apply, Naukri (jobs with Naukri's own Apply button), and Indeed (\"Easily apply\" jobs only).",
            "Can I review applications before they are submitted? Yes. You can run the extension in assisted review mode or fully automated mode.",
            "Do I need a credit card to start? No. You can sign up and use the free plan without paying anything. You only pay if you choose Starter, Pro or a Hires top-up.",
            "What happens when my 3 free applies for the day are used? You can wait for the next day, top up Hires (₹1 = 1 Hire, minimum ₹49), or move to Starter (₹99 for 7 days) for unlimited applies.",
            "Does a skipped or failed application use my free credits? No. Only a successful submission counts. Skipped jobs (external apply only, already applied, validation errors) and runs stopped before submit cost nothing.",
            "Do you need my LinkedIn, Naukri or Indeed password? No. The extension works in your own browser where you are already signed in. Individual users are never asked for job-site passwords.",
            "How are screening questions answered? From the answer bank you save once in the dashboard. If a question is new, AI answers it using your resume and saved answers, and you can edit those answers whenever you like.",
            "Is there a yearly plan? Yes. Pro and Max can be paid monthly, or yearly at the price of 10 months: Pro ₹4,990/year and Max ₹9,990/year.",
            "Can auto apply guarantee me a job or interview? No tool can. AutoApply CV saves you the repetitive form work and keeps your applications organised. Callbacks still depend on your profile, the roles you target and the employers.",
          ],
        },
      ]}
      ctaTitle="Start applying automatically for free"
      ctaDescription="Join over 50,000 job seekers landing better jobs faster with AutoApply CV."
      primaryAction={{ label: "Sign Up Free", to: "/signup" }}
      secondaryAction={{ label: "Explore Features", to: "/features" }}
    />
  );
}

