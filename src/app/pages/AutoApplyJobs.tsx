import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function AutoApplyJobs() {
  return (
    <MarketingInfoPage
      showScreens
      eyebrow="Auto Apply Jobs & Automation Platform"
      title="Free Auto Apply Jobs Platform | Automate Job Applications in Minutes"
      description="Apply to relevant LinkedIn Easy Apply, Naukri, and Indeed jobs automatically. AutoApply CV combines AI resume keyword tailoring, screening answer automation, and live application tracking so you get more interviews in less time."
      metrics={[
        { label: "Hours Saved / Week", value: "20+ hrs", note: "Zero repetitive form clicking" },
        { label: "Application Velocity", value: "50+ / day", note: "Targeted auto apply jobs" },
        { label: "ATS Keyword Match", value: "95%", note: "Tailored to job descriptions" },
        { label: "Cost", value: "100% Free", note: "Start auto applying today" },
      ]}
      sections={[
        {
          title: "Why Job Seekers Auto Apply with AutoApply CV",
          description:
            "Manual job applications take 15–30 minutes each. AutoApply CV’s intelligent job application automation handles the tedious form filling, document uploads, and screening questions so you can focus on interview prep.",
          cards: [
            {
              kicker: "Smart Targeting",
              title: "Filter by Role, Seniority & Location",
              description:
                "Set strict job search automation criteria to auto apply only to positions that match your exact skillset, salary range, and remote preferences.",
            },
            {
              kicker: "ATS Resume Optimization",
              title: "Keyword-Optimized Resume Matching",
              description:
                "Automatically align your resume with keywords from the job description to pass Applicant Tracking Systems (ATS) and reach hiring managers.",
            },
            {
              kicker: "Unified Pipeline",
              title: "Automated Job Application Tracker",
              description:
                "Monitor all submitted, skipped, and interviewed roles across LinkedIn, Naukri, and Indeed in one organized dashboard.",
            },
          ],
        },
        {
          title: "3-Step Automated Job Application Strategy",
          description:
            "How software engineers and professionals run their job search on LinkedIn, Naukri and Indeed with our auto apply jobs system.",
          cards: [
            {
              kicker: "Step 1: Set Search Criteria",
              title: "Define Target Titles & Filters",
              description:
                "Select primary job titles (e.g., Software Engineer, DevOps, Full Stack), location, experience, and work mode, then filter out non-fitting roles with exclude words and blacklisted companies. The same filters apply on LinkedIn, Naukri and Indeed.",
            },
            {
              kicker: "Step 2: Sync Answer Bank",
              title: "Save Screening Answers Once",
              description:
                "Store your work authorization, years of experience, notice period, and compensation expectations to auto-fill every application correctly.",
            },
            {
              kicker: "Step 3: Launch Auto Apply",
              title: "Apply to 50+ Jobs Daily",
              description:
                "Start the copilot to automatically process and submit applications on LinkedIn Easy Apply, Naukri, and Indeed \"Easily apply\" jobs.",
            },
          ],
        },
        {
          title: "Which Jobs Get Applied To on Each Site",
          description:
            "Auto apply jobs only work where the job site lets you apply on its own page. Here is what AutoApply CV handles on each site, so you know what to expect before you start.",
          cards: [
            {
              kicker: "LinkedIn",
              title: "Easy Apply Jobs",
              description:
                "On LinkedIn, the extension works on Easy Apply jobs. It fills each step of the form, answers screening questions from your saved answers and submits. Jobs that send you to a company website are skipped.",
            },
            {
              kicker: "Naukri",
              title: "Jobs With Naukri's Own Apply",
              description:
                "On Naukri, it applies to jobs that use Naukri's own Apply button and answers the recruiter chatbot questions that pop up. It stays within Naukri's own daily apply limit.",
            },
            {
              kicker: "Indeed",
              title: "\"Easily apply\" Jobs Only",
              description:
                "On Indeed, it applies only to \"Easily apply\" jobs (Indeed Apply), in the same tab. When Indeed asks you to verify you're human, the extension pauses so you can complete the check.",
            },
          ],
        },
        {
          title: "Filters That Decide Your Job List",
          description:
            "Good filters are the difference between useful auto apply jobs and noise. Every filter is set once in the dashboard and used on all three job sites.",
          bullets: [
            "Job titles and keywords: the roles you are actually targeting, such as Data Analyst, Java Developer or Sales Manager.",
            "Skills: the tools and skills you want the job to match, so the run stays close to your profile.",
            "Exclude words: words that should rule a job out, such as \"intern\", \"night shift\" or a technology you do not work with.",
            "Blacklisted companies: employers you never want to apply to, including your current company.",
            "Experience: keep applications to roles that fit your years of experience.",
            "Location: one or more cities you are open to.",
            "Work mode: remote, hybrid or on-site, or any mix of the three.",
            "Date posted: focus on recent listings so your application is not lost under older ones.",
            "Salary: set a range so you skip jobs that are clearly below what you need.",
          ],
        },
        {
          title: "How Screening Questions Get Answered",
          description:
            "Most auto apply jobs come with questions. These are handled in a clear order, and you stay in charge of what is said on your behalf.",
          cards: [
            {
              kicker: "First",
              title: "Your Saved Answers",
              description:
                "Answers you saved in the dashboard come first: notice period, current and expected CTC, total years of experience, relocation and similar questions. The same answer is reused on every site.",
            },
            {
              kicker: "Then",
              title: "AI for New Questions",
              description:
                "When a question is new, AI answers it using your resume and your saved answers. The answer is saved too, so the next time the same question appears it is ready.",
            },
            {
              kicker: "Always",
              title: "You Can Edit Anything",
              description:
                "Open the answer bank any time to correct or improve an answer. If your notice period or expected CTC changes, update it once and every later application uses the new value.",
            },
          ],
        },
        {
          title: "A Simple Daily Routine for Auto Apply Jobs",
          description:
            "You do not need hours a day. A short, steady routine works better than one huge run a week.",
          bullets: [
            "Morning: check your tracker for yesterday's applied, skipped and failed jobs.",
            "Fix any failed answers in the answer bank so the same issue does not repeat.",
            "Review filters if you saw jobs you did not want, and add exclude words or blacklisted companies.",
            "Start a run on one job site and watch the first few applications.",
            "Let it continue at its human pace while you prepare for interviews or tailor your resume.",
            "Apply by hand to any skipped company-site jobs that really interest you.",
            "Keep the daily volume reasonable and spread across LinkedIn, Naukri and Indeed.",
          ],
        },
        {
          title: "Go Beyond Applications: Reach Recruiters Directly",
          description:
            "An application is one way in. Reaching the person who posted the job is another. AutoApply CV helps with both, and every message goes out from your own account.",
          cards: [
            {
              kicker: "Recruiter outreach",
              title: "WhatsApp and Email From Hiring Posts",
              description:
                "Many recruiters share a phone number or email in public LinkedIn hiring posts. You can message them on WhatsApp or email, sent from your own WhatsApp Web or Gmail. Free users get 30 messages on signup; Pro is unlimited.",
            },
            {
              kicker: "Pro Connect",
              title: "HR Contacts Every Morning",
              description:
                "Get every recruiter contact that matches your target roles, with WhatsApp-checked numbers and recruiter emails. New ones are sent to your inbox every morning. Message them in 1 click.",
            },
            {
              kicker: "Resume",
              title: "AI Resume and ATS Tools",
              description:
                "Use the AI resume builder and ATS optimisation to pull keywords from job descriptions into your resume before you start applying.",
            },
          ],
        },
        {
          title: "Reading Your Application Tracker",
          description:
            "Every job the extension touches is logged with the company, job title, date and job site, so you always know what went out.",
          bullets: [
            "Applied: the application was submitted on the job site.",
            "Skipped: the job did not fit, for example it needed an external company-site application or you had already applied.",
            "Failed: something stopped the submission, such as a form validation error. These cost nothing.",
            "Use the site column to see how your search is spread across LinkedIn, Naukri and Indeed.",
            "Use company names to plan follow-ups or recruiter messages for roles you care about most.",
          ],
        },
        {
          title: "Frequently Asked Questions About Auto Apply Jobs",
          description:
            "Everything you need to know about automated job applications and interview success.",
          bullets: [
            "Can I auto apply to jobs for free? Yes. AutoApply CV provides free daily application credits so you can start landing interviews at zero cost.",
            "How does auto apply improve callback rates? By applying early within minutes of a job being posted and matching resume ATS keywords directly.",
            "Which job sites does it support? LinkedIn Easy Apply, Naukri (jobs with Naukri's own Apply), and Indeed (\"Easily apply\" jobs only). Jobs that need a company website application are skipped so you can apply manually.",
            "Will I apply to duplicate jobs? No. AutoApply CV tracks your complete application history and skips any job you previously applied to.",
            "How many auto apply jobs can I do on the free plan? 3 a day. Only successful submissions count, so skipped and failed jobs do not use your free applies. Pro (₹99/month) is unlimited.",
            "Can I choose remote or hybrid jobs only? Yes. Set work mode to remote, hybrid, on-site or a mix in your dashboard filters. The same choice is used on LinkedIn, Naukri and Indeed.",
            "How do I stop it applying to a certain company? Add the company to your blacklist. You can also add exclude words to skip jobs with titles or details you do not want.",
            "What about jobs that ask a question I have not answered before? AI answers it from your resume and saved answers, and saves the answer so you can review or edit it later in the answer bank.",
            "Why are some Naukri jobs skipped? Jobs that only offer \"Apply on company site\" are skipped, and the extension also stays within Naukri's own daily apply limit.",
            "Does it work for freelancers on Upwork? Pro Connect includes the Upwork Proposal Copilot. It finds the newest matching jobs and writes cover letters and answers, but it never submits automatically. You review and submit each proposal yourself.",
          ],
        },
      ]}
      ctaTitle="Start applying to jobs automatically today"
      ctaDescription="Create your free account, configure your answer bank, and let AI handle your job applications."
      primaryAction={{ label: "Start Free Auto Apply", to: "/signup" }}
      secondaryAction={{ label: "See Pricing", to: "/pricing" }}
    />
  );
}

