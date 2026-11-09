import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function AutoApplyChromeExtension() {
  return (
    <MarketingInfoPage
      eyebrow="Chrome Extension Copilot"
      title="Free Auto Apply Chrome Extension for LinkedIn, Naukri & Indeed"
      description="Apply to jobs in 1 click with the AutoApply CV Chrome extension. It opens a sidebar on LinkedIn, naukri.com, and Indeed, auto-fills screening questions from your answer bank, and logs applications directly to your dashboard."
      metrics={[
        { label: "Install Time", value: "< 30 sec", note: "Chrome Web Store verified" },
        { label: "Form Fill Accuracy", value: "98%", note: "Synced screening answer bank" },
        { label: "Account Protection", value: "100%", note: "Client-side human simulation" },
        { label: "Price", value: "Free", note: "Daily free auto apply credits" },
      ]}
      sections={[
        {
          title: "How the Auto Apply Chrome Extension Works",
          description:
            "Say goodbye to repetitive manual form filling on LinkedIn Easy Apply, Naukri, and Indeed. One Chrome extension acts as your personal job application assistant on all three.",
          cards: [
            {
              kicker: "Live Assistant",
              title: "In-Browser Copilot Panel",
              description:
                "The extension opens a sidebar alongside LinkedIn, Naukri, and Indeed job pages, showing real-time form filling progress and match analysis.",
            },
            {
              kicker: "Answer Bank Sync",
              title: "Instant Screening Form Autofill",
              description:
                "Automatically inputs your salary requirements, visa authorization, years of experience, and custom answers into screening fields.",
            },
            {
              kicker: "Safe Automation",
              title: "Human Pacing & Pause-to-Review",
              description:
                "Employs natural typing delays and mouse pacing. Auto-pauses on unfamiliar questions so you maintain 100% control.",
            },
          ],
        },
        {
          title: "Key Features of the Auto Apply Extension",
          bullets: [
            "1-Click Easy Apply automation for LinkedIn jobs.",
            "Naukri auto-apply: applies to jobs with Naukri's own Apply button (skips \"Apply on company site\"), answers Naukri's recruiter chatbot from your answer bank or AI, asks you in the sidebar when it can't, and stays within Naukri's daily apply limit.",
            "Indeed auto-apply: applies only to \"Easily apply\" jobs in the same tab, fills screening questions, skips jobs where Indeed says you don't meet a required qualification, and pauses for \"verify you're human\" checks.",
            "Live status feedback showing exact form filling and submission progress.",
            "Automatic duplicate detection that skips jobs you've already applied to.",
            "Full resume and profile synchronization with your AutoApply CV cloud dashboard.",
            "Customizable application limits and delay pacing to safeguard your LinkedIn, Naukri, and Indeed accounts.",
            "WhatsApp and email outreach to recruiters who share contact details in LinkedIn hiring posts.",
            "Detailed application outcome logs (applied, skipped, pending) synced instantly.",
          ],
        },
        {
          title: "Install and Connect the Extension",
          description:
            "Setting up the auto apply Chrome extension takes a few short steps. You do most of them once.",
          cards: [
            {
              kicker: "1. Add to Chrome",
              title: "Install From the Chrome Web Store",
              description:
                "Add AutoApply CV to Chrome and pin it to your toolbar so it is easy to open. A Microsoft Edge Add-ons listing is on the way.",
            },
            {
              kicker: "2. Sign in",
              title: "Log In at autoapplycv.in",
              description:
                "Create a free account or sign in. The extension connects to your dashboard and loads your filters, resume details and saved screening answers.",
            },
            {
              kicker: "3. Prepare",
              title: "Fill Filters and Answers",
              description:
                "In the dashboard, set job titles, skills, location, experience, work mode, date posted, salary, exclude words and blacklisted companies. Then save answers for notice period, CTC, experience and relocation.",
            },
            {
              kicker: "4. Open a job site",
              title: "Use Your Normal Login",
              description:
                "Open LinkedIn, Naukri or Indeed in the same Chrome and sign in as you usually do. The extension never asks for these passwords.",
            },
            {
              kicker: "5. Start",
              title: "Press Start in the Panel",
              description:
                "Open the extension panel and start a run. Watch the live status, pause when you want, and stop at any time.",
            },
            {
              kicker: "6. Check results",
              title: "Review the Tracker",
              description:
                "Each job is logged as applied, skipped or failed with company, title, date and site. Fix any answer that caused a failure and run again.",
            },
          ],
        },
        {
          title: "What the Extension Does on Each Site",
          description:
            "The extension behaves a little differently on each job site, because each site works differently. It always follows the site's own apply flow.",
          cards: [
            {
              kicker: "LinkedIn",
              title: "Easy Apply Forms",
              description:
                "Steps through each Easy Apply screen, fills contact and screening fields from your answer bank, and submits. External company-site jobs can be skipped if you want Easy Apply only.",
            },
            {
              kicker: "Naukri",
              title: "Apply and Recruiter Chatbot",
              description:
                "Uses Naukri's own Apply button and replies to the recruiter chatbot. If it cannot answer a question, it asks you in the sidebar instead of guessing.",
            },
            {
              kicker: "Indeed",
              title: "Easily Apply, Same Tab",
              description:
                "Works only on \"Easily apply\" jobs and keeps everything in the same tab. It pauses for \"verify you're human\" checks so you can complete them yourself.",
            },
            {
              kicker: "Upwork · Pro Connect",
              title: "Proposal Copilot",
              description:
                "Finds the newest jobs that match you, writes an AI cover letter and answers client questions. It never submits a proposal by itself. You read, edit and submit.",
            },
          ],
        },
        {
          title: "In-Page Sidebar or Chrome Side Panel",
          description:
            "The extension can show its panel inside the job page or in Chrome's own side panel. Both show the same controls and progress, so pick the layout that suits your screen.",
          bullets: [
            "Chrome's side panel keeps the job page full width and the controls neatly on the right.",
            "The in-page sidebar is there as a fallback when the side panel is not available.",
            "Start, pause and stop from either view.",
            "See which job is being processed and whether it was applied, skipped or failed.",
            "Answer a question yourself when the extension asks you, for example a new Naukri chatbot question.",
          ],
        },
        {
          title: "Privacy and Permissions",
          description:
            "A Chrome extension runs close to your accounts, so it is fair to ask what it can see. Here is the plain version.",
          bullets: [
            "It runs in your own browser, on the real job site, signed in as you. It is not a server-side bot.",
            "It does not ask for or store your LinkedIn, Naukri or Indeed passwords.",
            "It works with job listings and application forms on the supported job sites.",
            "Your filters, resume details and screening answers are stored in your AutoApply CV account so the extension can use them.",
            "Recruiter messages go out from your own WhatsApp Web or Gmail, not from a shared sender.",
            "You can pause or stop a run at any time and edit your saved answers whenever you like.",
          ],
        },
        {
          title: "Extension vs. Cloud Bots vs. Copy-Paste",
          description:
            "A neutral comparison of approaches to applying in bulk.",
          cards: [
            {
              kicker: "Copy-paste",
              title: "Doing It All by Hand",
              description:
                "Full control, but every form means typing the same notice period, CTC and experience again. It is slow and easy to make small mistakes when you are tired.",
            },
            {
              kicker: "Cloud bots",
              title: "Apply From Someone Else's Server",
              description:
                "Usually need your job-site login and run where you cannot watch. You get little say over what each form says.",
            },
            {
              kicker: "Browser extension",
              title: "Apply From Your Own Chrome",
              description:
                "You see each form filled in front of you, at a human pace, with pauses. Your login stays in your browser and you can stop at any moment.",
            },
          ],
        },
        {
          title: "Tips If a Run Does Not Go as Expected",
          bullets: [
            "Make sure you are signed in to the job site in the same Chrome profile where the extension is installed.",
            "Check that you are logged in at autoapplycv.in so the extension has your filters and answers.",
            "If a job shows as failed, open the tracker, see which answer caused it and fix it in the answer bank.",
            "If many jobs are skipped, your filters may be very narrow, or the jobs may only offer company-site applications.",
            "On Indeed, complete any \"verify you're human\" check; the extension pauses until you do.",
            "On Naukri, remember that Naukri's own daily apply limit applies.",
            "Still stuck? Email help@autoapplycv.in with the job site and what you saw.",
          ],
        },
        {
          title: "Frequently Asked Questions About the Extension",
          bullets: [
            "Where can I download the Auto Apply Chrome extension? You can install it directly from the Chrome Web Store or download the CRX package from your dashboard.",
            "Is the Chrome extension free to use? Yes. It includes 3 free auto-applies a day and full access to the screening answer bank. Each confirmed application on LinkedIn, Naukri, or Indeed uses 1 free daily apply or 1 Hire; Pro (₹99/month) is unlimited.",
            "Does the extension read my personal passwords? No. It only accesses job posting and application form fields on supported job boards.",
            "How do I connect the extension to my account? Simply log in to autoapplycv.in, and the extension syncs your profile and answers automatically.",
            "Does it work on Microsoft Edge? The extension is built for Chrome today. A Microsoft Edge Add-ons listing has been submitted and is on the way.",
            "Do I need to keep Chrome open while it applies? Yes. The extension works inside your browser on the real job site, so the browser and job site tab need to stay open during a run.",
            "Can I stop it in the middle of a run? Yes. Pause or stop at any time from the panel. A job stopped before submission does not use a free apply or a Hire.",
            "Does it submit Upwork proposals for me? No. On Pro Connect, the Upwork Proposal Copilot writes the cover letter and answers, but you review and submit every proposal yourself.",
            "What happens with a screening question it has never seen? AI answers it from your resume and saved answers, and the answer is saved so you can check or change it in the dashboard. On Naukri, if it cannot answer, it asks you in the sidebar.",
            "Can I use it for LinkedIn only? Yes. Run it on whichever job site you open. You can use only LinkedIn, only Naukri, only Indeed, or all three.",
          ],
        },
      ]}
      ctaTitle="Get the free Auto Apply Chrome extension"
      ctaDescription="Install in seconds, connect your answer bank, and let our copilot handle your LinkedIn, Naukri, and Indeed applications."
      primaryAction={{ label: "Install Chrome Extension", to: "/signup" }}
      secondaryAction={{ label: "View Setup Guide", to: "/help-center" }}
    />
  );
}

