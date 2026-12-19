import MarketingInfoPage from "../components/marketing/MarketingInfoPage";
import FeatureLinks from "../components/marketing/FeatureLinks";
import { NAUKRI_FAQS, faqBullets, type FeatureFaq } from "../seo/featureFaqs";

// Extra visible FAQs for this page only (the structured-data list stays in seo/featureFaqs).
const MORE_NAUKRI_FAQS: FeatureFaq[] = [
  {
    question: "Does AutoApply CV need my Naukri password?",
    answer:
      "No. You log in to Naukri yourself in your own browser and the extension works in that session. AutoApply CV never asks for or stores your Naukri password.",
  },
  {
    question: "Which resume does Naukri send?",
    answer:
      "Naukri sends the resume and profile saved in your Naukri account. Upload your latest resume to Naukri before you start a run.",
  },
  {
    question: "What if the chatbot asks something it cannot answer?",
    answer:
      "If there is no saved answer and AI is not confident, the extension asks you in the sidebar. Your reply is saved to the answer bank for the next job.",
  },
  {
    question: "Does Starter remove Naukri's daily apply limit?",
    answer:
      "No. Starter removes the AutoApply CV limit on auto-applies. Naukri's own daily limit still applies, and the extension stops when Naukri says it has been reached.",
  },
  {
    question: "Am I charged for skipped Naukri jobs?",
    answer:
      "No. Only a confirmed application uses a free daily apply or a Hire. Skipped jobs, such as \"Apply on company site\" jobs or jobs you already applied to, cost nothing.",
  },
];

export default function NaukriAutoApply() {
  return (
    <>
      <MarketingInfoPage
        eyebrow="Naukri Auto Apply Extension"
        title="Naukri Auto Apply: Apply to Matching Naukri Jobs Automatically"
        description="The AutoApply CV Chrome extension opens a sidebar on naukri.com, finds jobs that match your filters, applies with Naukri's own Apply button and answers the recruiter chatbot for you. The same extension you use for LinkedIn and Indeed."
        metrics={[
          { label: "Free plan", value: "3 / day", note: "Plus 30 free recruiter messages on signup" },
          { label: "Starter", value: "₹99 for 7 days", note: "Unlimited auto-applies" },
          { label: "Chatbot questions", value: "Answered", note: "Answer bank first, then AI" },
          { label: "Naukri daily limit", value: "Respected", note: "Stops when Naukri's limit is hit" },
        ]}
        sections={[
          {
            title: "How Naukri auto apply works",
            description:
              "You set your filters once in the dashboard. The extension does the searching, clicking and chatbot replies on naukri.com while you watch it in the sidebar.",
            cards: [
              {
                kicker: "Step 1",
                title: "Install the extension and sign in",
                description:
                  "Add the AutoApply CV Chrome extension and log in to your AutoApply CV account. Then log in to Naukri in the same browser as you normally would.",
              },
              {
                kicker: "Step 2",
                title: "Set your job filters",
                description:
                  "In the dashboard, choose job titles, skills and keywords, words to exclude, companies to blacklist, years of experience, location, work mode, date posted and salary.",
              },
              {
                kicker: "Step 3",
                title: "Fill your answer bank",
                description:
                  "Save answers to the questions Naukri recruiters ask most: notice period, current and expected CTC, current location, relocation, total experience.",
              },
              {
                kicker: "Step 4",
                title: "Start from the sidebar",
                description:
                  "Open naukri.com and press start in the AutoApply CV sidebar. It searches with your filters and opens each matching job one at a time.",
              },
              {
                kicker: "Step 5",
                title: "It applies and answers the chatbot",
                description:
                  "On jobs with Naukri's own Apply button it applies, then replies to the recruiter chatbot from your answer bank or with AI. If it is unsure, it asks you in the sidebar.",
              },
              {
                kicker: "Step 6",
                title: "Track every application",
                description:
                  "Each confirmed application appears in the Applications tracker on your dashboard with the role, company and date, alongside your LinkedIn and Indeed applications.",
              },
            ],
          },
          {
            title: "How to enable auto apply in Naukri",
            description:
              "There is no switch to turn on inside your Naukri settings. Auto apply on Naukri works through the AutoApply CV Chrome extension, in your own logged-in Naukri tab. It takes about five minutes to set up.",
            bullets: [
              "Install the AutoApply CV Chrome extension and create a free account.",
              "Log in to Naukri in the same Chrome window, with your own account.",
              "In the AutoApply CV dashboard, add your job titles, locations, experience and the companies or words to avoid.",
              "Save answers to common recruiter questions: notice period, current and expected CTC, and willingness to relocate.",
              "Open Naukri, open the AutoApply CV sidebar and press Start. It applies to matching jobs with Naukri's own Apply button and answers the recruiter chatbot.",
              "You don't need Naukri Pro or any paid Naukri plan: it works with a free Naukri account.",
            ],
            link: { label: "Step-by-step guide: how to auto apply on Naukri", to: "/blog/naukri-auto-apply-step-by-step-guide" },
          },
          {
            title: "What the Naukri auto apply extension does (and doesn't)",
            description:
              "It is built to send applications you would have sent yourself, not to spray every listing on the site.",
            bullets: [
              "Applies only to jobs with Naukri's own Apply button. \"Apply on company site\" jobs are skipped because they leave Naukri.",
              "Answers Naukri's recruiter chatbot questions from your saved answers first, and uses AI with your profile only when there is no saved answer.",
              "Asks you in the sidebar when it is not confident about an answer, then remembers what you said for the next job.",
              "Skips jobs whose title or description contains your exclude words, and never applies to companies on your blacklist.",
              "Stays within Naukri's daily apply limit and moves at a human-like pace, with pauses between jobs.",
              "Runs in your own logged-in browser session. Your Naukri password is never asked for or stored by AutoApply CV.",
            ],
          },
          {
            title: "What happens when you apply on Naukri",
            description:
              "A Naukri application is usually one click on the Apply button. Some recruiters add a short questionnaire that opens as a chatbot on the side of the page. The extension handles both, in the Naukri tab you are already signed in to.",
            cards: [
              {
                kicker: "Open",
                title: "Opens the job page",
                description:
                  "It opens each job from your filtered search and reads the title, company and description before deciding anything.",
              },
              {
                kicker: "Check",
                title: "Checks your rules",
                description:
                  "It checks exclude words, your blacklist and the type of Apply button. Jobs that only say \"Apply on company site\" are marked skipped.",
              },
              {
                kicker: "Apply",
                title: "Clicks Naukri's Apply button",
                description:
                  "Naukri sends the profile and resume saved in your Naukri account to the recruiter. Keep both up to date before you start.",
              },
              {
                kicker: "Chatbot",
                title: "Replies to recruiter questions",
                description:
                  "If a questionnaire opens, it types or selects an answer for each question, one by one, until the chatbot finishes.",
              },
              {
                kicker: "Confirm",
                title: "Waits for Naukri's confirmation",
                description:
                  "It counts an application only after Naukri confirms it. Then it logs the job in your tracker and moves to the next one after a pause.",
              },
              {
                kicker: "Stop",
                title: "Stops at Naukri's daily limit",
                description:
                  "When Naukri says you have reached the number of applies allowed for the day, the run stops. You can start again the next day.",
              },
            ],
          },
          {
            title: "Naukri chatbot questions and where the answers come from",
            description:
              "Recruiters on Naukri ask a fairly standard set of questions. Save these in your answer bank once and the extension reuses them on every job.",
            bullets: [
              "Notice period: for example \"Immediate\", \"15 days\" or \"60 days\". Keep it current if you have already resigned.",
              "Current CTC and expected CTC: save the figures you are comfortable sharing, in the format you usually use, such as lakhs per annum.",
              "Total experience and experience with a skill: the extension answers from your profile and saved answers, so they stay consistent with your resume.",
              "Current location and preferred location: save your city and the cities you are open to.",
              "Willing to relocate or work from office: a simple yes or no that you set once.",
              "Questions it has not seen before, like \"Do you have experience with SAP FICO?\", are answered by AI from your resume and saved answers. If it is not confident, it asks you in the sidebar.",
              "Every answer you give in the sidebar is saved, so the same question is answered automatically next time.",
              "You can open the answer bank in the dashboard and edit any answer at any time.",
            ],
          },
          {
            // GSC Dec 2026: "how many jobs can i apply in naukri per day" (and variants) rank ~11 here.
            title: "How many jobs can you apply to on Naukri per day?",
            description:
              "Naukri limits how many jobs one account can apply to in a day. This is Naukri's own rule, not an AutoApply CV setting, and it applies even on the Starter plan. Naukri sets the number and can change it, so the reliable signal is the message Naukri shows when you reach it.",
            bullets: [
              "The extension notices when Naukri shows its daily limit message and stops the run instead of trying again.",
              "Your AutoApply CV plan decides how many auto-applies you can use. Naukri's limit decides how many Naukri accepts. The lower of the two is what you can send in a day.",
              "If you also use LinkedIn or Indeed, you can switch to those sites once Naukri's limit is reached, from the same extension.",
              "Spread applications through the week rather than trying to use the full limit every single day.",
            ],
            link: { label: "LinkedIn vs Naukri vs Indeed: where auto apply helps most", to: "/blog/linkedin-vs-naukri-vs-indeed-auto-apply-jobs-india" },
          },
          {
            title: "Get your Naukri profile ready first",
            description:
              "On Naukri, the recruiter sees your Naukri profile and resume, not your AutoApply CV dashboard. A strong profile makes every automatic application count.",
            bullets: [
              "Upload your latest resume to Naukri. You can create or improve it first with the AI resume builder and ATS optimisation in the dashboard.",
              "Fill your Naukri profile headline, key skills, employment history and education completely.",
              "Make sure your notice period and CTC on Naukri match what you saved in the answer bank, so recruiters see the same numbers everywhere.",
              "Use job titles in your filters that match how companies post on Naukri, for example \"Java Developer\" and \"Backend Developer\".",
              "Keep daily volume reasonable and watch the first few applications of a new search. Naukri has its own rules, and no tool can promise an account will never be restricted.",
            ],
          },
          {
            title: "What Naukri auto apply costs",
            description:
              "Naukri, LinkedIn and Indeed share the same daily applies and Hires. Nothing is charged for jobs that are skipped or fail.",
            cards: [
              {
                kicker: "Free",
                title: "₹0",
                description:
                  "3 auto-applies a day plus 30 free recruiter messages on signup. Each confirmed Naukri application uses 1 free daily apply, or 1 Hire once the daily applies are used.",
              },
              {
                kicker: "Starter",
                title: "₹99 for 7 days",
                description:
                  "Unlimited auto-applies on Naukri, LinkedIn and Indeed. No Hires are spent. You are still limited by Naukri's own daily apply cap.",
              },
              {
                kicker: "Pro",
                title: "₹499/month",
                description:
                  "Everything in Starter, plus all HR contacts matching your roles (WhatsApp numbers and emails), and Interview Call AI for live interviews.",
              },
              {
                kicker: "Hires",
                title: "Pay as you go",
                description:
                  "₹1 = 1 Hire, minimum top-up ₹49. Useful on the free plan when you want a few more Naukri applications on a busy day.",
              },
            ],
          },
          {
            title: "Troubleshooting Naukri auto apply",
            cards: [
              {
                title: "The sidebar does not start",
                description:
                  "Check that you are logged in to Naukri and to AutoApply CV in the same Chrome profile. Refresh the naukri.com tab and press start again.",
              },
              {
                title: "It finds very few jobs",
                description:
                  "Your filters may be too narrow. Add more job titles, include nearby cities or remote work, and widen the date posted window.",
              },
              {
                title: "Most jobs are skipped",
                description:
                  "Many Naukri listings use \"Apply on company site\". Those are always skipped. Broad exclude words can also remove good jobs, so review them.",
              },
              {
                title: "It keeps asking me the same kind of question",
                description:
                  "Add a clear answer to your answer bank in the dashboard. Once it is saved, the extension stops asking.",
              },
              {
                title: "The run stopped early",
                description:
                  "You may have reached Naukri's daily apply limit, or your 3 free daily applies on the free plan. Check the sidebar message.",
              },
              {
                title: "Need help?",
                description:
                  "Email help@autoapplycv.in with a screenshot of the sidebar. Starter users also get WhatsApp support.",
              },
            ],
          },
          {
            title: "Who it is for",
            bullets: [
              "Freshers and early-career candidates applying to many similar roles on Naukri every day.",
              "Experienced professionals who want Naukri applications to keep going while they work, without answering the same chatbot questions again and again.",
              "Anyone already using AutoApply CV for LinkedIn who wants Naukri covered from the same dashboard and tracker.",
              "Job seekers who want one tracker for every application, whichever job site it was sent on.",
            ],
          },
          {
            title: "Naukri auto apply FAQ",
            bullets: [...faqBullets(NAUKRI_FAQS), ...faqBullets(MORE_NAUKRI_FAQS)],
          },
        ]}
        ctaTitle="Start auto applying to Naukri jobs"
        ctaDescription="Sign up free, set your filters and let the extension apply on Naukri with your answers. 3 free auto-applies a day, no card needed."
        primaryAction={{ label: "Sign up free", to: "/signup" }}
        secondaryAction={{ label: "Get the Chrome extension", to: "/auto-apply-chrome-extension" }}
      />
      <FeatureLinks current="/naukri-auto-apply" />
    </>
  );
}
