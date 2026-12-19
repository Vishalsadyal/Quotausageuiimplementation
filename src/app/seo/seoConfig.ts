export type SeoEntry = {
  title: string;
  description: string;
  index: boolean;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
};

import { STATIC_BLOG_POSTS_BY_SLUG } from "src/content/blogPosts";
import { publishedStoreUrls } from "src/lib/extension-store";
import { SOCIAL_PROFILE_URLS } from "src/lib/social";
import {
  CHROME_EXTENSION_FAQS,
  FEATURES_FAQS,
  HOME_FAQS,
  HELP_CENTER_FAQS,
  HOW_IT_WORKS_FAQS,
  HR_CONTACTS_FAQS,
  INDEED_FAQS,
  INTERVIEW_CALL_AI_FAQS,
  NAUKRI_FAQS,
  PRICING_FAQS,
  PRODUCT_FAQS,
  faqPageJsonLd,
} from "src/app/seo/featureFaqs";
import { FAQ_PAGE_FAQS } from "src/app/seo/faqPageFaqs";

export const DEFAULT_SEO: SeoEntry = {
  title: "AutoApply Free | LinkedIn, Naukri & Indeed Auto Apply Bot",
  description:
    "AutoApply free with AutoApply CV: AI auto apply for LinkedIn, Naukri and Indeed jobs, plus an AI resume builder and job application tracker.",
  index: true,
};

// Google shows about 60 characters of a title. A long title keeps its words instead of the brand suffix.
export function withBrand(title: string) {
  const full = `${title} | AutoApply CV`;
  return full.length <= 60 ? full : title;
}

export function normalizeCanonicalBaseUrl(value?: string) {
  const fallback = "https://www.autoapplycv.in";
  const raw = value?.trim();
  if (!raw) return fallback;

  try {
    const url = new URL(raw);
    if (url.hostname === "autoapplycv.in") {
      url.hostname = "www.autoapplycv.in";
    }
    return url.toString().replace(/\/+$/, "");
  } catch {
    return fallback;
  }
}

export const SEO_BY_PATH: Record<string, SeoEntry> = {
  "/": {
    // GSC Oct 2026: position 6-7 for "autoapply", "auto apply", "auto cv", "auto apply bot" but ~1% CTR.
    // Title now carries the brand ("AutoApply CV") and "bot"; platforms moved to the description.
    title: "AutoApply Free: AI Auto Apply Bot for Jobs | AutoApply CV",
    description:
      "Free AI auto apply bot for LinkedIn Easy Apply, Naukri & Indeed. Add your resume once and the Chrome extension fills each application for you. Start free.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV",
        url: "https://www.autoapplycv.in",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web, Chrome",
        description:
          "Free AI auto apply tool and Chrome extension for LinkedIn Easy Apply, Naukri and Indeed jobs, with resume optimization and job application tracking.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "AutoApply CV",
        alternateName: "AutoApplyCV",
        url: "https://www.autoapplycv.in",
        logo: "https://www.autoapplycv.in/apple-touch-icon.png",
        // Official profiles only. Add LinkedIn / X / YouTube company pages to src/lib/social.ts once they exist.
        sameAs: [...SOCIAL_PROFILE_URLS, ...publishedStoreUrls()],
      },
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "AutoApply CV",
        alternateName: "AutoApplyCV",
        url: "https://www.autoapplycv.in",
      },
      faqPageJsonLd(HOME_FAQS),
    ],
  },
  "/features": {
    title: "Auto Apply, AI Resume & Job Tracker Features | AutoApply CV",
    description:
      "Auto apply on LinkedIn, Naukri and Indeed, AI resume tailoring, Interview Call AI, daily HR WhatsApp contacts and an application tracker.",
    index: true,
    structuredData: [faqPageJsonLd(FEATURES_FAQS)],
  },
  "/product": {
    title: "AutoApply CV Product: Auto Apply Extension + Job Dashboard",
    description:
      "One Chrome extension auto applies on LinkedIn, Naukri and Indeed; the dashboard holds your filters, saved answers, AI resume tools and application tracker.",
    index: true,
    structuredData: [faqPageJsonLd(PRODUCT_FAQS)],
  },
  "/how-it-works": {
    title: "How AutoApply CV Auto Apply Works | AutoApply CV",
    description:
      "See how to set up AutoApply CV with page-ready submission checks, dashboard answer sync, ATS resume optimization, and pipeline tracking.",
    index: true,
    structuredData: [faqPageJsonLd(HOW_IT_WORKS_FAQS)],
  },
  "/pricing": {
    // GSC Dec 2026: "auto apply jobs tool price in india" landed on /press-kit (pos 6); say "price in India" here.
    title: "Auto Apply Tool Price in India: Free, ₹99, Pro & Max | AutoApply CV",
    description:
      "Free: 3 auto-applies a day on LinkedIn, Naukri and Indeed. Starter ₹99 for 7 days is unlimited. Pro ₹499/month adds HR contacts and Interview Call AI.",
    index: true,
    // Prices must match src/lib/billing.ts (Starter is charged in INR via Razorpay).
    structuredData: [{
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "AutoApply CV",
      url: "https://www.autoapplycv.in/pricing",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Chrome",
      offers: [
        {
          "@type": "Offer",
          name: "Free",
          description: "3 auto-apply actions per day, application tracker and resume builder.",
          price: "0",
          priceCurrency: "INR",
          url: "https://www.autoapplycv.in/pricing",
        },
        {
          "@type": "Offer",
          name: "Starter",
          description: "7 days of unlimited auto-apply on LinkedIn, Naukri and Indeed. One-time payment.",
          price: "99",
          priceCurrency: "INR",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: "99",
            priceCurrency: "INR",
            referenceQuantity: { "@type": "QuantitativeValue", value: 7, unitCode: "DAY" },
          },
          url: "https://www.autoapplycv.in/pricing",
        },
        {
          "@type": "Offer",
          name: "Pro",
          description: "Everything in Starter, plus all HR contacts matching your roles and Interview Call AI, billed monthly.",
          price: "499",
          priceCurrency: "INR",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: "499",
            priceCurrency: "INR",
            unitText: "MONTH",
          },
          url: "https://www.autoapplycv.in/pricing",
        },
        {
          "@type": "Offer",
          name: "Max",
          description: "Everything in Pro, plus a monthly resume review, a monthly mock interview and WhatsApp help from a mentor, billed monthly.",
          price: "999",
          priceCurrency: "INR",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: "999",
            priceCurrency: "INR",
            unitText: "MONTH",
          },
          url: "https://www.autoapplycv.in/pricing",
        },
      ],
    }, faqPageJsonLd(PRICING_FAQS)],
  },
  "/recruitment-agency": {
    title: "Recruitment & Job Search Assistance Agency | AutoApply CV",
    description:
      "Recruitment and candidate assistance agency connecting professionals with verified corporate recruiters via WhatsApp and direct email outreach.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "EmploymentAgency",
        name: "AutoApplyCV Recruitment Agency",
        url: "https://www.autoapplycv.in/recruitment-agency",
        description:
          "Professional recruitment & candidate job-search assistance agency connecting ambitious job seekers with verified recruiters across India.",
        telephone: "+919805559015",
        email: "support@autoapplycv.in",
        priceRange: "₹500 - ₹2000",
        address: {
          "@type": "PostalAddress",
          addressCountry: "IN",
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "What is AutoApplyCV Recruitment Agency?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "AutoApplyCV is a professional recruitment & candidate job-search assistance agency connecting candidates directly with verified HR decision-makers via multi-channel outreach.",
            },
          },
          {
            "@type": "Question",
            name: "How can candidates submit their profile on WhatsApp?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Candidates can send their updated resume, target job roles, total years of experience, preferred locations, and CTC details directly to our official WhatsApp desks at +91 98055 59015 or +91 78149 58809.",
            },
          },
          {
            "@type": "Question",
            name: "What are the service pricing packages?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "AutoApplyCV offers transparent one-time plans: ₹499 for Job Search Access and ₹2,000 for Full-Service Premium Job Outreach, with zero salary commission cuts.",
            },
          },
        ],
      },
    ],
  },
  "/auto-apply": {
    // SEO 2026-12-09: the one page for "auto apply" / "auto apply jobs" / "automatically apply to jobs"
    // (/auto-apply-jobs redirects here, next.config.mjs).
    title: "Auto Apply Jobs Free: Automatically Apply to Jobs | AutoApply CV",
    description:
      "Auto apply to jobs free on LinkedIn Easy Apply, Naukri and Indeed. AI fills each form from your saved answers, skips bad fits and tracks every application.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: "Free auto apply tool for LinkedIn, Naukri and Indeed, with resume optimization and application tracking.",
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "Is AutoApply CV free?",
            acceptedAnswer: { "@type": "Answer", text: "AutoApply CV is free to start and includes a daily cap for applications." },
          },
          {
            "@type": "Question",
            name: "What is auto apply?",
            acceptedAnswer: { "@type": "Answer", text: "Auto apply is a workflow that uses automation to submit job applications faster while maintaining quality controls." },
          },
        ],
      },
    ],
  },
  "/auto-apply-linkedin": {
    // GSC Oct 2026: "linkedin apply bot" / "linked apply bot" rank ~7.5 here with almost no clicks.
    title: "LinkedIn Apply Bot: Free Easy Apply Bot | AutoApply CV",
    description:
      "Free LinkedIn apply bot for Easy Apply jobs. Fills screening questions from your saved answers, skips jobs you don't fit and tracks every application.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV - LinkedIn Auto Apply Bot",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Chrome Browser Extension, Web",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "INR",
        },
        description:
          "Free LinkedIn auto apply bot and Easy Apply copilot for software engineers and professionals.",
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "Is there a free LinkedIn auto apply bot?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. AutoApply CV provides a free LinkedIn auto apply bot and Chrome extension copilot that automates Easy Apply submissions with safety pacing and answer bank sync.",
            },
          },
          {
            "@type": "Question",
            name: "How does the LinkedIn auto apply bot work?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "The AutoApply CV extension sits alongside your LinkedIn job search, identifies Easy Apply jobs matching your criteria, automatically fills screening questions from your saved answers, and tracks applied roles in your dashboard.",
            },
          },
          {
            "@type": "Question",
            name: "Will LinkedIn ban my account for using an auto apply bot?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "AutoApply CV is engineered with human-in-the-loop safety controls, realistic delays, duplicate prevention, and pause/resume capabilities so you remain completely in control of your LinkedIn account.",
            },
          },
          {
            "@type": "Question",
            name: "Can I track my LinkedIn auto apply job applications?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. Every application submitted by the LinkedIn auto apply bot is logged with status (applied, skipped, failed), role details, company name, and timestamps in your AutoApply CV dashboard.",
            },
          },
        ],
      },
    ],
  },
  "/auto-apply-jobs": {
    title: "Auto Apply Jobs Free: AI Auto Apply for Jobs | AutoApply CV",
    description:
      "Auto apply to jobs free on LinkedIn Easy Apply, Naukri and Indeed. AI fills each form from your saved answers, skips bad fits and tracks every application.",
    index: true,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How can I auto apply to jobs for free?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "You can sign up on AutoApply CV for free, configure your job preferences and screening answers, and use the automated copilot to apply to matched jobs.",
          },
        },
        {
          "@type": "Question",
          name: "Which platforms does AutoApply CV support for auto applying?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "AutoApply CV supports LinkedIn Easy Apply, Naukri and Indeed jobs, with form filling from your answer bank and outcome tracking.",
          },
        },
      ],
    },
  },
  "/auto-apply-chrome-extension": {
    // GSC Dec 2026: "naukri chrome extension" ranks ~3 here with no clicks; Naukri was missing from the title.
    title: "Free Auto Apply Chrome Extension: LinkedIn, Naukri, Indeed",
    description:
      "Free auto apply Chrome extension for LinkedIn Easy Apply, Naukri and Indeed. Fills screening forms from your answers, skips duplicates. 3 free applies a day.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV Chrome Extension",
        applicationCategory: "BrowserExtension",
        operatingSystem: "Google Chrome",
        description: "Auto apply Chrome extension for LinkedIn Easy Apply, Naukri and Indeed jobs.",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "INR",
        },
      },
      faqPageJsonLd(CHROME_EXTENSION_FAQS),
    ],
  },
  "/naukri-auto-apply": {
    // GSC Dec 2026: 781 impressions at ~8 but 2.7% CTR; queries include "naukri bot", "naukri auto apply bot",
    // "naukri extension" and "how to enable auto apply in naukri (pro)".
    // GSC 19 Dec 2026: for "naukri auto apply" the home page ranks 16 and this page 41.
    title: "Naukri Auto Apply: Free Naukri Bot & Chrome Extension | AutoApply CV",
    description:
      "How to enable auto apply in Naukri without Naukri Pro: the free Chrome extension applies to matching jobs, answers the recruiter chatbot and tracks each one.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV - Naukri Auto Apply",
        url: "https://www.autoapplycv.in/naukri-auto-apply",
        applicationCategory: "BrowserExtension",
        operatingSystem: "Google Chrome",
        description:
          "Chrome extension that auto applies to matching Naukri jobs with Naukri's own Apply button and answers recruiter chatbot questions from your answer bank or AI.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      },
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: "How to auto apply to Naukri jobs",
        step: [
          { "@type": "HowToStep", name: "Install the extension", text: "Install the AutoApply CV Chrome extension, sign in, and log in to Naukri in the same browser." },
          { "@type": "HowToStep", name: "Set your filters", text: "Choose job titles, skills, exclude words, blacklisted companies, experience, location, work mode, date posted and salary in the dashboard." },
          { "@type": "HowToStep", name: "Fill your answer bank", text: "Save answers to common recruiter questions such as notice period and expected CTC." },
          { "@type": "HowToStep", name: "Start from the sidebar", text: "Open naukri.com and press start in the AutoApply CV sidebar. It applies to matching jobs and answers the recruiter chatbot." },
          { "@type": "HowToStep", name: "Track applications", text: "Confirmed applications appear in the Applications tracker on your dashboard." },
        ],
      },
      faqPageJsonLd(NAUKRI_FAQS),
    ],
  },
  "/indeed-auto-apply": {
    title: "Indeed Auto Apply Bot for Easily Apply Jobs | AutoApply CV",
    description:
      "Auto apply to Indeed \"Easily apply\" jobs in India. The free AutoApply CV extension fills screening questions, skips poor matches and tracks each one.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV - Indeed Auto Apply",
        url: "https://www.autoapplycv.in/indeed-auto-apply",
        applicationCategory: "BrowserExtension",
        operatingSystem: "Google Chrome",
        description:
          "Chrome extension that auto applies to Indeed \"Easily apply\" jobs, filling screening questions from your answer bank or AI at a human pace.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      },
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: "How to auto apply to Indeed jobs",
        step: [
          { "@type": "HowToStep", name: "Install the extension", text: "Install the AutoApply CV Chrome extension, sign in, and log in to Indeed in the same browser." },
          { "@type": "HowToStep", name: "Set your Indeed search", text: "Choose job titles, location and radius, date posted, Remote or Hybrid, job type, experience, skills, exclude words and blacklist." },
          { "@type": "HowToStep", name: "Save screening answers", text: "Add answers to common employer questions in your answer bank." },
          { "@type": "HowToStep", name: "Start from the sidebar", text: "Open Indeed and press start. The extension applies to \"Easily apply\" jobs in the same tab, 20 to 45 seconds apart." },
          { "@type": "HowToStep", name: "Track applications", text: "Confirmed applications appear in the Applications tracker on your dashboard." },
        ],
      },
      faqPageJsonLd(INDEED_FAQS),
    ],
  },
  "/interview-call-ai": {
    title: "Interview Call AI: Live AI Interview Copilot | AutoApply CV",
    description:
      "AI interview assistant that listens to your call and shows short answers from your own notes. Works with Zoom, Meet, Teams or phone, in English or Hindi.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "AutoApply CV - Interview Call AI",
        url: "https://www.autoapplycv.in/interview-call-ai",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description:
          "Live interview copilot that listens during an interview or client call and shows a short answer to each question from your own notes. English, Hindi and Hinglish.",
        offers: {
          "@type": "Offer",
          name: "Pro",
          price: "499",
          priceCurrency: "INR",
          priceSpecification: { "@type": "UnitPriceSpecification", price: "499", priceCurrency: "INR", unitText: "MONTH" },
          url: "https://www.autoapplycv.in/pricing",
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: "How to use Interview Call AI during an interview",
        step: [
          { "@type": "HowToStep", name: "Add your notes", text: "Open Interview Call AI in your dashboard and add your resume highlights, projects and prepared answers." },
          { "@type": "HowToStep", name: "Join your call", text: "Join the interview in Zoom, Google Meet, Microsoft Teams, or on your phone with the speaker on." },
          { "@type": "HowToStep", name: "Start listening", text: "Start listening and keep the Interview Call AI page open next to your call." },
          { "@type": "HowToStep", name: "Read the answer", text: "When the other person stops talking, read the short answer shown from your notes and reply in your own words." },
        ],
      },
      faqPageJsonLd(INTERVIEW_CALL_AI_FAQS),
    ],
  },
  "/hr-whatsapp-contacts": {
    title: "HR WhatsApp Numbers & Recruiter Contacts | AutoApply CV",
    description:
      "Every recruiter contact for your roles in India: WhatsApp-checked HR numbers and emails from LinkedIn hiring posts. Pro ₹499/month.",
    index: true,
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "Service",
        name: "AutoApply CV HR Contacts",
        url: "https://www.autoapplycv.in/hr-whatsapp-contacts",
        serviceType: "Recruiter contact list for job seekers",
        areaServed: { "@type": "Country", name: "India" },
        provider: { "@type": "Organization", name: "AutoApply CV", url: "https://www.autoapplycv.in" },
        description:
          "The full list of recruiter contacts matching your target roles, with WhatsApp-checked phone numbers and recruiter emails shared publicly in LinkedIn hiring posts. New ones are emailed every morning.",
        offers: {
          "@type": "Offer",
          name: "Pro",
          price: "499",
          priceCurrency: "INR",
          priceSpecification: { "@type": "UnitPriceSpecification", price: "499", priceCurrency: "INR", unitText: "MONTH" },
          url: "https://www.autoapplycv.in/pricing",
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: "How to get HR WhatsApp contacts for your job search",
        step: [
          { "@type": "HowToStep", name: "Choose Pro", text: "Sign up, choose Pro and add your target job roles to your profile." },
          { "@type": "HowToStep", name: "See your matching contacts", text: "See every recruiter contact matching your roles in your dashboard, with new ones emailed every morning." },
          { "@type": "HowToStep", name: "Message recruiters", text: "Message each recruiter on WhatsApp or email in one click, free." },
        ],
      },
      faqPageJsonLd(HR_CONTACTS_FAQS),
    ],
  },
  "/about": {
    title: "About AutoApply CV: AI Auto Apply for Indian Job Seekers",
    description:
      "AutoApply CV builds a Chrome extension and dashboard that auto apply to LinkedIn, Naukri and Indeed jobs for you, with honest billing and you in control.",
    index: true,
  },
  "/faq": {
    title: "Auto Apply FAQ | AutoApply CV",
    description:
      "Get answers about LinkedIn easy apply bot behavior, auto apply limits, AI resume builder features, and job search automation setup.",
    index: true,
    // Same list the page renders (src/app/seo/faqPageFaqs.ts), so markup = visible content.
    structuredData: faqPageJsonLd(FAQ_PAGE_FAQS),
  },
  "/roadmap": {
    title: "Product Roadmap: New Auto Apply Features | AutoApply CV",
    description:
      "See what AutoApply CV is building next and what just shipped: Naukri and Indeed auto apply, HR Contacts, Interview Call AI and smarter LinkedIn runs.",
    index: true,
  },
  "/careers": {
    title: "Careers at AutoApply CV: Engineering and Growth Roles",
    // Not in search: it was shown for "auto apply jobs" in place of the product pages (GSC 2026-12).
    description:
      "Build job search automation for India at AutoApply CV. Open roles: frontend engineer (React + TypeScript), automation engineer and product growth analyst.",
    index: false,
  },
  "/contact": {
    title: "Contact AutoApply CV: Support, Billing and Partnerships",
    description:
      "Contact AutoApply CV: help@autoapplycv.in for auto apply and extension help, billing@autoapplycv.in for payments. Replies in under 24 hours on business days.",
    index: true,
  },
  "/press-kit": {
    title: "Press Kit: AutoApply CV Brand Assets and Product Facts",
    description:
      "AutoApply CV press kit: company boilerplate, product facts, pricing and brand assets for writing about our LinkedIn, Naukri and Indeed auto apply tool.",
    index: true,
  },
  "/help-center": {
    title: "Help Center: Auto Apply Setup & Fixes | AutoApply CV",
    description:
      "Set up the AutoApply CV Chrome extension, sync your dashboard settings and fix common LinkedIn, Naukri and Indeed auto apply problems, step by step.",
    index: true,
    structuredData: [faqPageJsonLd(HELP_CENTER_FAQS)],
  },
  "/community": {
    title: "Job Seeker Community & Playbooks | AutoApply CV",
    description:
      "Swap job search tips with other AutoApply CV users: target titles and filters, ATS keywords that worked, screening answer templates and auto apply habits.",
    index: true,
  },
  "/privacy-policy": {
    title: "Privacy Policy | AutoApply CV",
    description:
      "How AutoApply CV collects, uses and protects your data: resumes, AI processing, HR Contacts, Razorpay payments, cookies, security and account deletion.",
    index: true,
  },
  "/terms-of-service": {
    title: "Terms of Service | AutoApply CV",
    description:
      "The terms for using AutoApply CV: your account, auto apply on LinkedIn, Naukri and Indeed, Free and Starter plans, Hires credits and billing through Razorpay.",
    index: true,
  },
  "/refund-policy": {
    title: "Refund & Cancellation Policy | AutoApply CV",
    description:
      "When AutoApply CV refunds a payment, how to cancel a subscription and keep access until it ends, and how to ask for a refund with your Razorpay payment ID.",
    index: true,
  },
  "/shipping-policy": {
    title: "Shipping & Delivery Policy | AutoApply CV",
    description:
      "AutoApply CV is an online service: nothing is shipped and there are no shipping charges. Plans and Hires are added to your account after payment.",
    index: true,
  },
  "/disclaimer": {
    title: "Disclaimer | AutoApply CV",
    description:
      "What AutoApply CV can and can't promise: job results, other job sites and their rules, AI-written resumes and answers, and recruiter contacts.",
    index: true,
  },
  "/cookie-policy": {
    title: "Cookie Policy | AutoApply CV",
    description:
      "How AutoApply CV uses cookies and browser storage to keep you signed in and remember preferences, and how to give or change consent for analytics cookies.",
    index: true,
  },
  "/blog": {
    title: "Job Search Automation Blog | AutoApply CV",
    description:
      "Practical guides on LinkedIn Easy Apply, Naukri and Indeed auto apply, ATS-friendly resumes, AI job search tools and tracking every job application.",
    index: true,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: "AutoApply CV Blog",
      description: "Guides about AI job search automation and LinkedIn auto apply workflows.",
    },
  },
  "/login": {
    title: "Login | AutoApply CV",
    description: "Login to your AutoApply CV account.",
    index: false,
  },
  "/signup": {
    title: "Sign Up Free | AutoApply CV",
    description: "Create your free AutoApply CV account and start auto applying to LinkedIn Easy Apply, Naukri and Indeed jobs.",
    // Sign-up form has no content worth ranking; keep it out of the index (and out of app/sitemap.ts).
    index: false,
  },
  "/forgot-password": {
    title: "Reset Password | AutoApply CV",
    description: "Reset your AutoApply CV account password.",
    index: false,
  },
  "/admin/login": {
    title: "Admin Login | AutoApply CV",
    description: "Admin access portal for AutoApply CV platform operations.",
    index: false,
  },
  "/remove-my-contact": {
    title: "Remove My Contact Details | AutoApply CV",
    description:
      "Recruiters: remove your phone number or email from AutoApply CV's HR Contacts, collected from public LinkedIn hiring posts, and block it from being re-added.",
    index: true,
  },
  "/thank-you": {
    title: "Thank You | AutoApply CV",
    description: "Thanks for joining AutoApply CV. Next: check your email, complete your profile and start auto applying.",
    index: false,
  },
  "/extension-design": {
    title: "Extension Design | AutoApply CV",
    description: "Internal design preview for the AutoApply CV Chrome extension.",
    index: false,
  },
};

export function resolveSeo(pathname: string): SeoEntry {
  if (pathname === "/blog") {
    return {
      title: "Free Auto Apply Blog | AutoApply CV",
      description:
        "Free auto apply guides, LinkedIn workflows, resume optimization, and job tracking tactics to get more interviews.",
      index: true,
      structuredData: {
        "@context": "https://schema.org",
        "@type": "Blog",
        name: "AutoApply CV Blog",
        description: "Free auto apply guides and job search automation content.",
      },
    };
  }

  if (pathname.startsWith("/blog/")) {
    const slug = pathname.replace("/blog/", "").trim().toLowerCase();
    const post = STATIC_BLOG_POSTS_BY_SLUG[slug];
    if (post) {
      return {
        title: withBrand(post.title),
        description: post.excerpt,
        index: true,
        structuredData: {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: post.title,
          description: post.excerpt,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt ?? post.publishedAt,
          image: `https://www.autoapplycv.in${post.coverImage}`,
          mainEntityOfPage: `https://www.autoapplycv.in/blog/${post.slug}`,
          author: { "@type": "Organization", name: "AutoApply CV" },
          publisher: { "@type": "Organization", name: "AutoApply CV" },
        },
      };
    }
  }

  const base =
    SEO_BY_PATH[pathname] ||
    (pathname.startsWith("/dashboard") || pathname.startsWith("/admin") || pathname === "/team" || pathname.startsWith("/team/")
      ? {
          title: "AutoApply CV Dashboard",
          description: "Private dashboard area.",
          index: false,
        }
      : DEFAULT_SEO);

  return base;
}

// Shared social preview image, generated by app/og-image.png/route.tsx.
export const OG_IMAGE = {
  url: "https://www.autoapplycv.in/og-image.png",
  width: 1200,
  height: 630,
  alt: "AutoApply CV - Free Auto Apply Bot for LinkedIn, Naukri & Indeed",
};

export function canonicalForPath(pathname: string, baseUrl = "https://www.autoapplycv.in") {
  const normalizedBase = normalizeCanonicalBaseUrl(baseUrl);
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${normalizedBase}${path === "/" ? "" : path}`;
}
