import MarketingInfoPage from "../components/marketing/MarketingInfoPage";
import FeatureLinks from "../components/marketing/FeatureLinks";
import { HR_CONTACTS_FAQS, faqBullets, type FeatureFaq } from "../seo/featureFaqs";

// Extra questions shown on the page only. The FAQPage JSON-LD still uses HR_CONTACTS_FAQS.
const MORE_HR_FAQS: FeatureFaq[] = [
  {
    question: "How are contacts matched to me?",
    answer:
      "By the target job roles in your AutoApply CV profile. Keep those roles accurate and specific, such as \"Java Developer\" or \"HR Executive\", so the hiring posts we match are close to what you want.",
  },
  {
    question: "Where can I see my contacts?",
    answer:
      "In two places: the morning email, and the HR Contacts page in your dashboard. You can message recruiters from the dashboard in one click.",
  },
  {
    question: "Will every recruiter reply to me?",
    answer:
      "No. Recruiters get many messages and hire for their own openings. A short, relevant message gives you a better chance, but no one can promise replies, interviews or a job.",
  },
  {
    question: "Are these numbers private data?",
    answer:
      "No. They come from public LinkedIn hiring posts where recruiters shared their number or email so candidates could contact them. Any recruiter can ask for their details to be removed at /remove-my-contact.",
  },
  {
    question: "Can I get HR Contacts on the Pro plan?",
    answer:
      "No. HR Contacts is only on Pro Connect (₹499/month). Pro (₹99/month) has unlimited auto apply and recruiter outreach from public hiring posts, but not the full list of matching HR contacts.",
  },
];

export default function HrWhatsappContacts() {
  return (
    <>
      <MarketingInfoPage
        eyebrow="HR Contacts · Pro Connect"
        title="Direct HR WhatsApp Numbers for Your Job Search"
        description="Get every recruiter contact that matches the roles you want: WhatsApp-checked HR numbers and recruiter emails that recruiters shared publicly in their LinkedIn hiring posts. New ones are emailed to you every morning, and free to message in one click."
        metrics={[
          { label: "New contacts", value: "20 / day", note: "Matched to your job roles" },
          { label: "Phone numbers", value: "WhatsApp-checked", note: "Plus recruiter emails" },
          { label: "Delivery", value: "Every morning", note: "Straight to your inbox" },
          { label: "Plan", value: "₹499/month", note: "Pro Connect, includes Pro" },
        ]}
        sections={[
          {
            title: "How HR Contacts works",
            description:
              "Recruiters across India post openings on LinkedIn with “DM me” or “share your CV on WhatsApp” and their number or email. We collect those public posts so you can reach the person hiring directly.",
            cards: [
              {
                kicker: "Step 1",
                title: "Choose Pro Connect",
                description:
                  "Sign up and pick the Pro Connect plan. Add the job roles you are targeting to your profile so the contacts can be matched to them.",
              },
              {
                kicker: "Step 2",
                title: "We find hiring recruiters",
                description:
                  "Recruiter phone numbers and emails are taken from public LinkedIn hiring posts. Phone numbers are checked to be on WhatsApp before you get them.",
              },
              {
                kicker: "Step 3",
                title: "Every matching recruiter, in one list",
                description:
                  "You see every recruiter contact that matches your roles on the HR Contacts page of your dashboard, and new ones are emailed to you at about 9 AM IST.",
              },
              {
                kicker: "Step 4",
                title: "Message them in one click",
                description:
                  "Open a contact and message the recruiter on WhatsApp or email in one click. Messaging is free; there are no per-message charges.",
              },
            ],
          },
          {
            title: "Why a direct HR contact for jobs works",
            bullets: [
              "A short message to the recruiter who posted the opening is read by a person, not filtered out with hundreds of portal applications.",
              "Every contact comes from a hiring post, so the recruiter was actively looking for candidates when they shared it.",
              "Contacts are matched to your target roles, so you are not scrolling through numbers for jobs you would never take.",
              "WhatsApp-checked numbers mean less time wasted on numbers that aren't on WhatsApp.",
              "Use it next to auto apply: let the extension handle LinkedIn, Naukri and Indeed applications while you follow up with recruiters directly.",
            ],
          },
          {
            title: "Who HR Contacts is for",
            description:
              "It suits job seekers in India who want to reach the person hiring, not only apply through a job portal.",
            cards: [
              {
                kicker: "Active job seekers",
                title: "You are applying every day",
                description:
                  "Run auto apply on LinkedIn, Naukri and Indeed, and use your daily contacts to reach recruiters for the same kind of roles.",
              },
              {
                kicker: "Job switchers",
                title: "You have a notice period",
                description:
                  "Recruiters often ask about notice period first. A direct message lets you share it upfront with the people hiring for your role.",
              },
              {
                kicker: "Freshers",
                title: "You need to be noticed",
                description:
                  "A short, polite message to a recruiter who asked for CVs can help your application get read by a person.",
              },
            ],
          },
          {
            title: "What you get each day",
            bullets: [
              "The full list of recruiter contacts matching the target job roles in your profile.",
              "Phone numbers that were checked to be on WhatsApp, plus recruiter emails.",
              "Contacts that come from public LinkedIn hiring posts, where the recruiter asked candidates to get in touch.",
              "A morning email with the day's contacts, and the same list on the HR Contacts page of your dashboard.",
              "One-click messaging on WhatsApp or email, with no per-message charge.",
            ],
          },
          {
            title: "Set it up so the matches fit you",
            cards: [
              {
                kicker: "Roles",
                title: "Add clear target roles",
                description:
                  "Use the job titles recruiters actually post, such as \"Data Analyst\" or \"Sales Executive\". Vague roles give vague matches.",
              },
              {
                kicker: "Resume",
                title: "Keep your resume ready",
                description:
                  "Upload your latest resume to your account and keep a PDF copy handy to share in your first message.",
              },
              {
                kicker: "Message",
                title: "Prepare a short intro",
                description:
                  "Write a 3 to 4 line intro once: role, experience, notice period and location. Change the role name for each recruiter.",
              },
            ],
          },
          {
            // GSC Dec 2026: "how to message hr for job on whatsapp" ranks ~9 here.
            title: "How to message HR for a job on WhatsApp",
            bullets: [
              "Keep the first message short: the role you are interested in, your total experience, notice period and current location.",
              "Mention the post you saw so the recruiter knows which opening you mean.",
              "Attach or link your resume in the same message instead of waiting to be asked.",
              "Message during working hours and don't send repeated follow-ups on the same day.",
            ],
            link: { label: "Full guide: HR WhatsApp number for jobs and what to send", to: "/blog/hr-whatsapp-number-for-job-message-recruiters" },
          },
          {
            title: "A simple first message you can adapt",
            description:
              "Example (change the details to your own): Hi, I saw your LinkedIn post for a Java Developer role. I have 3 years of experience in Java and Spring Boot, my notice period is 30 days, and I am based in Pune. My resume is attached. Happy to share more details if the role is still open. Thank you.",
          },
          {
            title: "Reach out responsibly",
            description:
              "Recruiters are people doing their job. Treat each contact the way you would want to be treated.",
            bullets: [
              "Write short, personal messages. Mention the role and the post, not a long copy-paste.",
              "Only message recruiters about roles that fit your experience and target roles.",
              "If someone doesn't reply, respect that. Don't send repeated messages or call without being asked.",
              "Never share the contacts you receive with others or post them elsewhere.",
              "Be honest about your experience, notice period and expected CTC.",
              "Recruiters can ask for their number or email to be removed at any time at /remove-my-contact.",
            ],
          },
          {
            title: "How HR Contacts fits with the rest of AutoApply CV",
            cards: [
              {
                kicker: "Auto apply",
                title: "Applications on job sites",
                description:
                  "The Chrome extension applies to LinkedIn Easy Apply, Naukri Apply and Indeed \"Easily apply\" jobs that match your filters, inside your own browser.",
              },
              {
                kicker: "Recruiter outreach",
                title: "Messages from your own accounts",
                description:
                  "Recruiter outreach from public LinkedIn hiring posts sends WhatsApp messages and emails from your own WhatsApp Web and Gmail, so replies come straight to you.",
              },
              {
                kicker: "Tracker",
                title: "One place to follow up",
                description:
                  "The applications tracker shows what was applied, skipped or failed, with company, title, date and site, so you know who to follow up with.",
              },
            ],
          },
          {
            title: "What HR Contacts costs",
            description: "HR Contacts is only on the Pro Connect plan.",
            cards: [
              {
                kicker: "Pro Connect",
                title: "₹499/month",
                description:
                  "The full list of recruiter contacts matching your roles, new ones emailed every morning, free one-click messaging, Interview Call AI, and everything in Pro.",
              },
              {
                kicker: "Pro",
                title: "₹99/month",
                description: "Unlimited auto-applies on LinkedIn, Naukri and Indeed. Does not include HR Contacts.",
              },
              {
                kicker: "Free",
                title: "₹0",
                description: "3 auto-applies a day plus 30 free recruiter messages on signup. Does not include HR Contacts.",
              },
            ],
          },
          {
            title: "For recruiters",
            description:
              "If you are a recruiter or HR professional and don't want your number or email shared, go to /remove-my-contact. It takes under a minute and your details are taken out of the recruiter contacts.",
          },
          {
            title: "HR Contacts FAQ",
            bullets: faqBullets([...HR_CONTACTS_FAQS, ...MORE_HR_FAQS]),
          },
        ]}
        ctaTitle="Get the full list of recruiters hiring for your roles"
        ctaDescription="HR Contacts comes with Pro Connect at ₹499/month, together with Interview Call AI and unlimited auto apply."
        primaryAction={{ label: "Get Pro Connect", to: "/signup?plan=connect" }}
        secondaryAction={{ label: "Compare plans", to: "/pricing" }}
      />
      <FeatureLinks current="/hr-whatsapp-contacts" />
    </>
  );
}
