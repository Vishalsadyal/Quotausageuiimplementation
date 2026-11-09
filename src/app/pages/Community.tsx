import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function Community() {
  return (
    <MarketingInfoPage
      eyebrow="Community"
      title="Learn from other serious job seekers"
      description="Community is where users share working search strategies, answer templates, and run optimization patterns."
      metrics={[
        { label: "Peer support", value: "Practical, workflow-first" },
        { label: "Topics", value: "Automation, ATS, interview prep" },
      ]}
      sections={[
        {
          title: "What members share",
          bullets: [
            "Search term and filter patterns that improve callback quality.",
            "Common LinkedIn screening questions and strong answer structures.",
            "How to tune daily volume without damaging relevance.",
            "How to diagnose repeat skips and apply failures from logs.",
          ],
        },
        {
          title: "Community channels",
          cards: [
            {
              kicker: "Discussion",
              title: "Weekly strategy threads",
              description: "Review wins, blockers, and experiments with other active users.",
            },
            {
              kicker: "Knowledge base",
              title: "Reusable playbooks",
              description: "Access templates for onboarding, profile sync, and run-reliability checklists.",
            },
            {
              kicker: "Feedback",
              title: "Feature request pipeline",
              description: "Suggest improvements and upvote roadmap items based on real usage pain.",
            },
          ],
        },
        {
          title: "Topics that get the best answers",
          cards: [
            {
              kicker: "Targeting",
              title: "Which titles and filters to use",
              description: "Share the titles, seniority, and locations you target and the callback rate you are seeing.",
            },
            {
              kicker: "Resume",
              title: "ATS keywords that worked",
              description: "Post before-and-after bullet points that improved replies for a specific role type.",
            },
            {
              kicker: "Answers",
              title: "Screening question templates",
              description: "Compare honest, consistent answers for notice period, salary expectations, and relocation.",
            },
          ],
        },
        {
          title: "Community guidelines",
          bullets: [
            "Be specific: share the setting, the result, and what changed.",
            "Never post personal data such as phone numbers, emails, or full resumes in public threads.",
            "Keep answers truthful. Automation should never misrepresent your experience.",
            "Respect each job platform's terms and keep daily volumes reasonable.",
            "Report bugs through support so the product team can reproduce them.",
          ],
        },
        {
          title: "Good habits for automated applying",
          description: "These are simple practices that keep your applications relevant and your accounts in good shape.",
          bullets: [
            "Start with a small daily volume, check the results in your Applications tracker, then adjust.",
            "Use specific job titles and a few close variations instead of very broad keywords.",
            "Add exclude words and blacklisted companies so the extension leaves unsuitable jobs alone.",
            "Review new AI-written screening answers in the dashboard and correct anything that is not accurate.",
            "Keep your resume up to date before a run, so every application sends your latest version.",
            "Remember that each job site has its own rules. Reasonable daily volumes are safer than very large ones.",
          ],
        },
        {
          title: "How to ask a question that gets a useful answer",
          cards: [
            {
              kicker: "Context",
              title: "Say what you are trying to do",
              description: "Name the job site, the kind of role you target, and your experience level. Advice for a fresher in Pune is different from advice for a team lead in Bengaluru.",
            },
            {
              kicker: "Settings",
              title: "Share your setup, not your data",
              description: "Describe your filters, work mode and answer style in words. Remove names, phone numbers, emails and company details before you post.",
            },
            {
              kicker: "Result",
              title: "Say what happened",
              description: "Was the job applied, skipped or failed? What did the tracker say? A clear result helps others spot the cause quickly.",
            },
          ],
        },
        {
          title: "Recruiter outreach etiquette",
          description: "Messages to recruiters go out from your own WhatsApp Web or Gmail, so they reflect on you. Members find these habits work well.",
          bullets: [
            "Keep the first message short: the role, one line on why you fit, and a polite request.",
            "Personalise the opening with the role or company from the hiring post.",
            "Do not send the same recruiter several messages in a row. Wait for a reply.",
            "Attach or link a resume that matches the role you are writing about.",
            "If a recruiter asks you to stop, stop. Recruiters can also ask to be removed from HR Contacts.",
          ],
        },
        {
          title: "Bugs and product feedback",
          bullets: [
            "For a bug or a wrong charge, write to help@autoapplycv.in or billing@autoapplycv.in rather than posting in a public thread.",
            "Include your extension version, the job site, the job link and a screenshot so the team can reproduce it.",
            "For a feature idea, describe the problem you face first, then the change you would like.",
            "Agencies and coaches with team needs can write to partners@autoapplycv.in.",
          ],
        },
      ]}
      ctaTitle="Want to contribute?"
      ctaDescription="Share one workflow improvement that increased your application quality or speed."
      primaryAction={{ label: "Contact Team", to: "/contact" }}
      secondaryAction={{ label: "View Roadmap", to: "/roadmap" }}
    />
  );
}
