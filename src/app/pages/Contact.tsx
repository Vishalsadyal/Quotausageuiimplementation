import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function Contact() {
  return (
    <MarketingInfoPage
      eyebrow="Contact"
      title="Reach the right team quickly"
      description="Use the best channel below and include your account email + relevant job ID/run timestamp so we can diagnose issues faster."
      metrics={[
        { label: "Support response", value: "< 24h on business days" },
        { label: "Priority", value: "Paid users get queue priority" },
        { label: "Coverage", value: "Product, billing, technical support" },
      ]}
      sections={[
        {
          title: "Support channels",
          cards: [
            {
              kicker: "General support",
              title: "help@autoapplycv.in",
              description: "Account access, run behavior, answer sync, and dashboard questions.",
            },
            {
              kicker: "Billing",
              title: "billing@autoapplycv.in",
              description: "Plan changes, invoices, top-up questions, and transaction support.",
            },
            {
              kicker: "Partnerships",
              title: "partners@autoapplycv.in",
              description: "Coach workflows, collaboration opportunities, and integration inquiries.",
            },
          ],
        },
        {
          title: "When reporting automation issues, include",
          bullets: [
            "Extension version and browser version.",
            "A short log export or last 20 run log lines.",
            "The exact LinkedIn URL where behavior diverged.",
            "Whether the issue happened in jobs search or jobs view flow.",
          ],
        },
        {
          title: "Which channel should I use?",
          cards: [
            {
              kicker: "Login or account",
              title: "Email general support",
              description: "Include the email you signed up with. Never send your password or one-time login codes.",
            },
            {
              kicker: "Payments",
              title: "Email billing",
              description: "Include the payment date and the Razorpay order or payment ID shown on your receipt.",
            },
            {
              kicker: "Extension",
              title: "Check the Help Center first",
              description: "Install, sync, and validation issues usually have a documented fix you can apply in minutes.",
            },
          ],
        },
        {
          title: "What happens after you write to us",
          bullets: [
            "Your message is routed to the right team based on the address you used.",
            "We may ask for a log export or screenshot if an automation issue cannot be reproduced.",
            "Billing questions are checked against your payment record before any change is made.",
            "You will hear back by email at the address you wrote from.",
          ],
        },
        {
          title: "What to include, by topic",
          description: "A complete first message saves a round of back-and-forth. Here is what helps us most for each kind of question.",
          cards: [
            {
              kicker: "help@autoapplycv.in",
              title: "Extension or run problem",
              description: "Your account email, the job site (LinkedIn, Naukri or Indeed), the job link, your extension and Chrome versions, what you expected, what happened, and a screenshot of the sidebar or error.",
            },
            {
              kicker: "help@autoapplycv.in",
              title: "Skipped or failed jobs",
              description: "The job title and company from your Applications tracker, the status shown (skipped or failed), and the date of the run. Skipped jobs are not charged, so tell us if you think a charge is wrong.",
            },
            {
              kicker: "help@autoapplycv.in",
              title: "Screening answers",
              description: "The exact question text, the answer that was filled, and the answer you wanted. You can also fix answers yourself in the dashboard answer bank.",
            },
            {
              kicker: "billing@autoapplycv.in",
              title: "Payments and Hires",
              description: "Your account email, the plan or Hires top-up you bought, the payment date, the amount, and the Razorpay order or payment ID. Add a screenshot if money was taken but the plan did not activate.",
            },
            {
              kicker: "help@autoapplycv.in",
              title: "HR Contacts or outreach",
              description: "Your account email, your target roles, and an example of the contact or message that caused the problem. Recruiters who want their details removed can use /remove-my-contact.",
            },
            {
              kicker: "help@autoapplycv.in",
              title: "Interview Call AI",
              description: "Your browser, whether the microphone permission was allowed, the language spoken on the call, and what the copilot showed or did not show.",
            },
          ],
        },
        {
          title: "Agencies, coaches and partners",
          description: "Write to partners@autoapplycv.in if you run a placement agency, coach job seekers, or want to work with us.",
          bullets: [
            "Tell us your organisation name and how many candidates you work with each month.",
            "Mention the job sites your candidates use most: LinkedIn, Naukri or Indeed.",
            "Team plans cover 50, 150 or 300 candidates. For 500 or more, we set up a custom plan.",
            "Ask about the team dashboard: bulk CV and spreadsheet import, encrypted saved logins with consent, a daily planner and white label branding.",
            "For collaboration or integration ideas, describe what you want to build and who it helps.",
          ],
        },
        {
          title: "Before you write",
          bullets: [
            "Check the Help Center. It covers install, sign in, filters, answers, skipped jobs, billing and Interview Call AI.",
            "Update the extension and restart Chrome. Many run problems go away on the latest version.",
            "Make sure you are signed in to the job site in the same Chrome window.",
            "Look at the Applications tracker to see if the job was applied, skipped or failed, and why.",
            "Use one email thread per problem, and reply in the same thread when we ask for details.",
            "Never send your password, one-time codes, or card details by email.",
          ],
        },
      ]}
      ctaTitle="Need quick self-service help first?"
      ctaDescription="Most setup and run-flow questions are already documented."
      primaryAction={{ label: "Open Help Center", to: "/help-center" }}
      secondaryAction={{ label: "Read FAQ", to: "/faq" }}
    />
  );
}
