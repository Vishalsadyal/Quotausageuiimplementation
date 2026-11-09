import { useNavigate } from 'react-router';
import { Download, Target, Rocket, Check, ArrowRight, Play, Shield, Clock, MessageSquare } from 'lucide-react';
import { MediaSlot } from '../components/marketing/MediaSlot';

export default function HowItWorks() {
  const navigate = useNavigate();
  const mediaAssets = {
    demoVideoSrc: '/uploads/resumes/AutoApplyMax.mp4',
    demoPosterSrc: '',
    guardrailVideoSrcs: [
      '/uploads/resumes/AutoApplyMax.mp4',
      '/uploads/resumes/AutoApplyMax.mp4',
      '/uploads/resumes/AutoApplyMax.mp4',
    ],
  };

  const steps = [
    {
      number: '01',
      icon: Download,
      title: 'Install Extension',
      description: 'Install the AutoApply CV Chrome extension, connect it to your account, and launch your LinkedIn, Naukri or Indeed automation flow in minutes.',
      mediaImageSrc: '/marketing/howitworks-install.png',
      details: [
        'One-click Chrome extension setup',
        'Connect directly with AutoApply CV',
        'Sync screening answers from dashboard',
        'Start from LinkedIn Jobs, naukri.com or Indeed',
      ],
      gradient: 'from-blue-500 to-cyan-500'
    },
    {
      number: '02',
      icon: Target,
      title: 'Match & Customize',
      description: 'Get personalized job matches with compatibility scores. Auto-tailor your resume for each application with one click.',
      mediaImageSrc: '/marketing/howitworks-match.png',
      details: [
        'AI job matching',
        'Compatibility scoring',
        'One-click customization',
        'ATS optimization'
      ],
      gradient: 'from-purple-500 to-pink-500'
    },
    {
      number: '03',
      icon: Rocket,
      title: 'Auto Apply & Track',
      description: 'Apply to LinkedIn Easy Apply, Naukri and Indeed "Easily apply" jobs automatically, then manage your full pipeline with a built-in job application tracker and analytics.',
      mediaImageSrc: '/marketing/howitworks-track.png',
      details: [
        'LinkedIn Easy Apply, Naukri and Indeed automation',
        'Pipeline management',
        'Interview prep tools',
        'Progress analytics'
      ],
      gradient: 'from-green-500 to-emerald-500'
    }
  ];

  const runGuardrails = [
    {
      icon: Clock,
      title: 'Wait-for-ready checks',
      detail: 'Before every answer/submit action, the extension verifies the LinkedIn modal, Naukri chatbot or Indeed form is ready and the required button is visible.',
    },
    {
      icon: Shield,
      title: 'Duplicate + retry cooldown',
      detail: 'Already-applied jobs and recently-attempted jobs are skipped to prevent refresh loops and repeat actions. On Indeed, hidden decoy job cards are ignored.',
    },
    {
      icon: MessageSquare,
      title: 'Validation feedback to dashboard',
      detail: 'If LinkedIn returns a red field error, the run pauses and requests the exact corrected value. On Naukri and Indeed, questions it can\'t answer are asked in the sidebar.',
    },
  ];

  const guardrailMediaHints = [
    'Add 10-15s clip: wait for modal/form readiness before answering.',
    'Add 10-15s clip: already-applied and cooldown skip behavior.',
    'Add 10-15s clip: validation error -> dashboard correction -> resume.',
  ];

  const fullFlow = [
    {
      step: 'Step 1',
      title: 'Sign up free',
      detail: 'Create your AutoApply CV account. The Free plan costs nothing and gives you 3 auto-applies a day plus 30 free recruiter messages on signup.',
    },
    {
      step: 'Step 2',
      title: 'Finish onboarding',
      detail: 'Upload your resume, add the job roles you are targeting, and set your preferences such as location, work mode and experience. The extension and the AI use these details to fill forms for you.',
    },
    {
      step: 'Step 3',
      title: 'Install the Chrome extension',
      detail: 'Add the AutoApply CV extension to Chrome and connect it to your account. It works inside your own browser, on the real job sites, while you are signed in as yourself. You never give us your job-site passwords.',
    },
    {
      step: 'Step 4',
      title: 'Set filters and answers',
      detail: 'In the dashboard, choose job titles or keywords, skills, words to exclude, companies to skip, experience, location, work mode, date posted and salary. Then save your screening answers once: notice period, expected CTC, years of experience, relocation and so on.',
    },
    {
      step: 'Step 5',
      title: 'Run on LinkedIn, Naukri or Indeed',
      detail: 'Open the job site and start a run from the extension. It applies to LinkedIn Easy Apply jobs, Naukri jobs with Naukri\'s own Apply button, and Indeed "Easily apply" jobs that match your filters, at a human pace with pauses. You can pause or stop any time.',
    },
    {
      step: 'Step 6',
      title: 'Track every application',
      detail: 'The applications tracker lists each job as applied, skipped or failed, with company, title, date and site. Only successful submissions count towards your daily limit or Hires.',
    },
    {
      step: 'Step 7',
      title: 'Reach recruiters directly',
      detail: 'Use recruiter outreach to message recruiters from public LinkedIn hiring posts on WhatsApp or email. Each message goes from your own WhatsApp Web or Gmail, so replies come to you.',
    },
    {
      step: 'Step 8',
      title: 'Upgrade when you need more',
      detail: 'Move to Pro for unlimited auto apply and outreach, or Pro Connect for daily HR contacts, Interview Call AI and the Upwork Proposal Copilot. Free users can also top up Hires and pay only for what they use.',
    },
  ];

  const siteNotes = [
    {
      site: 'LinkedIn',
      detail: 'Easy Apply jobs only. The extension fills the form, answers screening questions from your saved answers and submits. If LinkedIn shows a field error, the run pauses and asks you for the right value.',
    },
    {
      site: 'Naukri',
      detail: 'Jobs with Naukri\'s own Apply button. It also answers Naukri\'s recruiter chatbot questions. Jobs that send you to a company site are skipped, and runs stay within Naukri\'s own daily apply limit.',
    },
    {
      site: 'Indeed',
      detail: '"Easily apply" jobs only, in the same tab. When Indeed shows a "verify you\'re human" check, the run pauses so you can complete it yourself.',
    },
  ];

  const runTips = [
    'Keep your resume up to date before you start. The AI uses it to answer new questions.',
    'Use specific job titles in your filters, and add exclude words for roles you don\'t want.',
    'Blacklist companies you have left or don\'t want to apply to.',
    'Fill your answer bank fully so fewer questions need AI answers.',
    'Check the tracker after each run and fix any answers that look wrong.',
    'Keep daily volumes reasonable. Good matches matter more than a big number.',
  ];

  const plans = [
    {
      name: 'Free',
      price: '₹0',
      detail: '3 auto-applies a day plus 30 free recruiter messages on signup. Top up Hires (₹1 = 1 Hire, minimum ₹49) if you want to do more.',
    },
    {
      name: 'Pro',
      price: '₹99/month',
      detail: 'Unlimited auto apply on LinkedIn, Naukri and Indeed, unlimited recruiter outreach, the AI Assistant, AI resume tools and WhatsApp support.',
    },
    {
      name: 'Pro Connect',
      price: '₹499/month',
      detail: 'Everything in Pro, plus 20 matched HR contacts a day, Interview Call AI and the Upwork Proposal Copilot.',
    },
  ];

  const troubleshooting = [
    {
      problem: 'The extension does not start on the job site',
      fix: 'Check that you are logged in to AutoApply CV and to the job site in the same Chrome profile. Refresh the job site tab, then open the extension again.',
    },
    {
      problem: 'Many jobs are skipped',
      fix: 'Skips are normal for jobs that only have an external apply link, jobs you already applied to, and jobs that do not match your filters. If almost everything is skipped, widen your filters or remove some exclude words.',
    },
    {
      problem: 'A screening question gets a wrong answer',
      fix: 'Edit that answer in your dashboard answer bank. You can change saved answers any time, and the updated answer is used for later applications.',
    },
    {
      problem: 'The run paused with a field error',
      fix: 'Read the error shown, enter the correct value (for example a number without text), and the run continues from the same queue.',
    },
    {
      problem: 'Indeed asks me to verify I am human',
      fix: 'Complete the check yourself in the same tab. The run pauses for these checks and does not try to get past them.',
    },
    {
      problem: 'Naukri applications stopped for the day',
      fix: 'Naukri has its own daily apply limit and the extension stays within it. Continue the next day, or run on LinkedIn or Indeed.',
    },
    {
      problem: 'I hit my free daily limit',
      fix: 'Free gives 3 auto-applies a day. Wait for the next day, top up Hires, or move to Pro for unlimited auto apply.',
    },
  ];

  const faqs = [
    {
      q: 'Do I need technical knowledge to use AutoApply CV?',
      a: 'No. You fill in your profile and filters in the dashboard, install the Chrome extension, and start runs from the job site.',
    },
    {
      q: 'Does AutoApply CV ask for my LinkedIn, Naukri or Indeed password?',
      a: 'No. For individual users it never stores or asks for job-site passwords. The extension works in your own browser where you are already signed in.',
    },
    {
      q: 'Which jobs does it apply to?',
      a: 'Only jobs that match your dashboard filters: LinkedIn Easy Apply jobs, Naukri jobs with Naukri\'s own Apply button, and Indeed "Easily apply" jobs. Jobs that need an external apply link can be skipped.',
    },
    {
      q: 'How does it answer screening questions?',
      a: 'From the answer bank you save once in the dashboard. When a new question comes up, AI answers it from your resume and saved answers, and you can edit any answer later.',
    },
    {
      q: 'Can I stop a run halfway?',
      a: 'Yes. You can pause or stop at any time and review the answers being used.',
    },
    {
      q: 'Do skipped or failed applications cost anything?',
      a: 'No. Only a successful submission counts as 1 free daily apply or 1 Hire. Skipped jobs and runs stopped before submitting cost nothing.',
    },
    {
      q: 'Is it safe for my job site accounts?',
      a: 'It runs in your own browser at a human pace, with pauses, and only on jobs that match your filters. Job sites have their own rules, so keep your daily volumes reasonable. No tool can promise that an account will never be restricted.',
    },
    {
      q: 'Will auto apply get me a job?',
      a: 'It takes care of repetitive form filling so you have more time for recruiter outreach and interview preparation. It cannot promise interviews or a job. Your resume and the roles you target still matter most.',
    },
    {
      q: 'Can I use it on Microsoft Edge?',
      a: 'The extension is available for Chrome now. The Microsoft Edge Add-ons listing is pending.',
    },
    {
      q: 'Are plans monthly or yearly?',
      a: 'Plans are bought for 30 days at a time. There is no yearly plan yet. For billing questions write to billing@autoapplycv.in.',
    },
  ];

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-purple-50 via-white to-blue-50 pt-20 pb-16">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="inline-block px-4 py-2 bg-purple-100 rounded-full text-purple-700 text-sm font-semibold mb-6">
            How It Works
          </div>
          
          <h1 className="text-5xl lg:text-6xl font-bold text-gray-900 mb-6">
            From AI resume builder to{' '}
            <span className="bg-[#6047f5] bg-clip-text text-transparent">
              auto apply on LinkedIn, Naukri &amp; Indeed
            </span>
          </h1>
          
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-8">
            Free to start. Get started in minutes with auto apply on LinkedIn, Naukri and Indeed, recruiter outreach on WhatsApp and email, ATS resume optimization, and application tracking. No technical knowledge required.
          </p>

          <button className="px-8 py-4 bg-gradient-to-r from-purple-100 to-blue-100 text-purple-700 rounded-xl font-semibold hover:shadow-lg transition-all duration-200 inline-flex items-center gap-2">
            <Play className="w-5 h-5" />
            Watch 2-min Demo Video
          </button>

          <div className="mt-8 max-w-5xl mx-auto rounded-2xl overflow-hidden border border-indigo-200 bg-white shadow-sm">
            <MediaSlot
              videoSrc={mediaAssets.demoVideoSrc}
              posterSrc={mediaAssets.demoPosterSrc}
              className="w-full h-[320px] object-cover"
              placeholderTitle="How-it-works demo video"
              placeholderHint="Add a 90-120s walkthrough: setup, run guardrails, and dashboard correction flow."
              videoControls
            />
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="space-y-32">
            {steps.map((step, index) => (
              <div key={index} className="relative">
                <div className="grid lg:grid-cols-2 gap-12 items-center">
                  {/* Content */}
                  <div className={index % 2 === 1 ? 'lg:order-2' : ''}>
                    <div className="text-8xl font-bold text-gray-100 mb-4">{step.number}</div>
                    <div className={`w-20 h-20 rounded-3xl bg-gradient-to-br ${step.gradient} flex items-center justify-center mb-6 shadow-xl`}>
                      <step.icon className="w-10 h-10 text-white" />
                    </div>
                    <h2 className="text-4xl font-bold text-gray-900 mb-4">{step.title}</h2>
                    <p className="text-xl text-gray-600 mb-8 leading-relaxed">{step.description}</p>
                    
                    <ul className="space-y-4">
                      {step.details.map((detail, dIndex) => (
                        <li key={dIndex} className="flex items-start gap-3">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Check className="w-4 h-4 text-white" />
                          </div>
                          <span className="text-gray-700 text-lg">{detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Visual */}
                  <div className={index % 2 === 1 ? 'lg:order-1' : ''}>
                    <div className={`rounded-3xl bg-gradient-to-br ${step.gradient} p-1 shadow-2xl`}>
                      <div className="rounded-3xl bg-white overflow-hidden h-96">
                        <MediaSlot
                          imageSrc={step.mediaImageSrc}
                          className="w-full h-full object-cover"
                          placeholderTitle={`${step.title} media`}
                          placeholderHint="Add a real screenshot that matches this step."
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Connecting Line */}
                {index < steps.length - 1 && (
                  <div className="hidden lg:block absolute left-1/2 bottom-0 w-1 h-32 bg-gradient-to-b from-purple-300 to-transparent -mb-32"></div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-block px-4 py-2 bg-indigo-100 rounded-full text-indigo-700 text-sm font-semibold mb-4">
              Run Guardrails
            </div>
            <h2 className="text-4xl font-bold text-gray-900 mb-4">Safety checks built into each apply cycle</h2>
            <p className="text-xl text-gray-600 max-w-4xl mx-auto">
              This is where reliable automation differs from generic auto-apply tools: stable waits, dedupe logic, and actionable pauses.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-10">
            {runGuardrails.map((item, index) => (
              <div key={item.title} className="rounded-2xl bg-white border border-gray-200 p-6 shadow-sm">
                <div className="w-11 h-11 rounded-xl bg-[#6047f5] flex items-center justify-center mb-4">
                  <item.icon className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">{item.title}</h3>
                <p className="text-gray-600 leading-relaxed">{item.detail}</p>
                <div className="mt-4 rounded-xl overflow-hidden border border-gray-200">
                  <MediaSlot
                    videoSrc={mediaAssets.guardrailVideoSrcs[index]}
                    className="w-full h-[140px] object-cover"
                    placeholderTitle={`${item.title} media`}
                    placeholderHint={guardrailMediaHints[index] || 'Add short feature clip.'}
                    videoControls
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-gray-200 p-7">
            <h3 className="text-xl font-bold text-gray-900 mb-4">If LinkedIn returns an input error</h3>
            <ol className="space-y-3 text-gray-700">
              <li className="flex items-start gap-3"><span className="font-bold text-indigo-600">1.</span><span>AutoApply CV captures the exact LinkedIn error text (example: decimal number format issue).</span></li>
              <li className="flex items-start gap-3"><span className="font-bold text-indigo-600">2.</span><span>The run pauses automatically so no incorrect submission is attempted.</span></li>
              <li className="flex items-start gap-3"><span className="font-bold text-indigo-600">3.</span><span>You update the answer in dashboard and the run resumes from the same queue safely.</span></li>
            </ol>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="py-24 bg-gradient-to-br from-purple-50 to-blue-50">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Typical journey timeline
            </h2>
            <p className="text-xl text-gray-600">
              See how fast you can get results
            </p>
          </div>

          <div className="space-y-8">
            {[
              { time: 'Day 1', action: 'Install extension and connect account', result: 'Automation ready in 5 minutes' },
              { time: 'Day 2-3', action: 'Get job matches', result: 'Receive 20-50 compatible jobs' },
              { time: 'Week 1', action: 'Apply to positions', result: 'Send 10-30 tailored applications' },
              { time: 'Week 2-3', action: 'Reach recruiters directly', result: 'Message recruiters on WhatsApp or email from the dashboard' },
              { time: 'Week 4-6', action: 'Interview calls', result: 'Interview Call AI shows short answers from your notes (Pro Connect)' }
            ].map((milestone, index) => (
              <div key={index} className="flex gap-6 items-start">
                <div className="flex-shrink-0 w-32">
                  <div className="text-xl font-bold bg-[#6047f5] bg-clip-text text-transparent">
                    {milestone.time}
                  </div>
                </div>
                <div className="flex-1 bg-white rounded-xl p-6 shadow-md border border-purple-100">
                  <h3 className="font-bold text-gray-900 mb-1">{milestone.action}</h3>
                  <p className="text-gray-600">{milestone.result}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Full flow */}
      <section className="py-24 bg-white">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">The full flow, from signup to recruiter outreach</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Here is every step in order, so you know what to expect before you start.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {fullFlow.map((item) => (
              <div key={item.step} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-gray-50 p-6 shadow-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-purple-700">{item.step}</div>
                <h3 className="mt-2 text-xl font-bold text-gray-900">{item.title}</h3>
                <p className="mt-3 text-gray-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Per-site notes */}
      <section className="py-20 bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-4 text-center">What happens on each job site</h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-10 text-center">
            Each site works a little differently. The extension follows each site&apos;s own apply flow.
          </p>
          <div className="grid md:grid-cols-3 gap-6">
            {siteNotes.map((item) => (
              <div key={item.site} className="rounded-2xl bg-white border border-gray-200 p-6 shadow-sm">
                <h3 className="text-lg font-bold text-gray-900 mb-2">{item.site}</h3>
                <p className="text-gray-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tips */}
      <section className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-8 text-center">Tips for better runs</h2>
          <ul className="grid md:grid-cols-2 gap-3">
            {runTips.map((tip) => (
              <li key={tip} className="flex items-start gap-3 rounded-xl border border-purple-100 bg-purple-50/40 px-4 py-3 text-gray-700">
                <span className="mt-2 h-2 w-2 rounded-full bg-purple-500 flex-shrink-0" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Plans */}
      <section className="py-20 bg-gradient-to-br from-purple-50 to-blue-50">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-4 text-center">Upgrade options</h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-10 text-center">
            Start free and upgrade only if you need more. Plans run for 30 days at a time. Agencies can manage many candidates on Team plans.
          </p>
          <div className="grid md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div key={plan.name} className="rounded-2xl bg-white border border-purple-100 p-6 shadow-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-purple-700">{plan.name}</div>
                <div className="mt-2 text-2xl font-bold text-gray-900">{plan.price}</div>
                <p className="mt-3 text-gray-600 leading-relaxed">{plan.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Troubleshooting */}
      <section className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-4 text-center">Troubleshooting</h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-10 text-center">
            Common issues and how to fix them. Still stuck? Write to help@autoapplycv.in.
          </p>
          <div className="space-y-4">
            {troubleshooting.map((item) => (
              <div key={item.problem} className="rounded-2xl border border-gray-200 p-6">
                <h3 className="font-bold text-gray-900 mb-1">{item.problem}</h3>
                <p className="text-gray-600 leading-relaxed">{item.fix}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-10 text-center">How it works: FAQ</h2>
          <div className="space-y-4">
            {faqs.map((item) => (
              <div key={item.q} className="rounded-2xl bg-white border border-gray-200 p-6 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-2">{item.q}</h3>
                <p className="text-gray-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-[#6047f5] text-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <h2 className="text-4xl lg:text-5xl font-bold mb-6">
            Start your success story today
          </h2>
          
          <p className="text-xl text-purple-100 mb-12">
            Join thousands of engineers who've transformed their careers
          </p>

          <button 
            onClick={() => navigate('/pricing')}
            className="px-10 py-5 bg-white text-purple-700 rounded-xl font-bold text-lg hover:bg-gray-100 shadow-2xl hover:-translate-y-px transition-all duration-200 inline-flex items-center gap-2"
          >
            Get Started Free
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </section>
    </div>
  );
}
