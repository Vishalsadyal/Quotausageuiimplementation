import MarketingInfoPage from "../components/marketing/MarketingInfoPage";
import FeatureLinks from "../components/marketing/FeatureLinks";
import { INDEED_FAQS, faqBullets, type FeatureFaq } from "../seo/featureFaqs";

// Extra visible FAQs for this page only (the structured-data list stays in seo/featureFaqs).
const MORE_INDEED_FAQS: FeatureFaq[] = [
  {
    question: "Does it open new tabs or windows on Indeed?",
    answer:
      "No. It works through jobs in the same Indeed tab, one at a time, so you can see exactly what it is doing.",
  },
  {
    question: "Does AutoApply CV need my Indeed password?",
    answer:
      "No. You sign in to Indeed yourself and the extension works in that session. AutoApply CV never asks for or stores your Indeed password.",
  },
  {
    question: "Why are jobs that send me to a company website skipped?",
    answer:
      "Those forms are on each company's own site and are all different. The extension applies only through Indeed's own \"Easily apply\" form, and skipped jobs cost nothing.",
  },
  {
    question: "Which resume does Indeed send?",
    answer:
      "The resume saved in your Indeed profile. Upload your latest version to Indeed before you start.",
  },
  {
    question: "Can I use it for LinkedIn and Naukri too?",
    answer:
      "Yes. The same extension and dashboard cover LinkedIn Easy Apply and Naukri, and all applications appear in one tracker. Daily applies and Hires are shared across the three sites.",
  },
];

export default function IndeedAutoApply() {
  return (
    <>
      <MarketingInfoPage
        eyebrow="Indeed Auto Apply Bot"
        title="Indeed Auto Apply for “Easily Apply” Jobs"
        description="The AutoApply CV Chrome extension adds a sidebar to Indeed, searches with your filters and applies to “Easily apply” jobs in the same tab, filling screening questions from your answer bank. Built and tested on Indeed India (in.indeed.com)."
        metrics={[
          { label: "Free plan", value: "3 / day", note: "Plus 30 free recruiter messages on signup" },
          { label: "Starter", value: "₹99 for 7 days", note: "Unlimited auto-applies" },
          { label: "Pace", value: "20–45 sec", note: "Between each job" },
          { label: "Jobs applied to", value: "Easily apply", note: "Indeed's own form only" },
        ]}
        sections={[
          {
            title: "How Indeed auto apply works",
            description:
              "Set your search once in the dashboard. The extension runs the Indeed search, opens each job and fills Indeed's application form while you watch in the sidebar.",
            cards: [
              {
                kicker: "Step 1",
                title: "Install the extension and sign in",
                description:
                  "Add the AutoApply CV Chrome extension, log in to your AutoApply CV account, and make sure you are logged in to Indeed in the same browser.",
              },
              {
                kicker: "Step 2",
                title: "Set your Indeed search",
                description:
                  "In the dashboard, choose job titles, location and radius, date posted, Remote or Hybrid, job type, experience, skills, exclude words and blacklisted companies.",
              },
              {
                kicker: "Step 3",
                title: "Save your screening answers",
                description:
                  "Add answers to common employer questions such as notice period, expected salary, work authorization and willingness to relocate. Your years of experience come from your profile.",
              },
              {
                kicker: "Step 4",
                title: "Start from the sidebar",
                description:
                  "Open Indeed and press start. The extension searches with your filters and works through “Easily apply” results in the same tab, one job at a time.",
              },
              {
                kicker: "Step 5",
                title: "It fills and submits the form",
                description:
                  "Screening questions are answered from your answer bank or with AI, experience questions with your years, and the application is submitted on Indeed's own form.",
              },
              {
                kicker: "Step 6",
                title: "See it in your tracker",
                description:
                  "Each confirmed application is logged in the Applications tracker on your dashboard, together with your LinkedIn and Naukri applications.",
              },
            ],
          },
          {
            title: "Built to skip the jobs you shouldn't apply to",
            description:
              "An Indeed easily apply bot is only useful if it sends good applications. These checks run on every job before anything is submitted.",
            bullets: [
              "Only “Easily apply” jobs. Listings that send you to a company website are skipped.",
              "If Indeed says you don't meet a required qualification, the job is skipped instead of sending an application that will be rejected.",
              "Jobs you have already applied to on Indeed are skipped, so there are no duplicates.",
              "Jobs containing your exclude words, or from companies on your blacklist, are never applied to.",
              "Human pace: it waits 20 to 45 seconds between jobs instead of firing off applications back to back.",
              "If Indeed shows a “verify you're human” check, the extension pauses until you complete it yourself.",
            ],
          },
          {
            title: "Inside an Indeed “Easily apply” form",
            description:
              "Indeed's own application form opens in steps: contact details, resume, employer questions and a final review. The extension stays in the same tab the whole time, so you can watch every step.",
            cards: [
              {
                kicker: "Contact",
                title: "Contact information",
                description:
                  "Indeed fills your name, email and phone from your Indeed account. The extension fills any required field that is still empty from the details you saved.",
              },
              {
                kicker: "Resume",
                title: "Your Indeed resume",
                description:
                  "Indeed offers the resume saved in your Indeed profile. Upload your latest version to Indeed before you start, so every application sends the right file.",
              },
              {
                kicker: "Questions",
                title: "Employer questions",
                description:
                  "Text boxes, dropdowns, yes or no choices and number fields are filled from your answer bank, your profile or AI, depending on the question.",
              },
              {
                kicker: "Review",
                title: "Review and submit",
                description:
                  "It moves to Indeed's review page and submits. The job is logged in your tracker once Indeed confirms the application.",
              },
            ],
          },
          {
            title: "How Indeed screening questions are answered",
            description:
              "Employers on Indeed add their own questions to the form. The answer comes from the best source available, in this order.",
            bullets: [
              "Your answer bank first. Notice period, expected salary, work authorization, relocation and similar questions use the answers you saved in the dashboard.",
              "Your profile next. Questions like \"How many years of experience do you have?\" use the years of experience in your profile.",
              "AI last. A question you have never answered is filled by AI using your resume and saved answers, so it stays in line with your profile.",
              "Qualification questions are handled honestly. If Indeed marks a requirement you do not meet, the job is skipped instead of being sent with a false answer.",
              "You can edit any saved answer in the dashboard. The next Indeed form uses the updated answer.",
            ],
          },
          {
            title: "When Indeed asks you to verify you're human",
            description:
              "Indeed sometimes shows a check that asks you to confirm you are a person. The extension does not try to solve or bypass these checks.",
            bullets: [
              "When a check appears, the run pauses and waits for you.",
              "Complete the check yourself in the same tab, the way you would during a normal search.",
              "Once the page is back to normal, the extension carries on from where it stopped.",
              "If checks appear often, slow down: run fewer jobs per day and take breaks between sessions. Indeed has its own rules, and no tool can promise an account will never be restricted.",
            ],
          },
          {
            title: "Set up a good Indeed search",
            description:
              "Indeed results depend a lot on keywords and location. A clear search gives you more “Easily apply” jobs that actually fit.",
            bullets: [
              "Use two or three job titles that employers in India use, for example \"Customer Support Executive\" and \"Customer Service Associate\".",
              "Set your city and a sensible radius, or choose Remote or Hybrid if you want to work from home.",
              "Pick a recent date posted window so you are applying to jobs that are still open.",
              "Choose a job type, such as full-time, if you do not want contract or part-time roles.",
              "Add exclude words for roles you never want, and add companies to your blacklist.",
              "Set your experience level so the search leans towards roles that match your years.",
            ],
          },
          {
            title: "Indeed vs LinkedIn vs Naukri for auto apply in India",
            description:
              "The same AutoApply CV extension works on all three sites, but each one suits a different kind of search. Most people get the best results by running two or three of them.",
            cards: [
              {
                kicker: "Indeed",
                title: "Broad, mixed listings",
                description:
                  "Good for support, sales, operations, retail and fresher roles, plus many small companies. Only \"Easily apply\" jobs can be auto applied; the rest send you to a company site and are skipped.",
              },
              {
                kicker: "LinkedIn",
                title: "Easy Apply and recruiters",
                description:
                  "Strong for tech, product and corporate roles. Easy Apply jobs are applied to inside LinkedIn, and recruiters often post WhatsApp numbers and emails in hiring posts.",
                link: { label: "LinkedIn apply bot", to: "/auto-apply-linkedin" },
              },
              {
                kicker: "Naukri",
                title: "India's biggest job board",
                description:
                  "The widest choice of Indian jobs at every experience level. Jobs with Naukri's own Apply button are applied to, and the recruiter chatbot questions are answered for you.",
                link: { label: "Naukri auto apply", to: "/naukri-auto-apply" },
              },
            ],
            bullets: ["Daily applies and Hires are shared across the three sites, and every application lands in one tracker."],
            link: { label: "Read the full LinkedIn vs Naukri vs Indeed comparison", to: "/blog/linkedin-vs-naukri-vs-indeed-auto-apply-jobs-india" },
          },
          {
            title: "Good practice for Indeed auto apply",
            bullets: [
              "Complete your Indeed profile and upload a current resume. Employers see your Indeed resume, not your AutoApply CV dashboard.",
              "Build or improve your resume first with the AI resume builder and ATS optimisation, then upload the same file to Indeed.",
              "Keep the Indeed tab open while the extension works. It applies in that tab, one job at a time.",
              "Keep daily volume reasonable and spread applications over the week.",
              "Watch the first few applications of any new search to make sure the jobs and answers look right.",
              "Pause or stop from the sidebar whenever you want. A job stopped before submission is not charged.",
            ],
          },
          {
            title: "What Indeed auto apply costs",
            description:
              "Indeed shares the same daily applies and Hires as LinkedIn and Naukri. You are charged only for applications that are actually submitted.",
            cards: [
              {
                kicker: "Free",
                title: "₹0",
                description:
                  "3 auto-applies a day plus 30 free recruiter messages on signup. Each confirmed Indeed application uses 1 free daily apply, or 1 Hire after that.",
              },
              {
                kicker: "Starter",
                title: "₹99 for 7 days",
                description: "Unlimited auto-applies on Indeed, LinkedIn and Naukri, with no Hires spent.",
              },
              {
                kicker: "Pro",
                title: "₹499/month",
                description:
                  "Everything in Starter, plus all HR contacts matching your roles (WhatsApp numbers and emails), and Interview Call AI.",
              },
              {
                kicker: "Hires",
                title: "Pay as you go",
                description:
                  "₹1 = 1 Hire, minimum top-up ₹49. 1 Hire per submitted application after your free daily applies. Skipped and failed jobs cost nothing.",
              },
            ],
          },
          {
            title: "Troubleshooting Indeed auto apply",
            cards: [
              {
                title: "The sidebar does not appear",
                description:
                  "Make sure the extension is installed and enabled, you are logged in to AutoApply CV, and you are on an Indeed page. Refresh the tab if needed.",
              },
              {
                title: "Nothing is applied after I press start",
                description:
                  "Check that you are signed in to Indeed in the same Chrome profile where the extension is installed, then press start again.",
              },
              {
                title: "Almost every job is skipped",
                description:
                  "Many Indeed listings send you to a company website and are always skipped. Try other job titles or a wider location to find more “Easily apply” jobs.",
              },
              {
                title: "No results at all",
                description:
                  "Your filters may be too narrow. Remove a few exclude words, widen the radius or the date posted window, or add another job title.",
              },
              {
                title: "The run is paused",
                description:
                  "Indeed may be showing a human check. Complete it in the tab and the extension continues.",
              },
              {
                title: "Need help?",
                description:
                  "Email help@autoapplycv.in with a screenshot of the sidebar. Starter users also get WhatsApp support.",
              },
            ],
          },
          {
            title: "Good to know",
            bullets: [
              "Indeed support was built and tested on in.indeed.com, so it is the best choice for auto applying to Indeed jobs in India.",
              "It works in your own logged-in browser. AutoApply CV never asks for your Indeed password.",
              "Every confirmed application is logged in your dashboard tracker with the role, company and date, so you can follow up.",
            ],
          },
          {
            title: "Indeed auto apply FAQ",
            bullets: [...faqBullets(INDEED_FAQS), ...faqBullets(MORE_INDEED_FAQS)],
          },
        ]}
        ctaTitle="Auto apply to Indeed jobs with your own answers"
        ctaDescription="Sign up free, set your Indeed search and let the extension handle “Easily apply” forms. 3 free auto-applies a day, no card needed."
        primaryAction={{ label: "Sign up free", to: "/signup" }}
        secondaryAction={{ label: "Get the Chrome extension", to: "/auto-apply-chrome-extension" }}
      />
      <FeatureLinks current="/indeed-auto-apply" />
    </>
  );
}
