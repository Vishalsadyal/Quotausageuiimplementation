import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  Zap, 
  FileText, 
  Target, 
  BarChart3, 
  MessageSquare,
  Star,
  Check,
  TrendingUp,
  Users,
  Clock,
  Shield,
  Sparkles,
  Phone,
  Mic
} from 'lucide-react';
import { MediaSlot } from '../components/marketing/MediaSlot';
import { HeroQuickStart } from '../components/HeroQuickStart';
import { useExtensionStore } from '../hooks/useExtensionStore';
import { ExtensionBrowserNote } from '../components/ExtensionBrowserNote';
import { InstagramReelsSlider } from '../components/marketing/InstagramReelsSlider';
import { ExtensionScreens } from '../components/marketing/ExtensionScreens';
import { GuideBanner, guideThemeFor } from '../components/marketing/GuideBanner';
import { ReviewsMarquee } from '../components/marketing/ReviewsMarquee';
import { ChromeLogo, EdgeLogo } from '../components/BrowserLogos';
import { FaqList } from '../components/marketing/FaqList';
import { HOME_FAQS } from '../seo/featureFaqs';

export default function Home() {
  const navigate = useNavigate();
  const extensionStore = useExtensionStore();
  const mediaAssets = {
    heroVideoSrc: '/uploads/resumes/AutoApplyMax.mp4',
    heroImageSrc: '',
    valueImageSrc: '/marketing/value-dashboard.png',
    reliabilityEvidenceImageSrc: '/marketing/reliability-evidence.webp',
  };

  const extensionDemo = {
    name: 'AutoApplyCV',
    version: 'v1.5',
    status: 'Active',
    runningLabel: 'Running...',
    applied: 47,
    skipped: 12,
    progressLabel: 'Applying to jobs...',
    progressPct: 78,
    activity: [
      { label: 'Software Engineer - Google', time: 'Just now' },
      { label: 'Full Stack Dev - Microsoft', time: '2m ago' },
      { label: 'Frontend Engineer - Meta', time: '5m ago' },
    ],
  };

  const ExtensionDemoCard = ({ className = '' }: { className?: string }) => (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className={`glass backdrop-blur-md rounded-3xl shadow-2xl p-4 sm:p-6 border border-white/50 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-sm">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" className="w-full h-full">
              <rect width="24" height="24" rx="6" fill="url(#ext-grad)"></rect>
              <path
                d="M7 12L10 15L17 8"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              ></path>
              <defs>
                <linearGradient id="ext-grad" x1="0" y1="0" x2="24" y2="24">
                  <stop stopColor="#0a66c2"></stop>
                  <stop offset="1" stopColor="#378fe9"></stop>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold text-gray-900">{extensionDemo.name}</span>
              <span className="text-xs font-semibold text-gray-500">{extensionDemo.version}</span>
            </div>
            <div className="text-xs text-gray-600">LinkedIn · Naukri · Indeed</div>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
          {extensionDemo.status}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl bg-white/75 border border-white/60 px-3 py-3">
          <div className="text-[11px] text-gray-600 font-semibold">Status</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="text-sm font-bold text-emerald-700">{extensionDemo.runningLabel}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-white/75 border border-white/60 px-3 py-3 text-center">
          <div className="text-2xl font-extrabold text-gray-900 leading-none">{extensionDemo.applied}</div>
          <div className="text-[11px] text-gray-600 font-semibold">Applied</div>
        </div>

        <div className="rounded-2xl bg-white/75 border border-white/60 px-3 py-3 text-center">
          <div className="text-2xl font-extrabold text-gray-900 leading-none">{extensionDemo.skipped}</div>
          <div className="text-[11px] text-gray-600 font-semibold">Skipped</div>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between text-xs text-gray-700">
          <span className="font-semibold">{extensionDemo.progressLabel}</span>
          <span className="font-bold">{extensionDemo.progressPct}%</span>
        </div>
        <div className="mt-2 h-2.5 rounded-full bg-gray-200/70 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            whileInView={{ width: `${extensionDemo.progressPct}%` }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
            className="h-full rounded-full bg-gradient-to-r from-[#0a66c2] to-[#378fe9]"
          />
        </div>
      </div>

      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.35 }}
        variants={{
          hidden: { opacity: 0, y: 6 },
          show: { opacity: 1, y: 0, transition: { delayChildren: 0.2, staggerChildren: 0.08 } },
        }}
        className="mt-5 space-y-2"
      >
        {extensionDemo.activity.map((item) => (
          <motion.div
            key={item.label}
            variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
            className="flex items-center justify-between gap-3 rounded-2xl bg-white/75 border border-white/60 px-3 py-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-emerald-600 shrink-0"
              >
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
              <span className="text-xs font-semibold text-gray-800 truncate">{item.label}</span>
            </div>
            <span className="text-[11px] font-semibold text-gray-500 shrink-0">{item.time}</span>
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );

  const features = [
    {
      icon: Zap,
      title: 'Auto Apply on LinkedIn, Naukri & Indeed',
      description: 'One Chrome extension applies to LinkedIn Easy Apply, Naukri (own Apply) and Indeed "Easily apply" jobs using your filters.',
      gradient: 'from-purple-600 to-indigo-600'
    },
    {
      icon: Phone,
      title: 'Recruiter Outreach & HR WhatsApp Contacts',
      description: 'Message recruiters from LinkedIn hiring posts on WhatsApp or email. Pro adds the full list of recruiter contacts matching your roles, with new ones emailed every morning.',
      gradient: 'from-emerald-500 to-teal-500'
    },
    {
      icon: Mic,
      title: 'Interview Call AI',
      description: 'Keep it open during an interview call and see short answers from your own notes. Works with Zoom, Meet, Teams or phone. Included in Pro.',
      gradient: 'from-amber-500 to-orange-500'
    },
    {
      icon: FileText,
      title: 'AI Resume Builder & Tailor',
      description: 'Build and customize ATS-friendly resumes for each role with AI optimization',
      gradient: 'from-blue-500 to-cyan-500'
    },
    {
      icon: Target,
      title: 'Smart Job Matching',
      description: 'Get compatibility scores based on your skills and experience',
      gradient: 'from-purple-500 to-pink-500'
    },
    {
      icon: BarChart3,
      title: 'Job Application Tracker',
      description: 'Track every application stage with our Kanban-style job tracker',
      gradient: 'from-green-500 to-emerald-500'
    },
    {
      icon: MessageSquare,
      title: 'Interview Prep',
      description: 'Practice with AI-generated questions and feedback',
      gradient: 'from-orange-500 to-red-500'
    },
    {
      icon: TrendingUp,
      title: 'Analytics & Insights',
      description: 'Track callback rates, velocity, and career progress',
      gradient: 'from-indigo-500 to-blue-500'
    },
    {
      icon: Users,
      title: 'Coach Workspace',
      description: 'Collaborate with coaches or manage multiple clients',
      gradient: 'from-pink-500 to-rose-500'
    }
  ];

  const testimonials = [
    {
      name: 'Sarah Chen',
      role: 'Senior SDE',
      company: 'Google',
      image: '',
      content: 'Increased my interview callbacks by 3x in just 2 weeks!'
    },
    {
      name: 'Michael Rodriguez',
      role: 'Full Stack Dev',
      company: 'Meta',
      image: '',
      content: 'The AI resume tailoring saved me hours. Worth every penny!'
    },
    {
      name: 'Emily Watson',
      role: 'Software Engineer',
      company: 'Amazon',
      image: '',
      content: 'Got 4 FAANG offers using AutoApply CV. Simply amazing!'
    }
  ];

  const switchReasons = [
    {
      icon: Clock,
      title: 'Page-ready submission guard',
      description: 'AutoApply CV waits for the LinkedIn Easy Apply modal, the Naukri chatbot, or the Indeed form to be ready before answering and submitting.',
    },
    {
      icon: Shield,
      title: 'Duplicate prevention by job ID + URL',
      description: 'Recently attempted and already-submitted jobs are skipped automatically to avoid repeated loops.',
    },
    {
      icon: MessageSquare,
      title: 'Actionable validation feedback',
      description: 'If a field fails (for example decimal/number format), run pauses and sends exact fix prompts to dashboard.',
    },
  ];

  const comparisonRows = [
    {
      area: 'Page stability',
      legacy: 'Attempts while job card/modal is still loading',
      modern: 'Waits for stable form state before next action',
    },
    {
      area: 'Repeat protection',
      legacy: 'May revisit same jobs after refresh',
      modern: 'Dedupes by applied cache, job ID, and retry cooldown',
    },
    {
      area: 'Skip visibility',
      legacy: 'Generic skipped status',
      modern: 'Exact reason codes: external apply, cache hit, required input, validation',
    },
    {
      area: 'Human control',
      legacy: 'Limited recovery when forms fail',
      modern: 'Auto-pause and resume after user answer sync from dashboard',
    },
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-32 text-[#f8f7ff] bg-[radial-gradient(circle_at_8%_15%,rgba(114,87,255,.35),transparent_26%),radial-gradient(circle_at_92%_82%,rgba(200,255,98,.14),transparent_24%),linear-gradient(145deg,#17142e_0%,#211947_52%,#111025_100%)]">
        <div className="absolute inset-0 opacity-[.08] bg-[linear-gradient(rgba(255,255,255,.22)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.22)_1px,transparent_1px)] bg-[size:52px_52px]"></div>
        <div className="absolute w-[520px] h-[520px] rounded-full bg-[#8068ff] opacity-40 blur-[100px] -bottom-[370px] left-[43%] pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto px-6 lg:px-8 relative">
          <div className="grid lg:grid-cols-2 gap-12 items-stretch">
            {/* Left Column */}
            <div className="space-y-8 self-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[#c8ff62] bg-[rgba(200,255,98,.08)] border border-[rgba(200,255,98,.18)] text-sm font-semibold">
                <Sparkles className="w-4 h-4" />
                Trusted by 50,000+ Engineers
              </div>
              
              <h1 className="text-5xl lg:text-7xl font-bold text-white leading-[1.02]">
                Free Auto Apply {' '}
                <br />
                <span className="text-[#c8ff62]">
                  LinkedIn, Naukri
                </span>{' '}
                &amp; Indeed
              </h1>
              
              <p className="text-xl text-[#bdb8d4] leading-relaxed">
                One job search assistant that auto-applies on LinkedIn Easy Apply, Naukri and Indeed, messages recruiters on WhatsApp and email, gives you direct HR contacts and live interview answers, and tracks every application in one dashboard. Free to start with 3 auto-applies a day.
              </p>

              <p className="text-base text-[#bdb8d4]">
                {/* Descriptive link text on purpose: "LinkedIn apply bot" should point to /auto-apply-linkedin,
                    not the homepage (they were competing for the same searches). */}
                New here? See the{' '}
                <Link to="/auto-apply-linkedin" className="font-semibold text-[#c8ff62] underline-offset-4 hover:underline">
                  LinkedIn apply bot
                </Link>
                ,{' '}
                <Link to="/naukri-auto-apply" className="font-semibold text-[#c8ff62] underline-offset-4 hover:underline">
                  Naukri auto apply
                </Link>
                ,{' '}
                <Link to="/indeed-auto-apply" className="font-semibold text-[#c8ff62] underline-offset-4 hover:underline">
                  Indeed auto apply
                </Link>
                ,{' '}
                <Link to="/hr-whatsapp-contacts" className="font-semibold text-[#c8ff62] underline-offset-4 hover:underline">
                  HR WhatsApp contacts
                </Link>{' '}
                and{' '}
                <Link to="/interview-call-ai" className="font-semibold text-[#c8ff62] underline-offset-4 hover:underline">
                  Interview Call AI
                </Link>
                , or read the{' '}
                <Link to="/blog" className="font-semibold text-[#c8ff62] underline-offset-4 hover:underline">
                  auto apply guides
                </Link>
                .
              </p>

              <button
                onClick={() => document.getElementById('demo-video')?.scrollIntoView({ behavior: 'smooth' })}
                className="text-sm font-semibold text-[#c8ff62] hover:text-white underline-offset-4 hover:underline"
              >
                See Auto Apply Demo ↓
              </button>

              {/* Stats */}
              <div className="flex items-center gap-8 pt-4">
                {[
                  { value: '50K+', label: 'Active Users' },
                  { value: '3x', label: 'More Interviews' },
                  { value: '60%', label: 'Faster Results' }
                ].map((stat, index) => (
                  <div key={index}>
                    <div className="text-3xl font-bold text-[#c8ff62]">
                      {stat.value}
                    </div>
                    <div className="text-sm text-[#bdb8d4]">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column */}
            <div className="relative">
              <div className="relative z-10 h-full flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-white">Get your job matches in 30 seconds</h2>
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[rgba(200,255,98,.08)] border border-[rgba(200,255,98,.18)] text-xs font-semibold text-[#c8ff62]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c8ff62] animate-pulse" />
                    Free to start
                  </span>
                </div>

                <HeroQuickStart />

                {/* What happens next */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { icon: Target, title: 'Matches roles', text: 'Finds jobs that fit your profile' },
                    { icon: FileText, title: 'Tailors resume', text: 'ATS-ready for every job' },
                    { icon: Zap, title: 'Auto-applies', text: 'LinkedIn, Naukri & Indeed' },
                  ].map((item) => (
                    <div key={item.title} className="rounded-xl border border-white/10 bg-white/[0.06] backdrop-blur-md p-3 hover:border-[rgba(200,255,98,.3)] transition-colors">
                      <span className="w-8 h-8 mb-2 rounded-lg bg-[#c8ff62] flex items-center justify-center">
                        <item.icon className="w-4 h-4 text-[#17142e]" />
                      </span>
                      <div className="text-sm font-bold text-white">{item.title}</div>
                      <div className="text-xs text-[#bdb8d4] leading-snug">{item.text}</div>
                    </div>
                  ))}
                </div>

                {/* Live activity */}
                <div className="rounded-xl border border-white/10 bg-white/[0.06] backdrop-blur-md px-4 py-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#bdb8d4]">Recently applied by the agent</span>
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-[#c8ff62] opacity-75 animate-ping"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#c8ff62]"></span>
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {extensionDemo.activity.map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-3 text-xs">
                        <span className="flex items-center gap-2 min-w-0 font-semibold text-white">
                          <Check className="w-3.5 h-3.5 text-[#c8ff62] shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="text-[#8f89a8] shrink-0">{item.time}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#bdb8d4]">
                  <span className="flex items-center gap-1"><Shield className="w-3.5 h-3.5 text-[#c8ff62]" /> No credit card</span>
                  <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#c8ff62]" /> Takes 30 seconds</span>
                  <span className="flex items-center gap-1"><Star className="w-3.5 h-3.5 text-[#c8ff62]" /> 30 free recruiter messages</span>
                </div>
              </div>
              {/* Decorative blurs */}
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#8068ff] rounded-full blur-3xl opacity-30 animate-pulse-slow"></div>
              <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-[#c8ff62] rounded-full blur-3xl opacity-15 animate-float"></div>
            </div>
          </div>
        </div>
      </section>

      {/* Demo Video */}
      <section id="demo-video" className="py-20 bg-white scroll-mt-20">
        <div className="max-w-5xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-4xl font-bold text-gray-900 mb-3">See AutoApply CV in action</h2>
            <p className="text-lg text-gray-600">Watch the extension apply to LinkedIn Easy Apply jobs on its own. The same extension runs on Naukri and Indeed.</p>
          </div>
          <div className="rounded-3xl overflow-hidden shadow-premium-lg border-8 border-white">
            <MediaSlot
              videoSrc={mediaAssets.heroVideoSrc}
              imageSrc={mediaAssets.heroImageSrc}
              className="w-full aspect-video object-cover"
              placeholderTitle="Demo video"
              placeholderHint="Add a 8-12s product clip (recommended) or dashboard screenshot."
              autoPlay
              loop
              muted
              videoControls={false}
            />
          </div>
        </div>
      </section>

      {/* Trust Logos */}
      <section className="py-12 bg-white border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <p className="text-center text-sm text-gray-600 mb-8 font-semibold">
            ENGINEERS FROM TOP COMPANIES TRUST US
          </p>
          <div className="flex flex-wrap justify-center items-center gap-x-12 gap-y-8">
            {['Google', 'Meta', 'Amazon', 'Microsoft', 'Apple', 'Netflix'].map((company) => (
              <div key={company} className="flex items-center gap-2.5 text-2xl font-bold text-gray-800">
                <img
                  src={`/logos/companies/${company.toLowerCase()}.svg`}
                  alt=""
                  aria-hidden="true"
                  width={28}
                  height={28}
                  loading="lazy"
                  decoding="async"
                  className="w-7 h-7 object-contain"
                />
                {company}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Reliability Positioning */}
      <section className="relative overflow-hidden py-24 text-white bg-[#151226]">
        <div className="absolute inset-0 opacity-[.06] bg-[linear-gradient(rgba(255,255,255,.22)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.22)_1px,transparent_1px)] bg-[size:52px_52px] pointer-events-none"></div>
        <div className="absolute w-[460px] h-[460px] rounded-full bg-[#6047f5] opacity-25 blur-[110px] -top-[260px] right-[8%] pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-6 lg:px-8 relative">
          <div className="text-center mb-14">
            <div className="inline-block px-4 py-2 rounded-full text-[#c4b5fd] bg-[rgba(139,92,246,.12)] border border-[rgba(139,92,246,.22)] font-semibold text-sm mb-5">
              Why Users Switch
            </div>
            <h2 className="text-4xl lg:text-5xl font-bold text-white mb-4">
              How is AutoApply CV different from mass apply bots?
            </h2>
            <p className="text-xl text-[#bdb8d4] max-w-4xl mx-auto">
              If you are comparing LiftmyCV, LazyApply, and other auto apply tools, focus on control quality:
              page waits, duplicate protection, and clear error routing.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-10">
            {switchReasons.map((item, index) => (
              <div
                key={item.title}
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-7 backdrop-blur-sm hover:border-[rgba(200,255,98,.3)] hover:-translate-y-0.5 transition-all duration-200"
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center mb-5 ${
                    index === 1
                      ? 'bg-[#c8ff62] text-[#17142e] shadow-[0_10px_24px_rgba(143,190,56,.2)]'
                      : 'bg-[linear-gradient(135deg,#8b5cf6,#a855f7)] text-white shadow-[0_10px_24px_rgba(139,92,246,.25)]'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">{item.title}</h3>
                <p className="text-[#bdb8d4] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>

          <div className="md:hidden grid gap-4">
            {comparisonRows.map((row) => (
              <div key={row.area} className="rounded-xl border border-white/10 bg-white/[0.05] p-4">
                <p className="font-semibold text-white mb-2">{row.area}</p>
                <p className="text-sm text-[#8f89a8] mb-1">Typical Mass-Apply</p>
                <p className="text-sm text-[#bdb8d4] mb-3">{row.legacy}</p>
                <p className="text-sm text-[#c8ff62] mb-1 font-semibold">AutoApply CV</p>
                <p className="text-sm text-white">{row.modern}</p>
              </div>
            ))}
          </div>

          <div className="hidden md:block rounded-2xl border border-white/10 overflow-hidden bg-white/[0.03]">
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="bg-white/[0.06] border-b border-white/10 text-xs uppercase tracking-wider text-[#bdb8d4]">
                <tr>
                  <th scope="col" className="px-5 py-3.5 font-bold">Decision Area</th>
                  <th scope="col" className="px-5 py-3.5 font-bold border-l border-white/10">Typical Mass-Apply</th>
                  <th scope="col" className="px-5 py-3.5 font-bold border-l border-white/10 text-[#c8ff62]">AutoApply CV</th>
                </tr>
              </thead>
              <tbody className="text-sm align-top">
                {comparisonRows.map((row) => (
                  <tr key={row.area}>
                    <th scope="row" className="px-5 py-4 font-semibold text-white border-b border-white/5">{row.area}</th>
                    <td className="px-5 py-4 text-[#8f89a8] border-l border-b border-white/5">{row.legacy}</td>
                    <td className="px-5 py-4 text-white bg-[rgba(200,255,98,.04)] border-l border-b border-white/5">{row.modern}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 rounded-2xl overflow-hidden border border-white/10 bg-white shadow-[0_30px_70px_rgba(4,3,14,.45)]">
            <MediaSlot
              imageSrc={mediaAssets.reliabilityEvidenceImageSrc}
              srcSet="/marketing/reliability-evidence-960.webp 960w, /marketing/reliability-evidence.webp 1280w"
              sizes="(min-width: 1024px) 968px, 100vw"
              width={1280}
              height={714}
              className="w-full h-auto max-h-[540px] object-cover md:object-contain bg-[#f8f7fb]"
              alt="AutoApply CV Reliability, Modal Check and Duplicate Prevention Guardrails"
              placeholderTitle="Reliability evidence image"
              placeholderHint="Live verification logs showing modal check, duplicate prevention, and human pacing."
            />
          </div>
        </div>
      </section>

      {/* Value Proposition */}
      <section className="py-24 bg-gradient-to-br from-purple-50 to-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center [&>*]:min-w-0">
            <div>
              <div className="inline-block px-4 py-2 bg-purple-100 rounded-full text-purple-700 font-semibold text-sm mb-6">
                Why Choose Us
              </div>
              <h2 className="text-4xl lg:text-5xl font-bold text-gray-900 mb-6">
                Why do job seekers choose{' '}
                <span className="bg-[#6047f5] bg-clip-text text-transparent">
                  AutoApply CV
                </span>
                ?
              </h2>
              <p className="text-xl text-gray-600 leading-relaxed mb-8">
                We help software engineers run smarter job search automation across LinkedIn, Naukri and Indeed, reach recruiters directly on WhatsApp and email, and get live help in interview calls.
              </p>
              <div className="space-y-4">
                {[
                  'Save 15+ hours per week on applications',
                  '3x more interview callbacks on average',
                  'Track everything in one organized dashboard',
                  'AI-powered resume optimization for each job'
                ].map((benefit, index) => (
                  <div key={index} className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-gray-700 text-lg">{benefit}</span>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => navigate('/features')}
                className="mt-8 px-8 py-4 bg-[#6047f5] text-white rounded-xl font-semibold hover:shadow-xl hover:-translate-y-px transition-all duration-200 inline-flex items-center gap-2"
              >
                Explore All Features
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <ExtensionDemoCard />
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24 bg-[#f8f7fb] border-y border-[#e6e3ee]">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-block px-4 py-2 rounded-full bg-[#eeeaff] border border-[#ddd6fe] text-[#4932cf] font-semibold text-sm mb-6">
              Features
            </div>
            <h2 className="text-4xl lg:text-5xl font-bold text-[#17152b] mb-4">
              What can AutoApply CV automate in your job search?
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              From auto apply on LinkedIn, Naukri and Indeed to recruiter outreach, Interview Call AI, resume optimization and application tracking, built specifically for software engineers
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <div
                key={index}
                className="group relative bg-white rounded-2xl p-7 border border-[#e6e3ee] hover:border-[#c9bfff] hover:-translate-y-1 hover:shadow-[0_24px_60px_rgba(35,27,66,.1)] transition-all duration-300"
              >
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center mb-6 transition-transform duration-300 group-hover:scale-105 ${
                    index % 2 === 1
                      ? 'bg-[#c8ff62] text-[#17142e]'
                      : 'bg-[linear-gradient(135deg,#8b5cf6,#a855f7)] text-white'
                  }`}
                >
                  <feature.icon className="w-6 h-6" />
                </div>
                <span aria-hidden="true" className="absolute top-7 right-7 text-sm font-extrabold text-[#6b6585]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="text-xl font-bold text-[#17152b] mb-3">{feature.title}</h3>
                <p className="text-gray-600 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Chrome Extensions Section */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-block px-4 py-2 rounded-full bg-[#eeeaff] border border-[#ddd6fe] text-[#4932cf] font-semibold text-sm mb-6">
              Chrome Extensions
            </div>
            <h2 className="text-4xl lg:text-5xl font-bold text-[#17152b] mb-4">
              One Chrome extension for LinkedIn, Naukri and Indeed auto apply
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Install directly from the Chrome Web Store — no ZIP files, no developer mode, no load unpacked.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-8 items-stretch">
            <div className="relative overflow-hidden rounded-[20px] p-8 sm:p-10 text-white bg-[linear-gradient(140deg,#17142e_0%,#261b52_58%,#131126_100%)] shadow-[0_24px_60px_rgba(35,27,66,.25)] flex flex-col">
              <div className="absolute w-72 h-72 rounded-full bg-[#8068ff] opacity-30 blur-[90px] -top-24 -right-16 pointer-events-none"></div>
              <div className="relative w-14 h-14 rounded-2xl bg-[#c8ff62] flex items-center justify-center mb-6 shadow-[0_0_24px_rgba(200,255,98,.25)]">
                <Zap className="w-7 h-7 text-[#17142e]" />
              </div>
              <h3 className="relative text-2xl font-bold text-white mb-2">AutoApply CV Chrome Extension</h3>
              <div className="relative flex-1 mb-8 space-y-4 text-[#bdb8d4] text-lg leading-relaxed">
                <p>
                  One extension for LinkedIn Easy Apply, Naukri and Indeed. It opens a sidebar on each site, fills
                  application forms and Naukri's recruiter chatbot from your screening answers, sends WhatsApp and
                  email outreach to recruiters, and tracks every submission.
                </p>
                <p>
                  Save your answers once (experience, notice period, expected salary, work authorization) and they
                  are filled on every form. It applies at a human pace, skips jobs you have already applied to, and
                  you can start, pause or stop at any time. Every application and recruiter message shows up
                  in your dashboard, so you always know what was sent and where to follow up.
                </p>
              </div>
              <div className="relative flex flex-col sm:flex-row gap-3">
                <Link
                  to="/auto-apply-chrome-extension"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#c8ff62] px-6 py-3 font-bold text-[#17142e] hover:bg-[#baf34e] hover:shadow-[0_14px_30px_rgba(156,207,60,.28)] hover:-translate-y-px transition-all duration-200"
                >
                  Extension page
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href={extensionStore.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/[0.06] px-6 py-3 font-bold text-white hover:bg-white/[0.12] hover:border-white/40 transition-all duration-200"
                >
                  {extensionStore.browser === 'edge' ? <EdgeLogo className="w-5 h-5" /> : <ChromeLogo className="w-5 h-5" />}
                  Install from {extensionStore.browser === 'edge' ? 'Edge Add-ons' : 'Web Store'}
                </a>
              </div>
              <ExtensionBrowserNote store={extensionStore} tone="dark" className="relative mt-3" />
            </div>

            {/* Right: store promo tile + what you get */}
            <div className="flex flex-col gap-5">
              <div className="rounded-[20px] overflow-hidden border border-[#e6e3ee] bg-white shadow-[0_24px_60px_rgba(35,27,66,.12)]">
                <img
                  src="/marketing/screens/promo-marquee.webp"
                  alt="AutoApply CV Chrome extension: AI-powered LinkedIn auto apply copilot with 47 jobs applied"
                  width={1400}
                  height={560}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-auto block"
                />
              </div>
              <div className="grid grid-cols-2 gap-4 flex-1">
                {[
                  { icon: Target, title: '3 job sites', text: 'LinkedIn, Naukri and Indeed in one extension' },
                  { icon: MessageSquare, title: 'Recruiter outreach', text: 'WhatsApp and email to HR from the sidebar' },
                  { icon: Shield, title: 'Safe pacing', text: 'Human-like delays and duplicate skipping' },
                  { icon: BarChart3, title: 'Every apply tracked', text: 'Synced to your dashboard automatically' },
                ].map((item) => (
                  <div key={item.title} className="rounded-2xl border border-[#e6e3ee] bg-[#f8f7fb] p-4">
                    <span className="w-9 h-9 rounded-xl bg-[#eeeaff] text-[#6047f5] flex items-center justify-center mb-3">
                      <item.icon className="w-4.5 h-4.5" />
                    </span>
                    <div className="font-bold text-[#17152b] text-[15px]">{item.title}</div>
                    <div className="mt-1 text-[13px] text-gray-600 leading-relaxed">{item.text}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Real extension screenshots */}
          <div className="mt-16">
            <h3 className="text-2xl lg:text-3xl font-bold text-[#17152b] text-center mb-8">
              See the extension at work
            </h3>
            <ExtensionScreens />
          </div>
        </div>
      </section>

      {/* Instagram: "Follow us" block until reels are detected, then the reels slider */}
      <InstagramReelsSlider />

      {/* Blog Section */}
      <section className="py-24 bg-[#f8f7fb] border-y border-[#e6e3ee]">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-block px-4 py-2 rounded-full bg-[#eeeaff] border border-[#ddd6fe] text-[#4932cf] font-semibold text-sm mb-5">
              Blog
            </div>
            <h2 className="text-4xl font-bold text-[#17152b] mb-4">
              Free guides to auto apply, ATS resumes and recruiter outreach
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Learn how to auto apply with quality controls, improve your resume for ATS, and track outcomes to get more interviews.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              { title: 'Which Auto Apply Tool Actually Works? A 7-Point Checklist', to: '/blog/which-auto-apply-tool-actually-works' },
              { title: 'The #1 Auto Apply Extension in Chrome', to: '/blog/no-1-auto-apply-extension-available-in-chrome' },
              { title: 'What Does "Auto-Applied" Mean? (LinkedIn, Naukri, Job Portals)', to: '/blog/what-does-auto-applied-mean' },
              { title: 'LetMeApply, ApplyVia & Robot Apply Alternative (Free)', to: '/blog/letmeapply-applyvia-robot-apply-alternative' },
              { title: 'LinkedIn Auto Apply vs HR Outreach', to: '/blog/best-linkedin-extension-hr-outreach-vs-auto-apply' },
              { title: 'How to Auto Apply on Naukri: Step-by-Step Guide', to: '/blog/naukri-auto-apply-step-by-step-guide' },
              { title: 'Indeed Auto Apply: Easily Apply Jobs in India', to: '/blog/indeed-auto-apply-easily-apply-jobs-india' },
              { title: 'LinkedIn vs Naukri vs Indeed: Auto Apply Jobs in India', to: '/blog/linkedin-vs-naukri-vs-indeed-auto-apply-jobs-india' },
              { title: 'HR WhatsApp Number for Jobs: How to Message Recruiters', to: '/blog/hr-whatsapp-number-for-job-message-recruiters' },
              { title: 'AI Interview Assistant: Using It in Live Interviews', to: '/blog/ai-interview-assistant-live-interview-guide' },
              { title: 'Auto Apply Resume Tips: ATS Keywords Without Sounding Fake', to: '/blog/auto-apply-resume-tips-ats-keywords' },
            ].slice(0, 9).map((guide, index) => (
              <Link
                key={guide.to}
                to={guide.to}
                className="group flex flex-col p-[18px] bg-white rounded-2xl border border-[#e6e3ee] shadow-[0_8px_24px_rgba(17,24,39,.05)] hover:-translate-y-1 hover:shadow-[0_24px_60px_rgba(35,27,66,.12)] transition-all duration-200"
              >
                <GuideBanner
                  theme={guideThemeFor(`${guide.to} ${guide.title}`)}
                  label={`Guide ${String(index + 1).padStart(2, '0')}`}
                  className="h-36 mb-5"
                />
                <h3 className="text-lg font-bold text-[#17152b] mb-3 px-1">{guide.title}</h3>
                <p className="mt-auto px-1 text-[#6047f5] font-semibold inline-flex items-center gap-2">
                  Read now
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </p>
              </Link>
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <Link
              to="/blog"
              className="inline-flex items-center gap-2 rounded-xl bg-[#17142e] px-6 py-3 font-bold text-white hover:bg-[#6047f5] hover:-translate-y-px transition-all duration-200"
            >
              View all blogs
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-24 bg-[#f7f9fc] border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-block px-4 py-2 bg-blue-50 rounded-full text-blue-700 font-semibold text-sm mb-6">
              Success Stories
            </div>
            <h2 className="text-4xl lg:text-5xl font-bold text-gray-900 mb-4">
              Join thousands of successful engineers
            </h2>
            <p className="text-xl text-gray-600">
              Real results from real people using AutoApply CV
            </p>
          </div>

        </div>
        <ReviewsMarquee
          fallback={testimonials.map((t) => ({
            id: t.name,
            name: t.name,
            subtitle: `${t.role} · ${t.company}`,
            rating: 5,
            text: t.content,
          }))}
        />
      </section>

      {/* FAQ (same list as the FAQPage JSON-LD in seoConfig) */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 grid lg:grid-cols-3 gap-10 lg:gap-16 [&>*]:min-w-0">
          {/* Left (1/3 on large screens): heading, intro and links. Stacks above the list on mobile. */}
          <div className="text-center lg:text-left lg:sticky lg:top-24 lg:self-start">
            <div className="inline-block px-4 py-2 bg-purple-50 rounded-full text-purple-700 font-semibold text-sm mb-6">
              FAQ
            </div>
            <h2 className="text-4xl lg:text-5xl font-bold text-gray-900">Questions about auto apply</h2>
            <p className="mt-5 text-lg text-gray-600 leading-relaxed">
              Pricing, supported job sites, account safety and how screening questions are answered, in short.
            </p>
            <Link to="/faq" className="mt-6 inline-flex items-center gap-2 font-semibold text-[#6047f5] hover:underline">
              More answers in the FAQ
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/blog/what-does-auto-applied-mean" className="mt-3 flex items-center justify-center lg:justify-start gap-2 font-semibold text-[#6047f5] hover:underline">
              What &quot;auto-applied&quot; means for your application
              <ArrowRight className="w-4 h-4" />
            </Link>
            <div className="mt-8 rounded-2xl border border-gray-200 bg-[#f8f7fb] p-5 text-sm text-gray-600">
              <p className="font-semibold text-gray-900">Still have a question?</p>
              <p className="mt-1">
                Email{' '}
                <a href="mailto:help@autoapplycv.in" className="font-semibold text-[#6047f5] hover:underline">
                  help@autoapplycv.in
                </a>{' '}
                or visit the{' '}
                <Link to="/contact" className="font-semibold text-[#6047f5] hover:underline">
                  contact page
                </Link>
                .
              </p>
            </div>
          </div>
          {/* Right (2/3): the list. Answers stay in the DOM via <details>. */}
          <div className="lg:col-span-2">
            <FaqList faqs={HOME_FAQS} />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="relative overflow-hidden py-24 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="absolute w-80 h-80 rounded-full bg-[#8068ff] opacity-[0.12] blur-[90px] -top-20 -left-20 pointer-events-none" />
        <div className="absolute w-80 h-80 rounded-full bg-[#c8ff62] opacity-[0.18] blur-[90px] -bottom-24 -right-16 pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 grid xl:grid-cols-[minmax(0,1fr)_minmax(0,46rem)_minmax(0,1fr)] gap-10 items-center">
          {/* Left side: product cards (wide screens only) */}
          <div className="hidden xl:flex flex-col gap-5 pt-6" aria-hidden="true">
            <div className="rounded-2xl bg-white/90 backdrop-blur border border-[#e6e3ee] shadow-[0_18px_40px_rgba(35,27,66,.10)] p-4 -rotate-2">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-8 h-8 rounded-lg bg-[#0a66c2] text-white text-xs font-bold flex items-center justify-center">in</span>
                <div className="text-left">
                  <div className="text-sm font-bold text-[#17152b]">LinkedIn Easy Apply</div>
                  <div className="text-[11px] text-green-600 font-semibold">● Running</div>
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className="text-3xl font-extrabold text-[#6047f5]">47</span>
                <span className="text-xs text-gray-500 mb-1">applied today</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full w-[78%] rounded-full bg-[linear-gradient(90deg,#6047f5,#a855f7)]" />
              </div>
            </div>
            <div className="rounded-2xl bg-white/90 backdrop-blur border border-[#e6e3ee] shadow-[0_18px_40px_rgba(35,27,66,.10)] p-4 ml-8 rotate-1 text-left">
              <div className="text-xs font-bold uppercase tracking-wider text-[#6047f5] mb-2">Answer bank</div>
              {['Notice period: Immediate', 'Experience: 5+ years', 'Expected CTC: saved'].map((line) => (
                <div key={line} className="flex items-center gap-2 mt-1.5 text-[13px] text-gray-700">
                  <Check className="w-3.5 h-3.5 text-green-500 shrink-0" />
                  {line}
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-white/90 backdrop-blur border border-[#e6e3ee] shadow-[0_18px_40px_rgba(35,27,66,.10)] p-4 -rotate-1 flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#275df5] text-white flex items-center justify-center"><Target className="w-4.5 h-4.5" /></span>
              <div className="text-left">
                <div className="text-sm font-bold text-[#17152b]">Naukri + Indeed</div>
                <div className="text-[11px] text-gray-500">Same extension, 3 job sites</div>
              </div>
            </div>
          </div>

          <div className="text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-purple-100 rounded-full text-purple-700 text-sm font-semibold mb-8">
            <Zap className="w-4 h-4" />
            Limited Time Offer
          </div>
          
          <h2 className="text-4xl lg:text-6xl font-bold text-gray-900 mb-6">
            Ready to automate your job search?
          </h2>
          
          <p className="text-xl text-gray-600 mb-12">
            Join 50,000+ engineers using AutoApply CV as their AI job search tool to auto apply, tailor resumes, and land interviews faster.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button 
              onClick={() => navigate('/auto-apply')}
              className="px-10 py-5 bg-[#6047f5] text-white rounded-xl font-bold text-lg hover:shadow-2xl hover:-translate-y-px transition-all duration-200 flex items-center justify-center gap-2"
            >
              Start Free Auto Apply
              <ArrowRight className="w-5 h-5" />
            </button>
            <button 
              onClick={() => navigate('/features')}
              className="px-10 py-5 bg-white border-2 border-purple-200 text-gray-700 rounded-xl font-bold text-lg hover:border-purple-400 hover:shadow-lg transition-all duration-200"
            >
              Learn More
            </button>
          </div>

          {/* Trust Badges */}
          <div className="flex flex-wrap justify-center items-center gap-8 mt-12 pt-12 border-t border-gray-200">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-green-500" />
              <span className="text-sm text-gray-600 font-medium">Secure & Private</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-500" />
              <span className="text-sm text-gray-600 font-medium">24/7 Support</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-5 h-5 text-green-500" />
              <span className="text-sm text-gray-600 font-medium">No Credit Card Required</span>
            </div>
          </div>
          </div>

          {/* Right side: outcome cards (wide screens only) */}
          <div className="hidden xl:flex flex-col gap-5 pt-6" aria-hidden="true">
            <div className="rounded-2xl bg-white/90 backdrop-blur border border-[#e6e3ee] shadow-[0_18px_40px_rgba(35,27,66,.10)] p-4 rotate-2 text-left">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-8 h-8 rounded-full bg-[#25d366] text-white flex items-center justify-center"><MessageSquare className="w-4 h-4" /></span>
                <div>
                  <div className="text-sm font-bold text-[#17152b]">Recruiter replied</div>
                  <div className="text-[11px] text-gray-500">WhatsApp · 2m ago</div>
                </div>
              </div>
              <div className="rounded-xl bg-[#dcf8c6] px-3 py-2 text-[13px] text-gray-800">Hi! Your profile looks good. Are you free for a call tomorrow?</div>
            </div>
            <div className="rounded-2xl bg-white/90 backdrop-blur border border-[#e6e3ee] shadow-[0_18px_40px_rgba(35,27,66,.10)] p-4 mr-8 -rotate-1 text-left">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-[#eeeaff] text-[#6047f5] flex items-center justify-center"><Phone className="w-4 h-4" /></span>
                <div>
                  <div className="text-sm font-bold text-[#17152b]">Interview scheduled</div>
                  <div className="text-[11px] text-gray-500">Tomorrow, 11:00 AM</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-[12px] text-[#6047f5] font-semibold">
                <Mic className="w-3.5 h-3.5" /> Interview Call AI ready
              </div>
            </div>
            <div className="rounded-2xl bg-white/90 backdrop-blur border border-[#e6e3ee] shadow-[0_18px_40px_rgba(35,27,66,.10)] p-4 rotate-1 flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#c8ff62] text-[#17142e] flex items-center justify-center"><TrendingUp className="w-4.5 h-4.5" /></span>
              <div className="text-left">
                <div className="text-sm font-bold text-[#17152b]">3x more callbacks</div>
                <div className="text-[11px] text-gray-500">Track every application</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
