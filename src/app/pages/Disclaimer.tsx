import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function Disclaimer() {
  return (
    <MarketingInfoPage
      eyebrow="Disclaimer"
      title="What AutoApply CV can and can't promise"
      description="AutoApply CV helps you apply to jobs and contact recruiters faster. Please read these limits before you rely on it."
      metrics={[{ label: "Last updated", value: "December 4, 2026" }]}
      sections={[
        {
          title: "No guarantee of a job",
          description: "We are not an employer, and we don't decide who gets hired. We can't promise interviews, offers or a certain salary.",
        },
        {
          title: "Other job sites",
          bullets: [
            "LinkedIn, Naukri, Indeed, Upwork, WhatsApp and Gmail are run by other companies, and their names and logos belong to them.",
            "Each has its own rules about automation. A site can limit or close an account, and no tool can promise that won't happen. Keep your daily numbers reasonable.",
          ],
        },
        {
          title: "AI-written text",
          description: "AI can make mistakes in resumes, answers and messages. Check names, dates, numbers and skills before you send anything, because employers will treat them as your own words.",
        },
        {
          title: "Jobs and recruiter contacts",
          bullets: [
            "Job posts and recruiter details come from other people's public posts. We don't check every employer or recruiter.",
            "Never pay anyone for a job or an interview, and don't share an OTP or bank password.",
            "If a contact looks fake, stop replying and tell us.",
          ],
        },
        {
          title: "Articles and tips",
          description: "Our blog, guides and salary figures are general information, not legal, financial or career advice for your situation.",
        },
      ]}
      ctaTitle="Seen something wrong?"
      ctaDescription="Tell us about a mistake on the site or a suspicious recruiter."
      primaryAction={{ label: "Contact Support", to: "/contact" }}
      secondaryAction={{ label: "Terms of Service", to: "/terms-of-service" }}
    />
  );
}
