import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function Product() {
  return (
    <MarketingInfoPage
      eyebrow="AutoApply CV Product Suite"
      title="Complete AI Job Search Assistant for LinkedIn, Naukri & Indeed"
      description="Free to start. AutoApply CV unites LinkedIn Easy Apply, Naukri, and Indeed auto-apply, AI resume tailoring, WhatsApp and email recruiter outreach, direct HR contacts, Interview Call AI, and application tracking in one workflow."
      metrics={[
        { label: "Auto Apply", value: "LinkedIn, Naukri, Indeed", note: "One Chrome extension" },
        { label: "Resume Tech", value: "AI ATS Optimization", note: "Real-time keyword tailoring" },
        { label: "Outreach", value: "WhatsApp + Email", note: "Recruiters from LinkedIn hiring posts" },
        { label: "Safety", value: "Human-in-the-Loop", note: "Pause, review & resume anytime" },
      ]}
      sections={[
        {
          title: "Core Platform Features & Tools",
          cards: [
            {
              kicker: "Automation",
              title: "LinkedIn Easy Apply Auto Apply",
              description:
                "Apply to hundreds of LinkedIn Easy Apply jobs automatically with customizable search filters, human typing pacing, and duplicate prevention.",
            },
            {
              kicker: "Automation",
              title: "Naukri & Indeed Auto Apply",
              description:
                "The same extension applies to Naukri jobs with Naukri's own Apply (answering the recruiter chatbot) and to Indeed \"Easily apply\" jobs, using your dashboard filters and a human pace.",
            },
            {
              kicker: "Resume AI",
              title: "AI Resume Tailoring & ATS Builder",
              description:
                "Automatically adapts your resume bullets and technical skills to match target job descriptions, ensuring maximum pass rates through ATS filters.",
            },
            {
              kicker: "Efficiency",
              title: "Reusable Screening Answer Bank",
              description:
                "Store verified answers to common recruiter questions (years of experience, visa status, notice period) and auto-fill them on every application.",
            },
            {
              kicker: "Tracking",
              title: "Job Application Tracker CRM",
              description:
                "Organize your entire pipeline with Kanban-style boards. Track applied, skipped, interviewing, and offered stages in real time.",
            },
            {
              kicker: "Chrome Extension",
              title: "In-Browser Copilot Extension",
              description:
                "One AutoApply CV extension opens a sidebar on LinkedIn, Naukri, and Indeed, providing live feedback, instant autofill, and automatic data synchronization.",
            },
            {
              kicker: "Outreach",
              title: "WhatsApp & Email Recruiter Outreach",
              description:
                "Find recruiter phone numbers and emails shared in LinkedIn hiring posts and message them on WhatsApp or email from the extension.",
            },
            {
              kicker: "Pro Connect",
              title: "HR Contacts: Direct Recruiter WhatsApp Numbers",
              description:
                "20 new recruiter contacts a day (WhatsApp-checked phone numbers and emails shared in public LinkedIn hiring posts), matched to your target roles, emailed every morning, with free 1-click messaging from the dashboard. ₹499/month.",
            },
            {
              kicker: "Pro Connect",
              title: "Interview Call AI",
              description:
                "Keep the page open during an interview or client call. It listens and shows a short answer to each question from your own notes. Works with Zoom, Google Meet, Teams, or a phone on speaker. Nothing from the call is saved.",
            },
          ],
        },
        {
          title: "Designed for Safe, High-Converting Job Search Automation",
          bullets: [
            "Quality-First Pacing: Prevents account bans by using randomized human-like delays and mouse movement simulation.",
            "Smart Duplicate Guard: Automatically detects and skips roles you have already submitted to across platforms.",
            "Live Error Detection: Surfaces validation issues immediately and lets you fix answer fields with a single click.",
            "Transparent Conversion Analytics: Track weekly application velocity, callback rates, and interview conversion ratios.",
          ],
        },
        {
          title: "How the Product Fits Together",
          description:
            "AutoApply CV has two parts: a web dashboard where you set things up, and a Chrome extension that does the work on job sites. Here is how a job search flows through them, from resume to interview.",
          cards: [
            {
              kicker: "1. Prepare",
              title: "Resume and Answers",
              description:
                "Build or improve your resume with the AI resume builder and ATS optimisation, which pulls keywords from job descriptions. Save your screening answers once in the dashboard.",
            },
            {
              kicker: "2. Target",
              title: "Dashboard Filters",
              description:
                "Choose job titles, keywords, skills, exclude words, blacklisted companies, experience, location, work mode, date posted and salary. These filters decide what gets applied to.",
            },
            {
              kicker: "3. Apply",
              title: "Chrome Extension",
              description:
                "Open LinkedIn, Naukri or Indeed in your own Chrome and start a run. The extension fills forms, answers questions and submits, at a human pace you can pause.",
            },
            {
              kicker: "4. Reach out",
              title: "Recruiter Messages",
              description:
                "Message recruiters who shared contact details in public LinkedIn hiring posts, on WhatsApp or email, from your own WhatsApp Web or Gmail. Pro Connect adds 20 HR Contacts a day.",
            },
            {
              kicker: "5. Interview",
              title: "Interview Call AI",
              description:
                "On Pro Connect, open the copilot at /dashboard/interview during a live call. It listens through your microphone and shows short answers from your notes and resume, in English, Hindi or Hinglish.",
            },
            {
              kicker: "6. Track",
              title: "Applications and Assistant",
              description:
                "See every applied, skipped and failed job with company, title, date and site. Ask the AI Assistant in the dashboard questions about your own account.",
            },
          ],
        },
        {
          title: "Which Plan Includes What",
          description:
            "All prices are in rupees. Plans are bought for 30 days at a time, and there is no yearly plan yet.",
          cards: [
            {
              kicker: "Free · ₹0",
              title: "Start Without Paying",
              description:
                "3 auto-applies a day on LinkedIn, Naukri or Indeed, 30 free recruiter messages on signup, filters, the screening answer bank and the applications tracker.",
            },
            {
              kicker: "Pro · ₹99/month",
              title: "Unlimited Applying",
              description:
                "Unlimited auto-apply on LinkedIn, Naukri and Indeed, unlimited recruiter outreach, the AI Assistant, AI resume tools and priority WhatsApp support.",
            },
            {
              kicker: "Pro Connect · ₹499/month",
              title: "Pro Plus Connections",
              description:
                "Everything in Pro, plus HR Contacts (20 a day), Interview Call AI and the Upwork Proposal Copilot.",
            },
            {
              kicker: "Hires · Pay as you go",
              title: "Top Up for Extra Use",
              description:
                "Mainly for Free users. ₹1 = 1 Hire, minimum top-up ₹49. 1 Hire per successful application or recruiter message. Skipped or failed applications cost nothing.",
            },
            {
              kicker: "Team plans",
              title: "For Agencies",
              description:
                "Team 50 at ₹5,000/month, Team 150 at ₹13,500/month and Team 300 at ₹24,000/month. For 500 or more candidates, write to partners@autoapplycv.in for a custom plan.",
            },
          ],
        },
        {
          title: "Who Uses AutoApply CV",
          cards: [
            {
              kicker: "Job seekers",
              title: "Freshers and Professionals",
              description:
                "Anyone applying on LinkedIn, Naukri and Indeed who wants to stop retyping the same answers. Start free, then move to Pro if you want unlimited applies.",
            },
            {
              kicker: "Freelancers",
              title: "Upwork Proposals",
              description:
                "The Proposal Copilot on Pro Connect finds the newest matching Upwork jobs and drafts cover letters and answers to client questions. You always review and submit yourself.",
            },
            {
              kicker: "Agencies",
              title: "Placement and Staffing Teams",
              description:
                "Manage many candidates from one team dashboard, with each candidate on Team Pro. Built for teams that apply on behalf of candidates with their consent.",
            },
          ],
        },
        {
          title: "Team Dashboard for Agencies",
          description:
            "Agencies get a separate team dashboard to run job searches for many candidates without juggling spreadsheets and browser tabs.",
          bullets: [
            "Bulk import candidates from CVs and spreadsheets.",
            "Save candidates' Naukri, LinkedIn and Indeed logins, stored encrypted, with the candidate's consent.",
            "Auto login with Chrome OTP alerts when a site asks for a one-time password.",
            "One-click candidate login in a private window, so accounts stay separate.",
            "Team Pro for every candidate on the plan.",
            "White label branding for your agency.",
            "A daily planner to organise which candidates to run each day.",
          ],
        },
        {
          title: "What AutoApply CV Does Not Do",
          description:
            "Being clear about limits helps you decide if the product fits your search.",
          bullets: [
            "It does not apply on company career websites. Jobs that need an external application are skipped so you can apply by hand.",
            "It does not ask individual users for job-site passwords. It works in your own signed-in browser.",
            "It does not submit Upwork proposals automatically. You review and submit each one.",
            "It does not get around job-site limits, such as Naukri's own daily apply limit or Indeed's human checks.",
            "It does not promise interviews or jobs. It saves time on forms so you can focus on the roles and interviews that matter.",
          ],
        },
        {
          title: "Frequently Asked Questions About the Product",
          bullets: [
            "What is AutoApply CV? A Chrome extension plus a web dashboard that helps you apply to jobs on LinkedIn, Naukri and Indeed, reach recruiters, improve your resume and track applications.",
            "Is it a bot that runs on a server? No. The extension works inside your own Chrome on the real job site, signed in as you, at a human pace.",
            "Can I use it for free? Yes. The Free plan gives 3 auto-applies a day and 30 free recruiter messages on signup. You can top up Hires or upgrade when you need more.",
            "What is the difference between Pro and Pro Connect? Pro (₹99/month) gives unlimited auto-apply and outreach, the AI Assistant and AI resume tools. Pro Connect (₹499/month) adds HR Contacts, Interview Call AI and the Upwork Proposal Copilot.",
            "What are HR Contacts? On Pro Connect, you get 20 new recruiter contacts a day matched to your target roles, with WhatsApp-checked phone numbers and recruiter emails from public LinkedIn hiring posts, emailed every morning. You can message them free in 1 click.",
            "Which languages does Interview Call AI understand? English, Hindi and Hinglish. It detects the language automatically from speech.",
            "How are screening questions answered? From answers you save once in the dashboard. New questions are answered by AI from your resume and saved answers, and you can edit any answer later.",
            "Do recruiter messages come from my own account? Yes. Each WhatsApp message and email is sent from your own WhatsApp Web or Gmail.",
            "Can a recruiter ask to be removed from HR Contacts? Yes. Recruiters can request removal at /remove-my-contact.",
            "How do I get help? Email help@autoapplycv.in for support, billing@autoapplycv.in for payments, or partners@autoapplycv.in for agency and partner plans.",
          ],
        },
      ]}
      ctaTitle="Accelerate your job search with AutoApply CV"
      ctaDescription="Experience how automated job applying, AI resume building, and application tracking transform your career."
      primaryAction={{ label: "Sign Up Free", to: "/signup" }}
      secondaryAction={{ label: "How It Works", to: "/how-it-works" }}
    />
  );
}
