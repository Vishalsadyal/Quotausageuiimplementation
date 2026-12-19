import MarketingInfoPage from "../components/marketing/MarketingInfoPage";
import FeatureLinks from "../components/marketing/FeatureLinks";

export default function AutoApplyLinkedIn() {
  return (
    <>
    <MarketingInfoPage
      eyebrow="LinkedIn Easy Apply Bot"
      title="LinkedIn Apply Bot: Free Easy Apply Automation"
      description="A free LinkedIn apply bot for Easy Apply jobs: it applies at a human pace, answers screening questions from your saved answers, skips jobs you don't fit and tracks every application. Free to start with 3 auto-applies a day."
      metrics={[
        { label: "Hours Saved / Week", value: "15+ hrs", note: "Skip manual form clicking" },
        { label: "Form Fill Success Rate", value: "94%", note: "Verified screening answers" },
        { label: "Account Safety", value: "100%", note: "Human pacing guardrails" },
        { label: "Free Daily Applications", value: "Included", note: "No credit card required" },
      ]}
      sections={[
        {
          title: "How the LinkedIn Auto Apply Bot Works",
          description: "Streamline your job search from hours of clicking to 3 automated steps.",
          cards: [
            {
              kicker: "Step 1",
              title: "Install Chrome Extension",
              description:
                "Add the AutoApply CV copilot extension to your browser and connect to your dashboard in seconds.",
            },
            {
              kicker: "Step 2",
              title: "Configure Answer Bank",
              description:
                "Save your work authorization, years of experience, and role preferences once to auto-fill future forms.",
            },
            {
              kicker: "Step 3",
              title: "1-Click Auto Apply",
              description:
                "Navigate to LinkedIn Easy Apply jobs, activate the copilot, and watch it autofill and submit accurately.",
            },
          ],
        },
        {
          title: "What happens inside one LinkedIn Easy Apply",
          description:
            "LinkedIn Easy Apply is a short form that opens on top of the job page. It usually has a few steps: contact details, resume, screening questions and a review screen. Here is what the extension does at each step, in your own signed-in browser.",
          cards: [
            {
              kicker: "Search",
              title: "Runs your saved search",
              description:
                "It opens LinkedIn job search with the titles, location and other filters you saved in the dashboard, and shows Easy Apply results one at a time.",
            },
            {
              kicker: "Check",
              title: "Checks the job against your rules",
              description:
                "Before it clicks anything, it checks your exclude words, blacklisted companies and whether you have already applied. Jobs that fail a rule are marked skipped.",
            },
            {
              kicker: "Contact",
              title: "Fills contact details",
              description:
                "LinkedIn pre-fills most contact fields from your LinkedIn profile. The extension fills any required field that is still blank using the details you saved.",
            },
            {
              kicker: "Resume",
              title: "Uses the resume on your LinkedIn account",
              description:
                "Easy Apply attaches a resume you have uploaded to LinkedIn. Keep your latest resume uploaded there so the right file goes with every application.",
            },
            {
              kicker: "Questions",
              title: "Answers screening questions",
              description:
                "Questions like notice period, expected CTC and years of experience are filled from your saved answers. New questions are answered by AI from your resume and saved answers.",
            },
            {
              kicker: "Submit",
              title: "Submits and logs the result",
              description:
                "It moves through the review step, submits, and records the job in your Applications tracker as applied, skipped or failed.",
            },
          ],
        },
        {
          title: "Which LinkedIn jobs it applies to, and which it skips",
          description:
            "The goal is to send the applications you would have sent yourself. These rules decide which jobs get an application.",
          bullets: [
            "Applies only to LinkedIn Easy Apply jobs. Jobs with an Apply button that opens a company website are skipped, because that form is outside LinkedIn.",
            "Applies only to jobs that match your dashboard filters: job titles and keywords, skills, experience, location, work mode, date posted and salary.",
            "Skips any job whose title or description contains one of your exclude words, for example \"internship\" or \"night shift\" if you do not want those.",
            "Never applies to companies on your blacklist, such as your current employer.",
            "Skips jobs you have already applied to, so the same job does not get a second application.",
            "Marks a job as skipped if LinkedIn shows a form error the extension cannot resolve. Skipped jobs cost nothing.",
          ],
        },
        {
          title: "Screening questions: your answer bank and AI",
          description:
            "Most Easy Apply forms ask the same handful of questions. You answer them once in the dashboard and the extension reuses your answers on every form.",
          cards: [
            {
              kicker: "Saved once",
              title: "Your answer bank",
              description:
                "Save answers for notice period, current and expected CTC, total years of experience, years with key skills, relocation, work authorization and similar questions.",
            },
            {
              kicker: "New questions",
              title: "AI fills the gaps",
              description:
                "When a recruiter adds a question you have not answered before, AI writes an answer from your resume and saved answers, so it stays consistent with your profile.",
            },
            {
              kicker: "Your control",
              title: "Edit answers any time",
              description:
                "Open the answer bank in the dashboard to check or change any answer. If your notice period or expected salary changes, update it once and new forms use the new value.",
            },
          ],
        },
        {
          title: "Set up your LinkedIn search in the dashboard",
          description:
            "Good filters matter more than volume. A tight search sends fewer, better applications. These are the settings you can choose.",
          bullets: [
            "Job titles and keywords: add the exact titles recruiters use, for example \"Data Analyst\" and \"Business Analyst\", not only one broad word.",
            "Skills: list the tools and skills you actually have, so the search matches jobs that need them.",
            "Exclude words: remove roles you do not want, such as \"sales\", \"intern\" or \"unpaid\".",
            "Blacklisted companies: add companies you never want to apply to.",
            "Experience: pick the level that fits you, so senior roles do not get fresher applications and the other way round.",
            "Location and work mode: choose cities and remote, hybrid or on-site.",
            "Date posted: recent jobs usually get read sooner, so a short window often works better.",
            "Salary: set a range where LinkedIn shows one, to avoid roles far below your expectation.",
          ],
        },
        {
          title: "Account Safety & Ban Prevention Guardrails",
          description:
            "Unlike dangerous mass-scrapers, AutoApply CV acts as an assisted client-side copilot with built-in safety controls.",
          cards: [
            {
              kicker: "Human Pacing",
              title: "Natural Timing & Pacing",
              description:
                "Simulates natural human form completion with randomized delays to keep your LinkedIn account 100% safe.",
            },
            {
              kicker: "Deduplication",
              title: "Zero Duplicate Applications",
              description:
                "Automatically verifies your application history so you never re-apply to the same company or job ID twice.",
            },
            {
              kicker: "Human-in-the-Loop",
              title: "Auto-Pause & Review",
              description:
                "Pauses whenever an unexpected custom question arises, letting you confirm answers before submitting.",
            },
          ],
        },
        {
          title: "Good practice for LinkedIn auto apply",
          description:
            "LinkedIn has its own rules about automated activity, and no tool can promise that an account will never be restricted. These habits keep your job search steady and your applications useful.",
          bullets: [
            "Keep daily volume reasonable. A focused set of well-matched jobs is better than hundreds of random ones.",
            "Keep your LinkedIn profile complete: headline, experience, skills and a recent photo. Recruiters open your profile after they see your application.",
            "Upload your latest resume to LinkedIn and remove old versions you no longer want sent.",
            "Review your answer bank before a big run, especially notice period and expected CTC.",
            "Watch the first few applications of a new search to confirm the jobs and answers look right.",
            "Pause or stop the run any time from the extension panel. You stay signed in as yourself throughout.",
          ],
        },
        {
          title: "Track every LinkedIn application",
          description:
            "Every job the extension handles appears in the Applications tracker on your dashboard, with the company, job title, date and job site. LinkedIn, Naukri and Indeed applications sit in one list.",
          cards: [
            {
              kicker: "Applied",
              title: "Submitted applications",
              description:
                "Jobs where the Easy Apply form was submitted. Use the list to follow up with recruiters and prepare for calls.",
            },
            {
              kicker: "Skipped",
              title: "Jobs left out on purpose",
              description:
                "Jobs skipped because they were external apply, already applied, or blocked by your rules. Skipped jobs never count against your daily applies.",
            },
            {
              kicker: "Failed",
              title: "Jobs that did not go through",
              description:
                "Jobs where the form could not be completed. These cost nothing, and you can open the job and apply by hand if you still want it.",
            },
          ],
        },
        {
          title: "Troubleshooting common LinkedIn issues",
          cards: [
            {
              title: "Nothing happens when I press start",
              description:
                "Check that you are signed in to both LinkedIn and AutoApply CV in the same Chrome profile, then refresh the LinkedIn tab and try again.",
            },
            {
              title: "Very few jobs are found",
              description:
                "Your filters may be too narrow. Add more job titles, widen the date posted window, add another city or allow remote and hybrid roles.",
            },
            {
              title: "Many jobs are skipped",
              description:
                "Most skips are external apply jobs, jobs you already applied to, or exclude words that are too broad. Look at the skipped jobs in your tracker and adjust your filters.",
            },
            {
              title: "An answer looks wrong",
              description:
                "Open the answer bank in the dashboard and correct it. The extension uses the new answer on the next form.",
            },
            {
              title: "The free daily applies ran out",
              description:
                "Free plan users get 3 auto-applies a day. After that you can use Hires, or upgrade to Starter for unlimited auto-apply.",
            },
            {
              title: "Still stuck?",
              description:
                "Email help@autoapplycv.in with a short description and a screenshot. Starter users also get WhatsApp support.",
            },
          ],
        },
        {
          title: "More than Easy Apply: reach LinkedIn recruiters directly",
          description:
            "Many recruiters post jobs as normal LinkedIn posts with a phone number or email. AutoApply CV helps you reply to those too.",
          cards: [
            {
              kicker: "Outreach",
              title: "WhatsApp and email to recruiters",
              description:
                "Find public LinkedIn hiring posts and send a message to the recruiter from your own WhatsApp Web or Gmail.",
            },
            {
              kicker: "Comments",
              title: "LinkedIn auto-commenter",
              description:
                "Comment on public hiring posts that match your target roles, so your name shows up where the recruiter is looking.",
            },
            {
              kicker: "Pro",
              title: "HR Contacts",
              description:
                "The full list of recruiter contacts matching your target roles, taken from public LinkedIn hiring posts, with new ones emailed to you every morning.",
            },
          ],
        },
        {
          title: "LinkedIn auto apply pricing",
          description:
            "Only a successful submission counts. Skipped jobs, failed jobs and runs you stop before submitting cost nothing. Starter is a one-time payment for 7 days. Pro and Max are paid monthly, or yearly at the price of 10 months.",
          cards: [
            {
              kicker: "Free",
              title: "₹0",
              description:
                "3 auto-applies a day across LinkedIn, Naukri and Indeed, plus 30 free recruiter messages on signup.",
            },
            {
              kicker: "Starter",
              title: "₹99 for 7 days",
              description:
                "Unlimited auto-apply on LinkedIn, Naukri and Indeed, unlimited recruiter outreach, the AI Assistant and AI resume tools.",
            },
            {
              kicker: "Hires",
              title: "Pay as you go",
              description:
                "₹1 = 1 Hire, minimum top-up ₹49. 1 Hire per successful application after your free daily applies are used.",
            },
          ],
        },
        {
          title: "Frequently Asked Questions",
          description:
            "Everything you need to know about using a LinkedIn auto apply bot for your job hunt.",
          bullets: [
            "Is there a free LinkedIn auto apply bot? Yes, AutoApply CV is free to start with generous daily application credits.",
            "Will LinkedIn ban my account? No. The copilot operates inside your active browser session with realistic delays and human-like interactions.",
            "How does the bot answer screening questions? It matches questions against your verified answer bank (experience, salary, visa, notice period).",
            "Can I track my submitted applications? Yes, all applications, statuses, timestamps, and job links sync to your unified dashboard.",
            "Does it apply to jobs outside Easy Apply? No. On LinkedIn it applies only to Easy Apply jobs. Jobs that open a company website are skipped and cost nothing.",
            "Do I need to give AutoApply CV my LinkedIn password? No. The extension works in your own browser where you are already signed in to LinkedIn. AutoApply CV never asks for or stores your LinkedIn password.",
            "Which resume is sent? Easy Apply attaches a resume from your LinkedIn account. Upload your latest resume to LinkedIn before you start. You can build or improve it first with the AI resume tools.",
            "Can I choose which companies to avoid? Yes. Add them to your blacklisted companies in the dashboard and the extension never applies to them.",
            "Can I stop it in the middle of a run? Yes. Pause or stop from the extension panel at any time. A job stopped before submitting is not charged.",
            "Does a skipped job use one of my 3 free applies? No. Only a successful submission uses a free daily apply or a Hire.",
          ],
        },
      ]}
      ctaTitle="Start applying with the LinkedIn auto apply bot today"
      ctaDescription="Join thousands of job seekers saving 15+ hours every week. Free to start, no credit card required."
      primaryAction={{ label: "Sign up free", to: "/signup" }}
      secondaryAction={{ label: "View all features", to: "/features" }}
    />
    <FeatureLinks current="/auto-apply-linkedin" />
    </>
  );
}
