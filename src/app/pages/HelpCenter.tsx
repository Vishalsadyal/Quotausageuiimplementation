import MarketingInfoPage from "../components/marketing/MarketingInfoPage";
import { HELP_CENTER_FAQS } from "../seo/featureFaqs";

export default function HelpCenter() {
  return (
    <MarketingInfoPage
      eyebrow="Help Center"
      title="Documentation for setup, sync, and run troubleshooting"
      description="Use these guides to configure your profile, extension, and search strategy for stable runs and better submission quality."
      sections={[
        {
          title: "Setup guides",
          cards: [
            {
              kicker: "Start here",
              title: "Extension install + version check",
              description: "Install the extension from the Chrome Web Store, pin it, and confirm the dashboard detects the installed version.",
            },
            {
              kicker: "Profile",
              title: "Sync answers from dashboard",
              description: "Save typed answers once and push them to extension settings for reuse in LinkedIn screening fields, Naukri recruiter chatbot questions, and Indeed screening questions.",
            },
            {
              kicker: "Preferences",
              title: "Search terms, location, and work mode",
              description: "Configure remote/on-site behavior, date range, and role keywords before starting automation. The same dashboard filters are used for LinkedIn, Naukri, and Indeed searches.",
            },
          ],
        },
        {
          title: "Troubleshooting topics",
          cards: [
            {
              kicker: "Validation",
              title: "Red field errors in Easy Apply",
              description: "When LinkedIn rejects an answer, update it from dashboard pending questions and resume.",
            },
            {
              kicker: "Navigation",
              title: "Stuck jobs or repeated pages",
              description: "Use latest extension version and reset runs to avoid stale selected-job search state.",
            },
            {
              kicker: "Indeed",
              title: "\"Verify you're human\" check",
              description: "When Indeed shows a human-verification check, the run pauses. Complete the check in the tab and the run continues.",
            },
            {
              kicker: "Naukri",
              title: "Chatbot question the extension can't answer",
              description: "If Naukri's recruiter chatbot asks something not in your answer bank, the sidebar asks you. Your answer is saved for next time.",
            },
            {
              kicker: "Sync",
              title: "Pending queue not imported",
              description: "Keep dashboard open once and verify site auth so extension import can flush queued outcomes.",
            },
          ],
        },
        {
          title: "Get started in five steps",
          description: "Most users are applying within ten minutes. Follow these steps in order the first time.",
          bullets: [
            "Create a free account and complete your profile: name, phone, current city, experience, and notice period.",
            "Upload your resume or build one in the resume builder so every application uses an up-to-date, ATS-friendly version.",
            "Install the AutoApply CV extension from the Chrome Web Store and pin it to your toolbar. The same extension works on LinkedIn, naukri.com, and Indeed.",
            "Fill the answer bank once (salary range, work authorization, relocation) so screening questions are answered consistently.",
            "Set target job titles, locations, and work mode, then start with a modest daily limit and review the results.",
          ],
        },
        {
          title: "Understanding run outcomes",
          description: "Every job the extension touches ends in one of these states. Only successful submissions use an apply action or Hire credit.",
          cards: [
            {
              kicker: "Charged",
              title: "Application submitted",
              description: "The LinkedIn Easy Apply, Naukri, or Indeed application was completed and submitted. Counts as one free daily apply or one Hire credit (unlimited on Starter and Pro).",
            },
            {
              kicker: "Not charged",
              title: "Skipped: external apply",
              description: "The job sends you to the company website instead of LinkedIn Easy Apply, Naukri's own Apply, or Indeed's \"Easily apply\" form, so it is skipped.",
            },
            {
              kicker: "Not charged",
              title: "Skipped: already applied",
              description: "Duplicate prevention found the job in your history, so it is not submitted or charged twice.",
            },
            {
              kicker: "Not charged",
              title: "Paused: validation error",
              description: "LinkedIn rejected an answer. The run pauses and asks you for a corrected answer in the dashboard.",
            },
          ],
        },
        {
          title: "Plans and limits",
          bullets: [
            "Free plan: 3 auto-apply actions per day plus 30 free recruiter messages on signup.",
            "Starter plan: 7 days of unlimited auto-apply for ₹99, with advanced job matching and priority support.",
            "Pro plan: ₹499 per month, everything in Starter plus the full list of recruiter contacts matching your roles (HR Contacts) and Interview Call AI.",
            "Hires wallet: pay as you go, where 1 Hire equals 1 submitted application, with no monthly subscription.",
            "Skipped, paused, or stopped jobs are never charged.",
          ],
        },
        {
          title: "Supported job platforms",
          bullets: [
            "LinkedIn Easy Apply, through the AutoApply CV Chrome extension.",
            "Naukri: the same extension opens a sidebar on naukri.com and applies to jobs with Naukri's own Apply button, answering the recruiter chatbot from your answer bank or AI, within Naukri's daily apply limit.",
            "Indeed: the extension sidebar on Indeed applies only to \"Easily apply\" jobs, in the same tab, with 20 to 45 seconds between jobs. Built and tested on in.indeed.com.",
            "Every LinkedIn, Naukri, and Indeed application is logged in the dashboard Applications tracker.",
            "Jobs that require applying on a company website are skipped so you can apply manually.",
          ],
        },
        {
          title: "Guide: install the extension",
          description: "The extension is what applies for you. It runs inside your own Chrome browser on the real job sites.",
          bullets: [
            "Open the AutoApply CV listing on the Chrome Web Store and click Add to Chrome.",
            "Click the puzzle icon in the Chrome toolbar and pin AutoApply CV so it is always one click away.",
            "Open your AutoApply CV dashboard. It shows whether the extension is installed and links to the install page if it is not.",
            "If you prefer, the extension can show its panel in Chrome's side panel instead of on the page.",
            "Keep the extension updated. Chrome usually updates it on its own, and restarting Chrome picks up a new version.",
            "A Microsoft Edge listing is pending. For now, please use Google Chrome.",
          ],
        },
        {
          title: "Guide: sign in",
          description: "You need two sign-ins: one to AutoApply CV and one to the job site.",
          cards: [
            {
              kicker: "AutoApply CV account",
              title: "Sign in to the dashboard",
              description: "Sign in with Google, with your email and password, or with a one-time code sent to your email. Use the same account everywhere so your answers and history stay in one place.",
            },
            {
              kicker: "Job sites",
              title: "Sign in to LinkedIn, Naukri or Indeed yourself",
              description: "Open the job site in Chrome and sign in as you normally do. The extension uses that signed-in tab. We never ask for your job-site password.",
            },
            {
              kicker: "Safety",
              title: "Never share codes or passwords",
              description: "Our team will never ask for your password or a one-time login code. If someone does, do not share it and tell us at help@autoapplycv.in.",
            },
          ],
        },
        {
          title: "Guide: set your job filters",
          description: "Filters decide which jobs get applied to. Good filters mean fewer, better applications. Set them in the dashboard before your first run.",
          cards: [
            {
              kicker: "What to apply for",
              title: "Job titles, keywords and skills",
              description: "Add the titles you really want, such as \"Java Developer\" or \"Data Analyst\", and the skills you have. Add a few close variations rather than very broad terms.",
            },
            {
              kicker: "What to avoid",
              title: "Exclude words and blacklisted companies",
              description: "Exclude words like \"senior\" or \"intern\" if they do not fit you. Blacklist companies you do not want to apply to, such as your current employer.",
            },
            {
              kicker: "Fit",
              title: "Experience, location and work mode",
              description: "Set your years of experience, preferred locations and work mode: remote, hybrid or on-site. Jobs outside these settings are left alone.",
            },
            {
              kicker: "Freshness",
              title: "Date posted and salary",
              description: "Choose recent postings so you reach recruiters while the role is still open. Add a salary filter if you only want roles above a certain range.",
            },
          ],
        },
        {
          title: "Guide: save your screening answers",
          description: "Most forms ask the same questions. The answer bank lets you answer them once, honestly, and reuse them everywhere.",
          bullets: [
            "Open the answer bank in the dashboard and fill the common ones: notice period, current and expected CTC, total experience, relocation and work authorisation.",
            "Keep answers truthful. They go straight to recruiters, and they should match your resume.",
            "When a form asks a new question, AI answers it from your resume and saved answers, and the answer is saved for you to check.",
            "Review new answers in the dashboard from time to time and edit anything that is not right.",
            "If LinkedIn shows a red error on a field, fix that answer in the dashboard and run again.",
            "The same answers are used on LinkedIn, Naukri and Indeed.",
          ],
        },
        {
          title: "Guide: run on each job site",
          cards: [
            {
              kicker: "LinkedIn",
              title: "Easy Apply runs",
              description: "Open LinkedIn Jobs in Chrome while signed in. Start the run from the extension. It searches with your filters, opens Easy Apply jobs, fills the form, answers screening questions and submits. Jobs that open a company website are skipped.",
            },
            {
              kicker: "Naukri",
              title: "Naukri Apply and the recruiter chatbot",
              description: "Open naukri.com while signed in. The extension sidebar applies to jobs with Naukri's own Apply button and answers the recruiter chatbot. It stops when you reach Naukri's daily apply limit.",
            },
            {
              kicker: "Indeed",
              title: "Easily apply jobs",
              description: "Open Indeed while signed in. The extension applies only to \"Easily apply\" jobs, in the same tab. If you see \"verify you're human\", complete the check and the run continues.",
            },
          ],
        },
        {
          title: "Why was a job skipped?",
          description: "A skip is not an error. It means the extension decided not to submit, and you are not charged for it. Check the reason in the Applications tracker.",
          bullets: [
            "The job uses an external apply on the company website, not Easy Apply, Naukri Apply or Indeed's \"Easily apply\".",
            "You have already applied to this job, so it is not sent twice.",
            "The job did not match your filters, such as an exclude word, a blacklisted company or a different work mode.",
            "A form field was rejected with a validation error. Correct the answer in the dashboard and try again.",
            "A required qualification on the form was not met by your saved answers.",
            "You stopped the run before the form was submitted.",
          ],
        },
        {
          title: "Billing, Hires and plans",
          description: "Only successful submissions count. Everything else is free.",
          cards: [
            {
              kicker: "Free",
              title: "₹0",
              description: "3 auto-applies per day plus 30 free recruiter messages on signup. Good for trying the product on a few jobs.",
            },
            {
              kicker: "Starter",
              title: "₹99 for 7 days",
              description: "Unlimited auto-apply on LinkedIn, Naukri and Indeed, unlimited recruiter outreach, AI Assistant, AI resume tools and WhatsApp support.",
            },
            {
              kicker: "Pro",
              title: "₹499 per month",
              description: "Everything in Starter, plus HR Contacts (all matching recruiter contacts), Interview Call AI and the Upwork Proposal Copilot.",
            },
            {
              kicker: "Hires",
              title: "Pay as you go",
              description: "₹1 = 1 Hire, with a minimum top-up of ₹49. 1 Hire is used per successful application and per recruiter message. Skipped or failed applications cost nothing.",
            },
            {
              kicker: "Duration",
              title: "Monthly or yearly",
              description: "Starter is a one-time payment for 7 days. Pro and Max are paid monthly, or yearly at the price of 10 months (2 months free). Check your plan and expiry date on the billing page of the dashboard.",
            },
            {
              kicker: "Payment help",
              title: "billing@autoapplycv.in",
              description: "For payment problems, write with your account email, payment date and the Razorpay order or payment ID from your receipt.",
            },
          ],
        },
        {
          title: "Recruiter outreach and HR Contacts",
          bullets: [
            "Recruiter outreach finds recruiters from public LinkedIn hiring posts and helps you send them a WhatsApp message or email.",
            "Every message is sent from your own WhatsApp Web or Gmail, so replies come straight to you.",
            "The LinkedIn auto-commenter can post comments on hiring posts for you, so recruiters notice your interest.",
            "Free accounts get 30 recruiter messages on signup. Starter has unlimited outreach. On Hires, each message uses 1 Hire.",
            "HR Contacts on Pro gives you every recruiter contact that matches your target roles, with new ones emailed to you every morning.",
            "HR Contacts include WhatsApp-checked phone numbers and recruiter emails taken from public hiring posts. You can message them in one click.",
            "Write short, polite, personal messages. Mention the role and one reason you fit. Do not send the same contact many messages.",
            "Recruiters who do not want to be listed can ask to be removed at /remove-my-contact.",
          ],
        },
        {
          title: "Interview Call AI basics",
          description: "Interview Call AI is part of Pro. It helps you remember your own points during a live call.",
          bullets: [
            "Open /dashboard/interview in your browser before the call starts.",
            "Add your notes and make sure your resume is up to date. Answers are based on these.",
            "Allow microphone access when the browser asks. The copilot listens through the microphone.",
            "It understands English, Hindi and Hinglish, and detects the language on its own.",
            "During the call it shows short answers on your screen. Use them as reminders and speak in your own words.",
            "Test it once before a real interview so you know how it looks and where to place the window.",
          ],
        },
        {
          title: "Team and agency plans",
          description: "For placement agencies and career coaches who apply for many candidates.",
          cards: [
            {
              kicker: "Plans",
              title: "Team 50, 150 and 300",
              description: "Team 50 is ₹5,000 a month, Team 150 is ₹13,500 a month and Team 300 is ₹24,000 a month. For 500 or more candidates, write to partners@autoapplycv.in for a custom plan.",
            },
            {
              kicker: "Setup",
              title: "Add candidates in bulk",
              description: "Import CVs and spreadsheets in bulk. Each candidate gets Team Pro. Saved Naukri, LinkedIn and Indeed logins are stored encrypted, with the candidate's consent.",
            },
            {
              kicker: "Daily work",
              title: "Run many candidates from one place",
              description: "Use one-click candidate login in a private window, auto login with Chrome OTP alerts, a daily planner, and white label branding for your agency.",
            },
          ],
        },
        {
          title: "Contact support with the right details",
          description: "The more exact your message, the faster we can fix it. Write to help@autoapplycv.in (or billing@autoapplycv.in for payments) and include:",
          bullets: [
            "The email address of your AutoApply CV account.",
            "The job site (LinkedIn, Naukri, Indeed or Upwork) and the job link where the problem happened.",
            "Your extension version and Chrome version.",
            "What you expected to happen, and what happened instead.",
            "A screenshot of the sidebar or the error, and the last lines of the run log if you can.",
            "The date and approximate time of the run.",
            "Never include passwords or one-time login codes.",
          ],
        },
      ]}
      // Same list as the /help-center FAQPage JSON-LD in seoConfig.
      faqs={HELP_CENTER_FAQS}
      faqTitle="Troubleshooting questions"
      ctaTitle="Need help beyond docs?"
      ctaDescription="Share logs + job URL and the support team will help you resolve the exact blocker."
      primaryAction={{ label: "Contact Support", to: "/contact" }}
      secondaryAction={{ label: "Open FAQ", to: "/faq" }}
    />
  );
}
