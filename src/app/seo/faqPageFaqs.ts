// Questions on the /faq page. Used by BOTH src/app/pages/FAQ.tsx (visible list) and the /faq FAQPage
// JSON-LD in seoConfig.ts, so the structured data always matches what the page shows.
// Facts come from src/lib/plans.ts, the Terms of Service, the Privacy Policy and src/lib/extension-store.ts.
import type { FeatureFaq } from "src/app/seo/featureFaqs";

export type FaqCategory = { category: string; questions: FeatureFaq[] };

export const FAQ_PAGE_CATEGORIES: FaqCategory[] = [
  {
    category: "Getting Started",
    questions: [
      {
        question: "How do I get started with AutoApply CV?",
        answer:
          "Sign up for a free account, add your resume and target roles in onboarding, and install the Chrome extension. Then set your job filters and screening answers in the dashboard, open LinkedIn, Naukri or Indeed, and press Start in the extension panel.",
      },
      {
        question: "Do I need to provide my credit card for the free plan?",
        answer:
          "No. The Free plan costs ₹0 and needs no payment details. You can upgrade or top up Hires later from Billing in your dashboard.",
      },
      {
        question: "Which resume formats can I upload?",
        answer:
          "You can upload a PDF, DOCX or TXT resume of up to 5MB from the Resume page in your dashboard, and upload a new one at any time to replace it.",
      },
    ],
  },
  {
    category: "Features & Functionality",
    questions: [
      {
        question: "How does the AI resume tailor work?",
        answer:
          "The AI resume builder compares your resume with a job description and tailors it, adding the keywords that applicant tracking systems (ATS) look for. It only uses the information you provide and exports the result as a PDF.",
      },
      {
        question: "What is the job match score?",
        answer:
          "When a job has a match score, the dashboard shows it as a percentage next to that application, as a guide to how well the job fits your profile. Adding your skills in onboarding raises a job's match score.",
      },
      {
        question: "How many applications can I send with the free plan?",
        answer:
          "Free (₹0) includes 3 Auto-Apply actions per day, and new accounts get 30 free WhatsApp / email recruiter messages. If you need more volume, you can upgrade to Pro (₹99/month) for unlimited applications or use Custom Hires top-up (1 Hire = 1 Apply, minimum top-up ₹49).",
      },
      {
        question: "Is AutoApply CV a LinkedIn auto apply bot?",
        answer:
          "AutoApply CV includes LinkedIn easy apply automation to help you apply faster, plus safeguards and review controls so you can stay in charge of your job search.",
      },
      {
        question: "Does AutoApply CV work on Naukri?",
        answer:
          "Yes. The same Chrome extension opens a sidebar on naukri.com and applies to matching jobs that use Naukri's own Apply button (it skips \"Apply on company site\" jobs). It answers Naukri's recruiter chatbot questions from your answer bank or AI, and asks you in the sidebar when it can't. It uses your dashboard filters, keeps a human-like pace, and stays within Naukri's daily apply limit.",
      },
      {
        question: "Does AutoApply CV work on Indeed?",
        answer:
          "Yes. On Indeed the extension applies only to \"Easily apply\" jobs (Indeed's own form), all in the same tab. It fills screening questions from your answer bank or AI, skips jobs you already applied to and jobs where Indeed says you don't meet a required qualification, waits 20 to 45 seconds between jobs, and pauses if Indeed shows a \"verify you're human\" check. It was built and tested on in.indeed.com.",
      },
      {
        question: "How are Naukri and Indeed applications counted?",
        answer:
          "Each confirmed application costs 1 free daily apply or 1 Hire, the same as LinkedIn. Pro and Pro Connect are unlimited. Every application is logged in the Applications tracker in your dashboard.",
      },
      {
        question: "What are HR Contacts?",
        answer:
          "HR Contacts is part of the Pro Connect plan (₹499/month). You get the full list of recruiter contacts matching your target roles: WhatsApp-checked phone numbers and recruiter emails that recruiters shared publicly in LinkedIn hiring posts. New ones are emailed to you every morning and you can message them free with one click from the dashboard. Recruiters can ask to be removed at /remove-my-contact.",
      },
      {
        question: "What is Interview Call AI?",
        answer:
          "Interview Call AI (formerly Call Copilot) is a dashboard page you keep open during an interview or client call. It listens and shows a short answer to each question from your own notes as soon as the other person stops talking. It works with any call app (Zoom, Google Meet, Teams, or a phone on speaker), supports English, Hindi and Hinglish, needs no extension, and nothing from the call is saved. It is included in Pro Connect.",
      },
      {
        question: "Do you include a job application tracker?",
        answer:
          "Yes. Every plan includes the Applications tracker, which logs every job the extension handles as applied, skipped or failed, with company, title, date and site, for LinkedIn, Naukri and Indeed in one place.",
      },
    ],
  },
  {
    category: "Pricing & Plans",
    questions: [
      {
        question: "What does Pro Connect include?",
        answer:
          "Pro Connect costs ₹499/month and includes everything in Pro (unlimited auto-apply) plus HR Contacts (every recruiter contact matching your roles, new ones emailed every morning, with free 1-click messaging) and Interview Call AI.",
      },
      {
        question: "Can I upgrade or cancel my plan at any time?",
        answer:
          "Yes. You can upgrade from Billing in your dashboard at any time. A subscription can be cancelled from the same page, and you keep access until the end of the period you already paid for.",
      },
      {
        question: "What payment methods do you accept?",
        answer:
          "Payments are processed by Razorpay. Hires top-ups can be paid with UPI, card, net banking, wallets, EMI or pay later, and subscriptions renew on a card or UPI mandate. Card and bank details are entered with Razorpay and are not stored by AutoApply CV.",
      },
      {
        question: "Do you offer refunds?",
        answer:
          "Payments for an active plan or Hires are not refunded, but we do refund double charges, payments where your plan or Hires could not be added, and renewals charged after you cancelled. Ask within 7 days of the payment. You are never charged for skipped jobs or runs stopped before submitting, and unused Hires reserved for a run are returned to your wallet. For a payment question, email billing@autoapplycv.in with your Razorpay payment ID.",
      },
      {
        question: "Is there a discount for yearly plans?",
        answer:
          "Yes. A yearly plan is one payment for 12 months at the price of 10 months, so 2 months are free. Pro yearly is ₹990 and Pro Connect yearly is ₹4,990.",
      },
    ],
  },
  {
    category: "Privacy & Security",
    questions: [
      {
        question: "Is my data secure?",
        answer:
          "Account passwords are stored as one-way hashes, sensitive saved values such as LinkedIn login details are encrypted at rest, and all traffic to autoapplycv.in is served over HTTPS. Payment details are handled by Razorpay and never stored by AutoApply CV.",
      },
      {
        question: "Who can see my resume and applications?",
        answer:
          "Your resume, answers and application history are stored with your account. To parse and tailor your resume and suggest screening answers, the relevant text is sent to AI providers (currently Groq and OpenAI). Your resume reaches an employer only through an application you run.",
      },
      {
        question: "Can I delete my data?",
        answer:
          "Yes. You can edit or remove saved answers and profile fields from your dashboard, and you can ask for your account to be deleted by contacting support from your registered email.",
      },
    ],
  },
  {
    category: "Technical Support",
    questions: [
      {
        question: "What kind of support do you offer?",
        answer:
          "Email help@autoapplycv.in for product and technical questions and billing@autoapplycv.in for payments. We reply in under 24 hours on business days, paid users get queue priority, and Pro includes priority WhatsApp support.",
      },
      {
        question: "Do you have a mobile app?",
        answer:
          "No. There is no mobile app. The website and dashboard open in a mobile browser, but auto apply runs through the Chrome extension, so you need Chrome on a computer.",
      },
      {
        question: "What browsers are supported?",
        answer:
          "The auto apply extension is built for Google Chrome and installs from the Chrome Web Store. Microsoft Edge can also install it from the Chrome Web Store while its Edge Add-ons listing is pending. Firefox and Safari are not supported.",
      },
      {
        question: "Can I use AutoApply CV as an AI resume builder?",
        answer:
          "Yes. You can use the AI resume builder to tailor resume content for specific job descriptions and improve ATS keyword alignment before applying.",
      },
    ],
  },
];

/** Every question on /faq, in page order, for the FAQPage JSON-LD. */
export const FAQ_PAGE_FAQS: FeatureFaq[] = FAQ_PAGE_CATEGORIES.flatMap((c) => c.questions);
