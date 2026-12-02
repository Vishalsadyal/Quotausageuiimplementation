import MarketingInfoPage from "../components/marketing/MarketingInfoPage";
import FeatureLinks from "../components/marketing/FeatureLinks";
import { INTERVIEW_CALL_AI_FAQS, faqBullets, type FeatureFaq } from "../seo/featureFaqs";

// Extra questions shown on the page only. The FAQPage JSON-LD still uses INTERVIEW_CALL_AI_FAQS.
const MORE_INTERVIEW_FAQS: FeatureFaq[] = [
  {
    question: "Where do I find Interview Call AI after I buy Pro Connect?",
    answer:
      "Log in to your AutoApply CV dashboard and open the Interview page (/dashboard/interview). That is where you add your notes and start listening.",
  },
  {
    question: "Does it use my resume as well as my notes?",
    answer:
      "Yes. Short answers are built from your own notes and the resume in your account. The better your notes, the more useful the answers. Add the projects, results and examples you want to talk about.",
  },
  {
    question: "Can I speak in Hinglish during the interview?",
    answer:
      "Yes. The speech-to-text detects the language on its own, so you and the interviewer can mix Hindi and English the way most people do on calls in India.",
  },
  {
    question: "Why should I avoid headphones?",
    answer:
      "Interview Call AI listens through your microphone. If the interviewer's voice only goes into your headphones, the microphone can't hear the question. Use laptop speakers, or keep your phone on speaker next to the laptop.",
  },
  {
    question: "Will it answer questions that are not in my notes?",
    answer:
      "Its answers are based on your notes and resume. If a question is about something you never added, the answer will be thin. Treat that as a sign to add more notes after the call.",
  },
  {
    question: "Is it allowed in every interview?",
    answer:
      "No tool can promise that. Some employers and exams ban any outside help during an interview or test. Check the rules you were given, and follow them. If assistance tools are not allowed, use Interview Call AI only for practice.",
  },
];

export default function InterviewCallAi() {
  return (
    <>
      <MarketingInfoPage
        eyebrow="Interview Call AI · Pro Connect"
        title="Interview Call AI: Your Live AI Interview Assistant"
        description="Keep Interview Call AI open during an interview or client call. It listens, and when the other person stops talking it shows a short answer to their question, built from your own notes. Works with any call app, in English, Hindi or Hinglish."
        metrics={[
          { label: "Call apps", value: "Any", note: "Zoom, Meet, Teams, phone on speaker" },
          { label: "Languages", value: "3", note: "English, Hindi, Hinglish" },
          { label: "Install", value: "None", note: "Runs in your dashboard tab" },
          { label: "Saved from your call", value: "Nothing", note: "No recording kept" },
        ]}
        sections={[
          {
            title: "How Interview Call AI works",
            description:
              "Think of it as an interview copilot that only knows what you tell it: your experience, your projects and the points you want to make.",
            cards: [
              {
                kicker: "Step 1",
                title: "Add your notes",
                description:
                  "Open Interview Call AI in your AutoApply CV dashboard and add your notes: your resume highlights, projects, numbers you want to mention, and answers you have prepared.",
              },
              {
                kicker: "Step 2",
                title: "Join your call as usual",
                description:
                  "Start the interview or client call in Zoom, Google Meet, Microsoft Teams, or on your phone with the speaker on. Nothing changes about how you join.",
              },
              {
                kicker: "Step 3",
                title: "Keep the page open",
                description:
                  "Start listening on the Interview Call AI page and keep it open next to your call. It hears the conversation through your microphone, so use laptop speakers instead of headphones, or put your phone on speaker next to the laptop.",
              },
              {
                kicker: "Step 4",
                title: "Read the short answer",
                description:
                  "When the interviewer or client finishes a question and stops talking, a short answer appears on screen, based on your notes. Glance at it and answer in your own words.",
              },
            ],
          },
          {
            title: "Why use a live interview answers AI",
            bullets: [
              "Answers come from your own notes, so what you see on screen matches your real experience instead of generic text.",
              "Answers are short on purpose: a few key points you can glance at, not a paragraph you have to read out.",
              "It waits until the other person stops talking, so answers don't jump around while the question is still being asked.",
              "Understands English, Hindi and Hinglish, which suits most interviews and client calls in India.",
              "No extension and no meeting bot joins your call. It is just a page in your dashboard.",
              "Nothing from the call is saved. Close the page and the conversation is gone.",
            ],
          },
          {
            title: "Where it helps",
            cards: [
              {
                kicker: "Job interviews",
                title: "HR and technical rounds",
                description:
                  "Keep your project details, numbers and prepared answers in front of you when a question catches you off guard.",
              },
              {
                kicker: "Client calls",
                title: "Sales and freelance calls",
                description:
                  "Add notes about your service, pricing and past work, and get a short prompt when a client asks something you have covered in them.",
              },
              {
                kicker: "Practice",
                title: "Mock interviews",
                description:
                  "Run it during a practice call with a friend to see which questions your notes don't cover yet, then add to them.",
              },
            ],
          },
          {
            title: "Who Interview Call AI is for",
            description:
              "It suits anyone who knows their own work well but finds it hard to recall the right detail under pressure.",
            cards: [
              {
                kicker: "Freshers",
                title: "First interviews",
                description:
                  "Keep your college projects, internship work and skills in your notes, so you can talk about them clearly when HR asks you to introduce yourself.",
              },
              {
                kicker: "Experienced",
                title: "Switching jobs",
                description:
                  "Keep your key projects, tools, team size and results close at hand when a technical round asks for details from two or three jobs ago.",
              },
              {
                kicker: "Freelancers",
                title: "Client and Upwork calls",
                description:
                  "Keep your services, rates and past work in your notes so a client's question about scope or price doesn't catch you without an answer.",
              },
            ],
          },
          {
            title: "Prepare your notes before the call",
            description:
              "Interview Call AI is only as good as the notes you give it. Spend some time on them before the interview, not during it.",
            bullets: [
              "Start with your resume. Make sure the resume in your AutoApply CV account is the latest one.",
              "Write two or three lines for each main project: what the problem was, what you did, and the result.",
              "Add the numbers you want to mention, such as team size, years of experience or a result you are proud of. Only use numbers that are true.",
              "Prepare answers to the common HR questions: tell me about yourself, why are you leaving, notice period, expected CTC, and why this company.",
              "Read the job description and add notes on the skills it asks for, with an example of where you used each one.",
              "Keep notes short and in plain words. Short notes give short, clear answers.",
            ],
          },
          {
            title: "Sample notes for common interview questions",
            description:
              "Most HR rounds in India ask the same handful of questions. Write a short note for each one before the call, in your own words. These are examples of the kind of notes that give clear, short answers.",
            cards: [
              {
                kicker: "Tell me about yourself",
                title: "30-second summary",
                description:
                  "Note: current role and years of experience, two skills you are strongest in, one project with its result, and what kind of role you want next.",
              },
              {
                kicker: "Why are you leaving?",
                title: "Positive reason",
                description:
                  "Note: what you want to learn or take on next (a bigger product, more ownership, a new stack). Keep it about growth, never about blaming your manager or company.",
              },
              {
                kicker: "Expected CTC",
                title: "Your range",
                description:
                  "Note: your current CTC, the range you are looking for in LPA, and that it is open to discussion depending on the role. Keep the numbers you are sure about.",
              },
              {
                kicker: "Notice period",
                title: "Exact days",
                description:
                  "Note: your official notice period, whether it can be bought out or reduced, and the earliest date you could join.",
              },
              {
                kicker: "Strengths and weaknesses",
                title: "With examples",
                description:
                  "Note: one strength with a real example, and one weakness you are working on with what you are doing about it.",
              },
              {
                kicker: "Technical deep dive",
                title: "One project in detail",
                description:
                  "Note: the problem, your part in it, the tools you used, one hard decision you made and the result. Interviewers often pick one project and keep asking \"why\".",
              },
            ],
            link: { label: "Read the guide: using an AI interview assistant in live interviews", to: "/blog/ai-interview-assistant-live-interview-guide" },
          },
          {
            title: "What you see on screen",
            description:
              "The Interview page in your dashboard keeps things simple, so you can glance at it without losing eye contact for long.",
            cards: [
              {
                kicker: "Listening",
                title: "Start and stop",
                description:
                  "Start listening when the call begins and stop when you are done. The page hears the call through your laptop microphone.",
              },
              {
                kicker: "Question",
                title: "What it heard",
                description:
                  "The question is turned into text using speech-to-text that detects English, Hindi or Hinglish on its own.",
              },
              {
                kicker: "Answer",
                title: "A few key points",
                description:
                  "When the other person stops talking, a short answer appears, built from your notes and resume. Use it as a reminder, then speak naturally.",
              },
            ],
          },
          {
            title: "Set up your audio in two minutes",
            bullets: [
              "Open your dashboard in your browser on the same laptop you use for the call, and allow microphone access when the browser asks.",
              "Use laptop speakers, not headphones, so the microphone can hear the interviewer.",
              "For a phone interview, put the phone on speaker and keep it near the laptop.",
              "Sit in a quiet room. Fans, traffic and TV noise make the question harder to understand.",
              "Do a short test with a friend before the real call to check that questions are picked up.",
            ],
          },
          {
            title: "Use it well and use it fairly",
            description:
              "Interview Call AI is a memory aid for your own experience. It does not replace knowing your work, and it cannot get you a job on its own.",
            bullets: [
              "Use your own notes and your real experience. Don't add skills or projects you haven't done.",
              "Answer in your own words. Reading the screen word for word sounds stiff, and interviewers notice it.",
              "Look at the screen briefly, then look back at the camera and keep talking.",
              "Check the employer's rules on assistance tools. If outside help is not allowed, don't use it in that interview.",
              "After each interview, add the questions you struggled with to your notes so you are better prepared next time.",
              "Practise with mock interviews first, so the tool feels familiar before a real call.",
            ],
          },
          {
            title: "What Interview Call AI costs",
            description:
              "Interview Call AI is part of the Pro Connect plan. It is not on the Free or Pro plans.",
            cards: [
              {
                kicker: "Pro Connect",
                title: "₹499/month",
                description:
                  "Interview Call AI, plus all HR contacts matching your roles (WhatsApp numbers and emails), plus everything in Pro, including unlimited auto-applies on LinkedIn, Naukri and Indeed.",
              },
              {
                kicker: "Pro",
                title: "₹99/month",
                description: "Unlimited auto-applies. Does not include Interview Call AI or HR Contacts.",
              },
              {
                kicker: "Free",
                title: "₹0",
                description: "3 auto-applies a day plus 30 free recruiter messages on signup, the application tracker and resume tools.",
              },
            ],
          },
          {
            title: "Interview Call AI FAQ",
            bullets: faqBullets([...INTERVIEW_CALL_AI_FAQS, ...MORE_INTERVIEW_FAQS]),
          },
        ]}
        ctaTitle="Walk into your next interview with your notes on screen"
        ctaDescription="Interview Call AI comes with Pro Connect at ₹499/month, together with daily HR contacts and unlimited auto apply."
        primaryAction={{ label: "Get Pro Connect", to: "/signup?plan=connect" }}
        secondaryAction={{ label: "Compare plans", to: "/pricing" }}
      />
      <FeatureLinks current="/interview-call-ai" />
    </>
  );
}
