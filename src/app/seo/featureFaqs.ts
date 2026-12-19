// FAQs for the feature landing pages. The pages render these and seoConfig turns the same
// list into FAQPage JSON-LD, so the visible answers and the structured data never drift apart.
// Prices must match src/lib/plans.ts (Starter ₹99 for 7 days, Pro ₹499/month).

export type FeatureFaq = { question: string; answer: string };

export const NAUKRI_FAQS: FeatureFaq[] = [
  {
    question: "Is there a free Naukri auto apply tool?",
    answer:
      "Yes. The AutoApply CV Chrome extension auto applies to Naukri jobs on the free plan: 3 auto-applies a day plus 30 free recruiter messages on signup. Starter (₹99 for 7 days) makes it unlimited.",
  },
  {
    question: "Which Naukri jobs does it apply to?",
    answer:
      "Only jobs that use Naukri's own Apply button and match your dashboard filters. Jobs that say \"Apply on company site\" are skipped, because they leave Naukri.",
  },
  {
    question: "How does it answer Naukri's recruiter chatbot questions?",
    answer:
      "It answers from your saved answer bank first, then with AI using your profile. When it is not sure, it asks you in the sidebar and saves your answer for next time.",
  },
  {
    question: "Will it go over Naukri's daily apply limit?",
    answer:
      "No. It stops when Naukri's daily apply limit is reached and applies at a human-like pace with pauses between jobs.",
  },
  {
    question: "How many jobs can I apply to on Naukri per day?",
    answer:
      "Naukri sets a daily apply limit for each account and shows a message when you reach it; the number is Naukri's to set and can change. With AutoApply CV, the Free plan gives 3 auto-applies a day across LinkedIn, Naukri and Indeed, and Starter (₹99 for 7 days) is unlimited, so on Starter Naukri's own limit is the only cap.",
  },
  {
    question: "How do I enable auto apply in Naukri?",
    answer:
      "There is no setting to switch on inside Naukri. Install the AutoApply CV Chrome extension, log in to Naukri in the same browser, set your job filters and saved answers in the dashboard, then press Start in the sidebar on Naukri.",
  },
  {
    question: "Do I need Naukri Pro to auto apply?",
    answer:
      "No. The extension works with a free Naukri account. It applies to jobs that have Naukri's own Apply button, the same ones you could apply to yourself.",
  },
  {
    question: "Where do I see my Naukri applications?",
    answer:
      "Every confirmed application is logged in the Applications tracker on your AutoApply CV dashboard, next to your LinkedIn and Indeed applications.",
  },
];

export const INDEED_FAQS: FeatureFaq[] = [
  {
    question: "Can I auto apply to Indeed jobs for free?",
    answer:
      "Yes. The free plan gives 3 auto-applies a day plus 30 free recruiter messages on signup, and each confirmed Indeed application uses one. Starter (₹99 for 7 days) is unlimited.",
  },
  {
    question: "Which Indeed jobs does the bot apply to?",
    answer:
      "Only \"Easily apply\" jobs that use Indeed's own application form. Jobs that send you to a company website are skipped, and so are jobs you have already applied to.",
  },
  {
    question: "How are Indeed screening questions answered?",
    answer:
      "From your answer bank first, then with AI. Experience questions are answered with your years of experience. If Indeed says you don't meet a required qualification, the job is skipped.",
  },
  {
    question: "Does it work on Indeed India?",
    answer:
      "Yes. It was built and tested on in.indeed.com, so it works with Indeed India job listings and its \"Easily apply\" form.",
  },
  {
    question: "What happens if Indeed asks me to verify I'm human?",
    answer:
      "The extension pauses and waits for you. Complete the check yourself and it carries on. It also waits 20 to 45 seconds between jobs.",
  },
];

export const INTERVIEW_CALL_AI_FAQS: FeatureFaq[] = [
  {
    question: "What is Interview Call AI?",
    answer:
      "A page in your AutoApply CV dashboard that listens to your interview or client call and, when the other person stops talking, shows a short answer to their question based on your own notes.",
  },
  {
    question: "Which call apps does it work with?",
    answer:
      "Any of them: Zoom, Google Meet, Microsoft Teams or a phone call on speaker. It runs in the browser tab, so there is no extension or app to install.",
  },
  {
    question: "Which languages does it understand?",
    answer: "English, Hindi and Hinglish.",
  },
  {
    question: "Is my call recorded or saved?",
    answer: "No. Nothing from the call is saved. Answers are shown on screen while you talk and are gone when you close the page.",
  },
  {
    question: "How much does Interview Call AI cost?",
    answer:
      "It is included in the Pro plan at ₹499/month, which also includes everything in Starter and daily HR contacts.",
  },
];

export const HR_CONTACTS_FAQS: FeatureFaq[] = [
  {
    question: "Where do the HR WhatsApp numbers come from?",
    answer:
      "From recruiters who shared them publicly in LinkedIn hiring posts. Phone numbers are checked to be on WhatsApp before they are sent to you.",
  },
  {
    question: "How many recruiter contacts do I get?",
    answer:
      "The full list of recruiter contacts matching the job roles in your profile, with phone numbers and recruiter emails. New ones are emailed to you every morning.",
  },
  {
    question: "How much does it cost?",
    answer:
      "HR Contacts is part of the Pro plan at ₹499/month. Pro includes everything in Starter, plus Interview Call AI.",
  },
  {
    question: "Do I pay extra to message the recruiters?",
    answer: "No. Messaging your contacts is free and takes one click from your dashboard.",
  },
  {
    question: "I'm a recruiter. How do I remove my number?",
    answer:
      "Go to autoapplycv.in/remove-my-contact and submit your phone number or email. It is removed from the recruiter contacts.",
  },
];

// ---- Main marketing pages (/, /pricing, /features, /how-it-works, /product, /auto-apply-chrome-extension) ----
// Written as the questions people search, with answers that make sense when quoted on their own.

export const HOME_FAQS: FeatureFaq[] = [
  {
    question: "Is AutoApply CV free?",
    answer:
      "Yes. The Free plan costs ₹0 and gives you 3 auto-applies a day on LinkedIn, Naukri and Indeed, plus 30 free recruiter messages on signup. Starter at ₹99 for 7 days makes auto apply unlimited.",
  },
  {
    question: "What is AutoApply CV?",
    answer:
      "AutoApply CV is an AI job search assistant. A Chrome extension auto-applies to jobs on LinkedIn, Naukri and Indeed, and a web dashboard holds your job filters, saved screening answers, resume tools and application tracker.",
  },
  {
    question: "Which job sites does AutoApply CV auto apply on?",
    answer:
      "LinkedIn Easy Apply jobs, Naukri jobs that use Naukri's own Apply button, and Indeed \"Easily apply\" jobs. Jobs that send you to a company website to apply are skipped.",
  },
  {
    question: "How does the Chrome extension auto apply on Naukri?",
    answer:
      "It opens a sidebar on naukri.com and applies to jobs that match your dashboard filters using Naukri's own Apply button, answering the recruiter chatbot from your saved answers or AI. If it cannot answer a question it asks you in the sidebar, and it stops at Naukri's daily apply limit.",
  },
  {
    // GSC Dec 2026: "auto-applied" shows the home page ~80 times a month at position ~8.6 with no clicks.
    question: "What does auto-applied mean?",
    answer:
      "Auto-applied means an application was sent for you automatically, by an auto apply tool or a job portal feature, instead of you pressing Apply yourself. The employer gets a normal application with your profile, resume and answers. It does not mean you were shortlisted or that a recruiter has seen it yet.",
  },
  {
    question: "Is auto apply safe for my LinkedIn account?",
    answer:
      "The extension runs in your own Chrome, signed in as you, at a human pace with pauses, and only on jobs that match your filters. It never asks for your LinkedIn password. LinkedIn has its own rules, so keep daily volumes reasonable: no tool can promise an account will never be restricted.",
  },
  {
    question: "Do I need to keep my laptop on while it applies?",
    answer:
      "Yes. The extension works inside your browser on the real job site, so your computer, Chrome and the job site tab need to stay open during a run. You can pause or stop the run at any time.",
  },
  {
    question: "How does AutoApply CV answer screening questions?",
    answer:
      "From answers you save once in the dashboard, such as notice period, expected CTC and years of experience. New questions are answered by AI from your resume and saved answers, and you can edit any answer later.",
  },
];

export const PRICING_FAQS: FeatureFaq[] = [
  {
    question: "How much does AutoApply CV cost?",
    answer:
      "Free is ₹0 with 3 auto-applies a day and 30 free recruiter messages on signup. Starter costs ₹99 for 7 days of unlimited auto apply. Pro costs ₹499/month and adds HR Contacts and Interview Call AI. Max costs ₹999/month and adds 1-on-1 help.",
  },
  {
    question: "What does AutoApply CV Starter cost and what is included?",
    answer:
      "Starter costs ₹99 for 7 days. It includes unlimited auto apply on LinkedIn, Naukri and Indeed, unlimited recruiter messages, AI answers for new screening questions, the AI assistant and resume tools, a cover letter generator and priority WhatsApp support.",
  },
  {
    question: "What is the difference between Starter and Pro?",
    answer:
      "Starter (₹99 for 7 days) gives unlimited auto apply and recruiter outreach. Pro (₹499/month) includes everything in Starter, plus all HR contacts matching your roles, Interview Call AI and the Upwork Proposal Copilot.",
  },
  {
    question: "Is there a yearly plan?",
    answer:
      "Yes. A yearly plan is paid once for 12 months and costs the same as 10 months, so 2 months are free. Pro yearly is ₹4,990 and Max yearly is ₹9,990.",
  },
  {
    question: "What are Hires on AutoApply CV?",
    answer:
      "Hires are pay-as-you-go credits, mainly for Free users: ₹1 = 1 Hire, with a minimum top-up of ₹49. After your 3 free daily applies, each successful application or recruiter message uses 1 Hire. Starter plans do not need Hires.",
  },
  {
    question: "Am I charged for skipped or failed applications?",
    answer:
      "No. Only a successfully submitted application counts as 1 free daily apply or 1 Hire. Skipped jobs (external apply, already applied, blocked forms) and runs stopped before submitting cost nothing.",
  },
  {
    question: "Does AutoApply CV have plans for recruitment agencies?",
    answer:
      "Yes. Team 50 costs ₹5,000/month, Team 150 costs ₹13,500/month and Team 300 costs ₹24,000/month, and every candidate on the plan gets Team Pro. For 500 or more candidates, write to partners@autoapplycv.in for a custom plan.",
  },
];

export const FEATURES_FAQS: FeatureFaq[] = [
  {
    question: "What features does AutoApply CV have?",
    answer:
      "Auto apply on LinkedIn, Naukri and Indeed from one Chrome extension, a saved screening answer bank, WhatsApp and email recruiter outreach, an AI resume builder with ATS keyword tailoring, and an application tracker. Pro adds HR Contacts and Interview Call AI.",
  },
  {
    question: "Which features are included in the free plan?",
    answer:
      "The Free plan includes 3 auto-applies a day on LinkedIn, Naukri and Indeed, 30 free recruiter messages on signup, saved screening answers, the application tracker and the resume builder. Unlimited auto apply needs Starter at ₹99 for 7 days.",
  },
  {
    question: "Can AutoApply CV message recruiters on WhatsApp?",
    answer:
      "Yes. The extension finds recruiter phone numbers and emails shared in LinkedIn hiring posts and lets you message them on WhatsApp or email. Each message goes from your own WhatsApp Web or Gmail, so replies come to you.",
  },
  {
    question: "What are HR Contacts?",
    answer:
      "HR Contacts is part of Pro (₹499/month): every recruiter contact that matches your target roles, with WhatsApp-checked phone numbers and recruiter emails from public LinkedIn hiring posts. New ones are emailed to you every morning and you can message them free in 1 click.",
  },
  {
    question: "What is Interview Call AI?",
    answer:
      "Interview Call AI is a dashboard page you keep open during an interview or client call. It listens and shows a short answer to each question from your own notes, works with Zoom, Google Meet, Teams or a phone on speaker, and is included in Pro.",
  },
  {
    question: "Does AutoApply CV have an AI resume builder?",
    answer:
      "Yes. The AI resume builder tailors your resume to a job description, adding keywords that applicant tracking systems (ATS) look for, and exports it as a PDF.",
  },
  {
    question: "Does AutoApply CV track my job applications?",
    answer:
      "Yes. Every job the extension handles is logged in the Applications tracker as applied, skipped or failed, with company, title, date and site, for LinkedIn, Naukri and Indeed in one place.",
  },
];

export const HOW_IT_WORKS_FAQS: FeatureFaq[] = [
  {
    question: "How do I start auto applying with AutoApply CV?",
    answer:
      "Sign up free, add your resume and target roles in onboarding, and install the Chrome extension. Set your job filters and screening answers in the dashboard, then open LinkedIn, Naukri or Indeed and press Start in the extension panel.",
  },
  {
    question: "Does AutoApply CV ask for my LinkedIn, Naukri or Indeed password?",
    answer:
      "No. For individual users it never stores or asks for job-site passwords. The extension works in your own browser, where you are already signed in.",
  },
  {
    question: "Which jobs does AutoApply CV apply to?",
    answer:
      "Only jobs that match your dashboard filters: LinkedIn Easy Apply jobs, Naukri jobs with Naukri's own Apply button, and Indeed \"Easily apply\" jobs. Jobs that need an external apply link are skipped.",
  },
  {
    question: "How does AutoApply CV answer screening questions?",
    answer:
      "From the answer bank you save once in the dashboard. When a new question comes up, AI answers it from your resume and saved answers, and you can edit any answer later.",
  },
  {
    question: "Can I stop an auto apply run halfway?",
    answer: "Yes. You can pause or stop a run at any time from the extension panel and review the answers being used.",
  },
  {
    question: "Do skipped or failed applications cost anything?",
    answer:
      "No. Only a successful submission counts as 1 free daily apply or 1 Hire. Skipped jobs and runs stopped before submitting cost nothing.",
  },
  {
    question: "Is auto apply safe for my job site accounts?",
    answer:
      "It runs in your own browser at a human pace, with pauses, and only on jobs that match your filters. Job sites have their own rules, so keep your daily volumes reasonable. No tool can promise that an account will never be restricted.",
  },
];

export const PRODUCT_FAQS: FeatureFaq[] = [
  {
    question: "What is AutoApply CV?",
    answer:
      "A Chrome extension plus a web dashboard that helps you apply to jobs on LinkedIn, Naukri and Indeed, reach recruiters, improve your resume and track applications.",
  },
  {
    question: "Is AutoApply CV a bot that runs on a server?",
    answer:
      "No. The extension works inside your own Chrome on the real job site, signed in as you, at a human pace that you can pause or stop.",
  },
  {
    question: "Can I use AutoApply CV for free?",
    answer:
      "Yes. The Free plan gives 3 auto-applies a day and 30 free recruiter messages on signup. You can top up Hires or upgrade when you need more.",
  },
  {
    question: "What is the difference between Starter and Pro?",
    answer:
      "Starter (₹99 for 7 days) gives unlimited auto apply and outreach, the AI Assistant and AI resume tools. Pro (₹499/month) adds HR Contacts, Interview Call AI and the Upwork Proposal Copilot.",
  },
  {
    question: "How are screening questions answered?",
    answer:
      "From answers you save once in the dashboard. New questions are answered by AI from your resume and saved answers, and you can edit any answer later.",
  },
  {
    question: "Do recruiter messages come from my own account?",
    answer: "Yes. Each WhatsApp message and email is sent from your own WhatsApp Web or Gmail, so recruiters reply to you directly.",
  },
  {
    question: "What does AutoApply CV not do?",
    answer:
      "It does not apply on company career websites, submit Upwork proposals by itself, or get around job-site limits such as Naukri's daily apply limit or Indeed's human checks. It also does not promise interviews or jobs.",
  },
];

export const CHROME_EXTENSION_FAQS: FeatureFaq[] = [
  {
    question: "Is the AutoApply CV Chrome extension free?",
    answer:
      "Yes. It includes 3 free auto-applies a day and full use of the screening answer bank. Each confirmed application on LinkedIn, Naukri or Indeed uses 1 free daily apply or 1 Hire, and Starter (₹99 for 7 days) is unlimited.",
  },
  {
    question: "How do I install and set up the auto apply Chrome extension?",
    answer:
      "Add AutoApply CV to Chrome from the Chrome Web Store and sign in at autoapplycv.in. Set your filters and screening answers in the dashboard, then open LinkedIn, Naukri or Indeed and press Start in the extension panel.",
  },
  {
    question: "Does the auto apply extension read my passwords?",
    answer:
      "No. It does not ask for or store your LinkedIn, Naukri or Indeed passwords. It works with job listings and application forms in your own Chrome, where you are already signed in.",
  },
  {
    question: "Do I need to keep Chrome open while it applies?",
    answer:
      "Yes. The extension works inside your browser on the real job site, so the browser and the job site tab need to stay open during a run.",
  },
  {
    question: "Can I stop the extension in the middle of a run?",
    answer:
      "Yes. Pause or stop at any time from the panel. A job stopped before submission does not use a free apply or a Hire.",
  },
  {
    question: "What happens with a screening question the extension has never seen?",
    answer:
      "AI answers it from your resume and saved answers, and the answer is saved so you can check or change it in the dashboard. On Naukri, if it cannot answer, it asks you in the sidebar.",
  },
  {
    question: "Can I use the extension for LinkedIn only?",
    answer:
      "Yes. It runs on whichever job site you open, so you can use only LinkedIn, only Naukri, only Indeed, or all three.",
  },
];

// /help-center troubleshooting questions, answered from the guides on that page.
export const HELP_CENTER_FAQS: FeatureFaq[] = [
  {
    question: "Why was a job skipped instead of applied?",
    answer:
      "A skip is not an error, and it is never charged. Jobs are skipped when they use an external apply on the company website, when you already applied, when they don't match your filters, when a form field is rejected or a required qualification isn't met, or when you stop the run before submitting. The reason is shown in the Applications tracker.",
  },
  {
    question: "LinkedIn shows a red error on a field. What should I do?",
    answer:
      "LinkedIn rejected one of your answers, so the run pauses. Correct that answer from the pending questions in your dashboard (and check your resume matches it), then run again.",
  },
  {
    question: "Indeed shows a \"verify you're human\" check. What happens?",
    answer:
      "The run pauses. Complete the check yourself in the Indeed tab and the run continues.",
  },
  {
    question: "Naukri's chatbot asked a question the extension can't answer. What now?",
    answer:
      "If the recruiter chatbot asks something that isn't in your answer bank, the sidebar asks you. Your answer is saved and reused next time.",
  },
  {
    question: "The dashboard doesn't detect my extension, or a run is stuck on the same page. How do I fix it?",
    answer:
      "Install AutoApply CV from the Chrome Web Store, pin it, and open your dashboard, which shows whether the extension is installed. Use the latest version (restarting Chrome picks up updates) and reset the run if it keeps repeating pages. Use Google Chrome, as the Microsoft Edge listing is still pending.",
  },
  {
    question: "What should I send support when something goes wrong?",
    answer:
      "Email help@autoapplycv.in (or billing@autoapplycv.in for payments) with your account email, the job site and job link, your extension and Chrome versions, what you expected and what happened, a screenshot, and the date and time of the run. Never include passwords or one-time login codes.",
  },
];

export function faqPageJsonLd(faqs: FeatureFaq[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function faqBullets(faqs: FeatureFaq[]): string[] {
  return faqs.map((faq) => `${faq.question} ${faq.answer}`);
}
