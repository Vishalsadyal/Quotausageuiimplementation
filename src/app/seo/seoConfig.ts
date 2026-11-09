export type SeoEntry = {
  title: string;
  description: string;
  index: boolean;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
};

import { STATIC_BLOG_POSTS_BY_SLUG } from "src/content/blogPosts";
import { publishedStoreUrls } from "src/lib/extension-store";
import {
  HR_CONTACTS_FAQS,
  INDEED_FAQS,
  INTERVIEW_CALL_AI_FAQS,
  NAUKRI_FAQS,
  faqPageJsonLd,
} from "src/app/seo/featureFaqs";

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
        // Official profiles only. Add LinkedIn / X / YouTube company pages here once they exist.
        sameAs: publishedStoreUrls(),
      },
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "AutoApply CV",
        alternateName: "AutoApplyCV",
        url: "https://www.autoapplycv.in",
      },
    ],
  },
  "/features": {
    title: "Auto Apply, AI Resume & Job Tracker Features | AutoApply CV",
    description:
      "Auto apply on LinkedIn, Naukri and Indeed, AI resume tailoring, Interview Call AI, daily HR WhatsApp contacts and an application tracker.",
    index: true,
  },
  "/product": {
    title: "Product Overview | AutoApply CV",
    description:
      "See the complete AutoApply CV platform: LinkedIn automation workflows, AI resume optimization, and application tracking.",
    index: true,
  },
  "/how-it-works": {
    title: "How AutoApply CV Auto Apply Works | AutoApply CV",
    description:
      "See how to set up AutoApply CV with page-ready submission checks, dashboard answer sync, ATS resume optimization, and pipeline tracking.",
    index: true,
  },
  "/pricing": {
    title: "Pricing: Free, Pro & Pro Connect Plans | AutoApply CV",
    description:
      "Free: 3 auto-applies a day on LinkedIn, Naukri and Indeed. Pro ₹99/month is unlimited. Pro Connect ₹499/month adds HR contacts and Interview Call AI.",
    index: true,
    // Prices must match src/lib/billing.ts (Pro is charged in INR via Razorpay).
    structuredData: {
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
          name: "Pro",
          description: "Unlimited auto-apply on LinkedIn, Naukri and Indeed, billed monthly.",
          price: "99",
          priceCurrency: "INR",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: "99",
            priceCurrency: "INR",
            unitText: "MONTH",
          },
          url: "https://www.autoapplycv.in/pricing",
        },
        {
          "@type": "Offer",
          name: "Pro Connect",
          description: "Everything in Pro, plus 20 matched HR contacts a day and Interview Call AI, billed monthly.",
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
      ],
    },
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
    title: "Auto Apply for Jobs - Free AI Auto Apply Tool | AutoApply CV",
    description:
      "Free auto apply tool for LinkedIn, Naukri and Indeed jobs, with reusable answers, quality checks and tracking, so no application is wasted.",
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
    title: "Free Auto Apply Chrome Extension | AutoApply CV",
    description:
      "Free auto apply Chrome extension for LinkedIn Easy Apply, Naukri and Indeed. Fills screening forms from your answers and skips duplicate applications.",
    index: true,
    structuredData: {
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
  },
  "/naukri-auto-apply": {
    title: "Naukri Auto Apply Extension (Free) | AutoApply CV",
    description:
      "Naukri auto apply with the free AutoApply CV Chrome extension: applies to matching Naukri jobs, answers the recruiter chatbot and tracks every application.",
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
          name: "Pro Connect",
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
      "Get 20 recruiter contacts a day in India: WhatsApp-checked HR numbers and emails from LinkedIn hiring posts, matched to your roles. Pro Connect ₹499/month.",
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
          "20 new recruiter contacts a day, with WhatsApp-checked phone numbers and recruiter emails shared publicly in LinkedIn hiring posts, matched to your target roles and emailed every morning.",
        offers: {
          "@type": "Offer",
          name: "Pro Connect",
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
          { "@type": "HowToStep", name: "Choose Pro Connect", text: "Sign up, choose Pro Connect and add your target job roles to your profile." },
          { "@type": "HowToStep", name: "Receive daily contacts", text: "Get 20 new matched recruiter contacts every morning by email and in your dashboard." },
          { "@type": "HowToStep", name: "Message recruiters", text: "Message each recruiter on WhatsApp or email in one click, free." },
        ],
      },
      faqPageJsonLd(HR_CONTACTS_FAQS),
    ],
  },
  "/about": {
    title: "About | AutoApply CV",
    description: "Learn about the AutoApply CV mission to help job seekers land better opportunities faster.",
    index: true,
  },
  "/faq": {
    title: "Auto Apply FAQ | AutoApply CV",
    description:
      "Get answers about LinkedIn easy apply bot behavior, auto apply limits, AI resume builder features, and job search automation setup.",
    index: true,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Is AutoApply CV a LinkedIn auto apply bot?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "AutoApply CV includes LinkedIn easy apply automation with controls to keep users in charge of their applications.",
          },
        },
        {
          "@type": "Question",
          name: "Do you include a job application tracker?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. AutoApply CV includes a job application tracker for organizing roles, stages, notes, and interview status.",
          },
        },
        {
          "@type": "Question",
          name: "Can I use AutoApply CV as an AI resume builder?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. AutoApply CV helps tailor resume content to job descriptions and improve ATS keyword alignment.",
          },
        },
      ],
    },
  },
  "/roadmap": {
    title: "Roadmap | AutoApply CV",
    description: "Track upcoming AutoApply CV improvements across run reliability, automation quality, and reporting.",
    index: true,
  },
  "/careers": {
    title: "Careers | AutoApply CV",
    description: "Explore open roles and help build reliable job search automation workflows for modern candidates.",
    index: true,
  },
  "/contact": {
    title: "Contact | AutoApply CV",
    description: "Reach AutoApply CV support for product, billing, and automation troubleshooting questions.",
    index: true,
  },
  "/press-kit": {
    title: "Press Kit | AutoApply CV",
    description: "Press resources, company summary, and media contact details for AutoApply CV.",
    index: true,
  },
  "/help-center": {
    title: "Help Center | AutoApply CV",
    description: "Guides for setup, extension sync, and troubleshooting LinkedIn automation workflows.",
    index: true,
  },
  "/community": {
    title: "Community | AutoApply CV",
    description: "Join the AutoApply CV community to share workflow strategies and improve application quality.",
    index: true,
  },
  "/privacy-policy": {
    title: "Privacy Policy | AutoApply CV",
    description: "Read how AutoApply CV collects, uses, and protects user data.",
    index: true,
  },
  "/terms-of-service": {
    title: "Terms of Service | AutoApply CV",
    description: "Review the terms governing use of AutoApply CV services.",
    index: true,
  },
  "/cookie-policy": {
    title: "Cookie Policy | AutoApply CV",
    description: "See how cookies and browser storage are used across AutoApply CV.",
    index: true,
  },
  "/blog": {
    title: "Job Search Automation Blog | AutoApply CV",
    description:
      "Read guides on LinkedIn auto apply, AI resume builder strategy, ATS optimization, and job application tracking.",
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
    index: true,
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
      "Recruiters and HR professionals: remove your phone number or email from AutoApply CV's recruiter contacts. Takes under a minute.",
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
