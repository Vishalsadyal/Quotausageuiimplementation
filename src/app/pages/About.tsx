import { Link, useNavigate } from 'react-router';
import { Heart, Target, Users, TrendingUp, ArrowRight } from 'lucide-react';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';

export default function About() {
  const navigate = useNavigate();

  const values = [
    {
      icon: Heart,
      title: 'Engineer-First',
      description: 'Built by engineers, for engineers. We understand your journey.',
      gradient: 'from-red-500 to-pink-500'
    },
    {
      icon: Target,
      title: 'Results-Driven',
      description: 'Focused on outcomes that matter: more interviews, better offers.',
      gradient: 'from-blue-500 to-cyan-500'
    },
    {
      icon: Users,
      title: 'Community-Powered',
      description: 'Learn from thousands of successful job seekers in our community.',
      gradient: 'from-purple-500 to-pink-500'
    },
    {
      icon: TrendingUp,
      title: 'Continuous Innovation',
      description: 'Always improving with the latest AI and automation technology.',
      gradient: 'from-green-500 to-emerald-500'
    }
  ];

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-purple-50 via-white to-blue-50 pt-20 pb-32">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-block px-4 py-2 bg-purple-100 rounded-full text-purple-700 text-sm font-semibold mb-6">
                Our Story
              </div>
              
              <h1 className="text-5xl lg:text-6xl font-bold text-gray-900 mb-6">
                We're on a mission to help{' '}
                <span className="bg-[#6047f5] bg-clip-text text-transparent">
                  every engineer
                </span>{' '}
                land their dream job
              </h1>
              
              <p className="text-xl text-gray-600 leading-relaxed mb-8">
                AutoApply CV was born from frustration with the traditional job search process. Free to start, built to help engineers land better roles faster with automation and clear guardrails.
              </p>

              <div className="flex flex-col sm:flex-row gap-4">
                <button 
                  onClick={() => navigate('/pricing')}
                  className="px-8 py-4 bg-[#6047f5] text-white rounded-xl font-semibold hover:shadow-xl hover:-translate-y-px transition-all duration-200 inline-flex items-center justify-center gap-2"
                >
                  Join Our Mission
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="rounded-3xl overflow-hidden shadow-2xl">
              <ImageWithFallback
                src="https://images.unsplash.com/photo-1739298061766-e2751d92e9db?w=800"
                alt="Team"
                className="w-full h-auto"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-8">
            {[
              { number: '50K+', label: 'Active Users' },
              { number: '500K+', label: 'Applications Sent' },
              { number: '15K+', label: 'Offers Received' },
              { number: '95%', label: 'Satisfaction Rate' }
            ].map((stat, index) => (
              <div key={index} className="text-center p-6 rounded-2xl bg-gradient-to-br from-purple-50 to-blue-50">
                <div className="text-4xl font-bold bg-[#6047f5] bg-clip-text text-transparent mb-2">
                  {stat.number}
                </div>
                <div className="text-gray-600 font-medium">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Our core values
            </h2>
            <p className="text-xl text-gray-600">
              The principles that guide everything we do
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {values.map((value, index) => (
              <div key={index} className="bg-white rounded-2xl p-8 shadow-lg border border-gray-200 hover:shadow-xl transition-all duration-300">
                <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${value.gradient} flex items-center justify-center mb-6 shadow-lg`}>
                  <value.icon className="w-7 h-7 text-white" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-3">{value.title}</h3>
                <p className="text-gray-600 leading-relaxed">{value.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What we do */}
      <section className="py-24 bg-white">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            <div>
              <h2 className="text-4xl font-bold text-gray-900 mb-6">What AutoApply CV does</h2>
              <p className="text-lg text-gray-600 leading-relaxed mb-4">
                Job searching has become a numbers game, and most of the time goes into retyping the same details into
                application forms. AutoApply CV takes that repetitive work off your plate without taking you out of
                control.
              </p>
              <p className="text-lg text-gray-600 leading-relaxed">
                Our <Link to="/auto-apply-chrome-extension" className="text-purple-700 font-semibold hover:underline">auto apply Chrome extension</Link> fills{' '}
                <Link to="/auto-apply-linkedin" className="text-purple-700 font-semibold hover:underline">LinkedIn Easy Apply</Link> forms with answers you have saved and
                checked once, and it also does <Link to="/naukri-auto-apply" className="text-purple-700 font-semibold hover:underline">Naukri auto apply</Link> (answering
                the recruiter chatbot) and <Link to="/indeed-auto-apply" className="text-purple-700 font-semibold hover:underline">Indeed auto apply</Link> for "Easily
                apply" jobs. It
                skips jobs you have already applied to, and it pauses when a question needs a human answer. The dashboard
                tailors your resume for applicant tracking systems and tracks every application from submission to
                interview, so you can see what is actually working.
              </p>
            </div>
            <div>
              <h2 className="text-4xl font-bold text-gray-900 mb-6">How we build it</h2>
              <ul className="space-y-4 text-lg text-gray-600 leading-relaxed">
                <li>
                  <strong className="text-gray-900">Quality over volume.</strong> Targeting filters and daily limits keep
                  applications relevant, because a tailored application beats ten generic ones.
                </li>
                <li>
                  <strong className="text-gray-900">Truthful automation.</strong> Answers come from your answer bank or
                  AI, and when the extension cannot answer a question it asks you instead of guessing.
                </li>
                <li>
                  <strong className="text-gray-900">Transparent results.</strong> Every job ends as submitted, skipped, or
                  paused with a reason, and skipped jobs are never charged.
                </li>
                <li>
                  <strong className="text-gray-900">Fair pricing.</strong> Start free with 3 applications a day, or go
                  unlimited with Starter (₹99 for 7 days). Pro (₹499 a month) adds daily recruiter contacts and
                  Interview Call AI.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Why it exists */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-6">Why AutoApply CV exists</h2>
          <div className="space-y-4 text-lg text-gray-600 leading-relaxed">
            <p>
              If you are looking for a job in India, you probably use more than one site. You search on LinkedIn, you
              refresh Naukri, and you check Indeed. Each site asks the same things again and again. Notice period.
              Expected CTC. Years of experience. Are you willing to relocate? Typing these answers by hand into every
              form takes hours each week, and it leaves little time for the work that actually matters, like preparing
              for interviews or improving your resume.
            </p>
            <p>
              AutoApply CV was built to take the typing off your plate. You save your answers once. The extension then
              fills the forms for you, inside your own browser, on the real job sites, while you stay signed in as
              yourself. You decide which jobs it applies to. You can watch it work, pause it, or stop it at any time.
            </p>
            <p>
              We also wanted pricing that makes sense for job seekers in India. You can start free, pay a small monthly
              amount for unlimited applying, or top up a few rupees at a time if you only apply now and then.
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-24 bg-white">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-4">How it works</h2>
          <p className="text-lg text-gray-600 mb-10 max-w-3xl">
            AutoApply CV has two parts: a Chrome extension and a web dashboard. They work together, as the{' '}
            <Link to="/how-it-works" className="text-purple-700 font-semibold hover:underline">step-by-step setup guide</Link> shows.
          </p>
          <div className="grid md:grid-cols-2 gap-6">
            {[
              {
                step: 'Step 1',
                title: 'Set up your profile and answers',
                description:
                  'In the dashboard, add your resume and fill the screening answer bank: notice period, expected CTC, experience, relocation and similar questions. You can edit any answer later.',
              },
              {
                step: 'Step 2',
                title: 'Choose which jobs to apply to',
                description:
                  'Set filters for job titles and keywords, skills, words to exclude, companies to avoid, experience, location, work mode, date posted and salary. Only jobs that match are applied to.',
              },
              {
                step: 'Step 3',
                title: 'Run the extension on the job site',
                description:
                  'Open LinkedIn, Naukri or Indeed in Chrome. The extension fills the application forms and answers screening questions from your saved answers. New questions are answered by AI from your resume and answers, and saved so you can review them.',
              },
              {
                step: 'Step 4',
                title: 'Track what happened',
                description:
                  'Every job shows up in the Applications tracker as applied, skipped or failed, with the company, title, date and site. You can see exactly what was sent and what was not.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-gray-50 p-6">
                <div className="text-xs font-semibold uppercase tracking-wide text-purple-700">{item.step}</div>
                <h3 className="mt-2 text-xl font-bold text-gray-900">{item.title}</h3>
                <p className="mt-3 text-gray-600 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 grid md:grid-cols-3 gap-6">
            {[
              {
                title: 'LinkedIn',
                description: 'Easy Apply jobs. The extension fills the form, answers screening questions and submits.',
              },
              {
                title: 'Naukri',
                description:
                  "Jobs with Naukri's own Apply button. It also answers Naukri's recruiter chatbot and stays within Naukri's own daily apply limit.",
              },
              {
                title: 'Indeed',
                description:
                  '"Easily apply" jobs only, in the same tab. If Indeed shows a "verify you\'re human" check, the run pauses until you complete it.',
              },
            ].map((site) => (
              <div key={site.title} className="rounded-2xl border border-purple-100 bg-purple-50/40 p-6">
                <h3 className="text-lg font-bold text-gray-900">{site.title}</h3>
                <p className="mt-2 text-gray-600 leading-relaxed">{site.description}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 text-lg text-gray-600 leading-relaxed max-w-4xl">
            Beyond applying, the dashboard includes an <Link to="/features" className="text-purple-700 font-semibold hover:underline">AI resume builder and ATS
            optimisation</Link> that pulls keywords from job descriptions, an AI Assistant that knows your account, and
            recruiter outreach tools that send WhatsApp messages and emails from your own WhatsApp Web and Gmail. Starter
            Connect adds <Link to="/hr-whatsapp-contacts" className="text-purple-700 font-semibold hover:underline">HR WhatsApp contacts</Link>,{' '}
            <Link to="/interview-call-ai" className="text-purple-700 font-semibold hover:underline">Interview Call AI</Link> and the Upwork Proposal Copilot.
          </p>
        </div>
      </section>

      {/* Principles */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-4">Our principles</h2>
          <p className="text-lg text-gray-600 mb-10 max-w-3xl">
            These are the rules we follow when we decide how the product should behave.
          </p>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                title: 'You stay in control',
                points: [
                  'The extension runs in your own browser, signed in as you. It is not a bot running on a server.',
                  'It works at a human pace, with pauses between jobs.',
                  'You can pause or stop a run at any time and review or edit your answers.',
                  'It applies only to jobs that match your filters, and can skip external-apply jobs if you want Easy Apply only.',
                  'The Upwork Proposal Copilot never submits for you. You review and submit each proposal yourself.',
                ],
              },
              {
                title: 'Honest billing',
                points: [
                  'Only a successful submission counts, as 1 free daily apply or 1 Hire.',
                  'Skipped jobs cost nothing: external apply only, already applied, or a validation error.',
                  'A run you stop before it submits costs nothing.',
                  'Starter is a one-time payment for 7 days. Pro and Max are paid monthly, or yearly at the price of 10 months. Cancel anytime and keep access until the paid period ends.',
                  'Prices are shown in rupees on the pricing page before you pay.',
                ],
              },
              {
                title: 'Privacy first',
                points: [
                  'We never ask for or store your LinkedIn, Naukri or Indeed password as an individual user.',
                  'Recruiter messages are sent from your own WhatsApp Web or Gmail, not from our servers.',
                  'Recruiter contacts come from public LinkedIn hiring posts, and recruiters can ask to be removed.',
                  'Agency team plans can save candidate logins only with consent, and they are stored encrypted.',
                ],
              },
            ].map((principle) => (
              <div key={principle.title} className="bg-white rounded-2xl p-6 shadow-lg border border-gray-200">
                <h3 className="text-xl font-bold text-gray-900 mb-4">{principle.title}</h3>
                <ul className="space-y-3 text-gray-600 leading-relaxed">
                  {principle.points.map((point) => (
                    <li key={point} className="flex items-start gap-3">
                      <span className="mt-2 h-2 w-2 rounded-full bg-purple-500 flex-shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-10 text-lg text-gray-600 leading-relaxed max-w-4xl">
            One more honest note. Every job site has its own rules, and we cannot promise that a site will never restrict
            an account. We recommend keeping daily volumes reasonable. AutoApply CV helps you apply faster and more
            consistently, but it cannot promise interviews or offers. Your profile, your resume and the roles you choose
            still matter most.
          </p>
        </div>
      </section>

      {/* Plans at a glance */}
      <section className="py-24 bg-white">
        <div className="max-w-6xl mx-auto px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 mb-10">Plans at a glance</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                name: 'Free',
                price: '₹0',
                description: '3 auto-applies per day, plus 30 free recruiter messages when you sign up.',
              },
              {
                name: 'Starter',
                price: '₹99 for 7 days',
                description:
                  'Unlimited auto-apply on LinkedIn, Naukri and Indeed, unlimited recruiter outreach, the AI Assistant, AI resume tools and WhatsApp support.',
              },
              {
                name: 'Pro',
                price: '₹499 / month',
                description:
                  'Everything in Starter, plus the full list of HR contacts matching your roles, Interview Call AI and the Upwork Proposal Copilot.',
              },
              {
                name: 'Hires',
                price: '₹1 = 1 Hire',
                description:
                  'Pay as you go, with a minimum top-up of ₹49. 1 Hire per successful application or recruiter message.',
              },
            ].map((plan) => (
              <div key={plan.name} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-gray-50 p-6">
                <div className="text-xs font-semibold uppercase tracking-wide text-purple-700">{plan.name}</div>
                <div className="mt-2 text-2xl font-bold text-gray-900">{plan.price}</div>
                <p className="mt-3 text-gray-600 leading-relaxed">{plan.description}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 text-lg text-gray-600 leading-relaxed max-w-4xl">
            See <Link to="/pricing" className="text-purple-700 font-semibold hover:underline">full pricing</Link>, including yearly plans. Placement agencies and career
            coaches can use <Link to="/recruitment-agency" className="text-purple-700 font-semibold hover:underline">team plans for recruitment agencies</Link> to manage many
            candidates from one dashboard. Write to{' '}
            <a href="mailto:partners@autoapplycv.in" className="text-purple-700 font-semibold hover:underline">
              partners@autoapplycv.in
            </a>{' '}
            to talk about a team plan. For setup problems, the <Link to="/help-center" className="text-purple-700 font-semibold hover:underline">help center</Link> has
            step-by-step fixes. For anything else, reach us at{' '}
            <a href="mailto:help@autoapplycv.in" className="text-purple-700 font-semibold hover:underline">
              help@autoapplycv.in
            </a>
            .
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-[#6047f5] text-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <h2 className="text-4xl lg:text-5xl font-bold mb-6">
            Join our growing community
          </h2>
          
          <p className="text-xl text-purple-100 mb-12">
            Be part of 50,000+ engineers transforming their careers
          </p>

          <button 
            onClick={() => navigate('/pricing')}
            className="px-10 py-5 bg-white text-purple-700 rounded-xl font-bold text-lg hover:bg-gray-100 shadow-2xl hover:-translate-y-px transition-all duration-200"
          >
            Get Started Today
          </button>
        </div>
      </section>
    </div>
  );
}
