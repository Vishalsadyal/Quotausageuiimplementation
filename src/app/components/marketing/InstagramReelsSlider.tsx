import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Facebook, Heart, Instagram, Play } from 'lucide-react';
import { FACEBOOK_URL, INSTAGRAM_REELS, INSTAGRAM_URL, instagramShortcode } from 'src/lib/social';

type DetectedReel = { url: string; likes?: number; topLiked?: boolean };

const formatLikes = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));

// What the reels cover (left side of the reels section).
const REEL_TOPICS = [
  {
    title: 'How do I auto apply on LinkedIn, Naukri and Indeed?',
    text: 'Install the AutoApply CV extension, set your job titles and filters once, and press Start. It applies while you work and logs every application on your dashboard.',
  },
  {
    title: 'How do I message HR on WhatsApp?',
    text: 'The extension finds recruiter numbers in job posts and sends a short, polite message with your profile, so you reach the person who is hiring.',
  },
  {
    title: 'How do I get past screening questions?',
    text: 'Save your answers once (experience, notice period, expected salary). The answer bank fills them on every form and asks you only when a question is new.',
  },
  {
    title: 'How do I crack the interview?',
    text: 'Interview Call AI listens on the call and suggests answers live while you talk, in English or Hinglish.',
  },
];

const REEL_TEASERS = [
  { title: 'Auto apply 50 jobs', sub: 'LinkedIn Easy Apply', bg: 'linear-gradient(160deg,#0a66c2,#6047f5)' },
  { title: 'Message HR on WhatsApp', sub: 'Daily recruiter contacts', bg: 'linear-gradient(160deg,#15803d,#25d366)' },
  { title: 'Naukri in 1 click', sub: 'Chatbot answered', bg: 'linear-gradient(160deg,#275df5,#a855f7)' },
];

/** Shown until reels are detected: invites people to follow @autoapplycv on Instagram and Facebook. */
function FollowUsSection() {
  return (
    <section className="py-24 bg-white" aria-labelledby="instagram-follow-heading">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[28px] p-8 sm:p-12 text-white bg-[linear-gradient(135deg,#17142e_0%,#3b1d5e_45%,#8a2b6f_100%)] shadow-[0_24px_60px_rgba(35,27,66,.25)] grid lg:grid-cols-2 gap-10 items-center">
          <div className="absolute w-80 h-80 rounded-full bg-[#dd2a7b] opacity-30 blur-[100px] -top-24 -right-16 pointer-events-none" />
          <div className="absolute w-72 h-72 rounded-full bg-[#f58529] opacity-20 blur-[100px] -bottom-24 left-10 pointer-events-none" />

          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3.5 py-1.5 text-sm font-semibold">
              <Instagram className="w-4 h-4" />
              @autoapplycv
            </span>
            <h2 id="instagram-follow-heading" className="mt-5 text-3xl md:text-4xl font-bold leading-tight">
              Follow AutoApply CV for job search reels
            </h2>
            <p className="mt-4 text-[#e3dcf5] text-lg leading-relaxed max-w-lg">
              Short videos on auto applying to LinkedIn, Naukri and Indeed jobs, messaging HR on WhatsApp and
              cracking interviews. New reels every week.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="h-12 px-6 rounded-xl font-bold inline-flex items-center justify-center gap-2 bg-[linear-gradient(45deg,#f58529,#dd2a7b,#8134af)] hover:opacity-90 hover:-translate-y-px transition-all"
              >
                <Instagram className="w-5 h-5" />
                Follow on Instagram
              </a>
              <a
                href={FACEBOOK_URL}
                target="_blank"
                rel="noreferrer"
                className="h-12 px-6 rounded-xl font-bold inline-flex items-center justify-center gap-2 border border-white/25 bg-white/[0.06] hover:bg-white/[0.12] hover:-translate-y-px transition-all"
              >
                <Facebook className="w-5 h-5" />
                Like on Facebook
              </a>
            </div>
          </div>

          <div className="relative flex justify-center gap-4" aria-hidden="true">
            {REEL_TEASERS.map((reel, i) => (
              <a
                key={reel.title}
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
                tabIndex={-1}
                className={`relative w-[30%] max-w-[170px] aspect-[9/16] rounded-2xl overflow-hidden border border-white/20 shadow-[0_18px_40px_rgba(0,0,0,.35)] transition-transform duration-300 hover:-translate-y-1 ${
                  i === 1 ? 'lg:-translate-y-6' : 'lg:translate-y-4'
                }`}
                style={{ background: reel.bg }}
              >
                <div className="absolute inset-0 opacity-20 bg-[linear-gradient(rgba(255,255,255,.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.4)_1px,transparent_1px)] bg-[size:18px_18px]" />
                <span className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
                  <Instagram className="w-3.5 h-3.5" />
                </span>
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-white/25 backdrop-blur flex items-center justify-center">
                    <Play className="w-5 h-5 fill-white" />
                  </span>
                </span>
                <span className="absolute left-2.5 right-2.5 bottom-3">
                  <span className="block text-[13px] font-bold leading-tight">{reel.title}</span>
                  <span className="block mt-1 text-[11px] text-white/80">{reel.sub}</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Horizontal slider of the reels posted on @autoapplycv. Reels are auto-detected through
 * /api/public/instagram-reels (Instagram API); links in INSTAGRAM_REELS (src/lib/social.ts) are added too.
 */
export function InstagramReelsSlider() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [detected, setDetected] = useState<DetectedReel[]>([]);
  const [page, setPage] = useState(0);
  // The Instagram embed pulls ~1 MB (scripts, styles, video poster). Load it only when the reels come near the
  // screen, not with the page (PageSpeed counted it on first load).
  const sectionRef = useRef<HTMLElement>(null);
  const [embedsOn, setEmbedsOn] = useState(false);
  useEffect(() => {
    if (embedsOn) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setEmbedsOn(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setEmbedsOn(true);
        io.disconnect();
      }
    }, { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/public/instagram-reels')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const list = body?.data?.reels;
        if (!cancelled && Array.isArray(list)) {
          setDetected(list.filter((r: DetectedReel) => r && typeof r.url === 'string'));
        }
      })
      .catch(() => {
        // Keep the "Follow us" block when Instagram is unreachable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // API order: the 3 most liked first, then newest. Hand-added links (src/lib/social.ts) come after.
  const seen = new Set<string>();
  const reels: { code: string; likes: number; topLiked: boolean }[] = [];
  for (const r of [...detected, ...INSTAGRAM_REELS.map((url) => ({ url, likes: 0, topLiked: false }))]) {
    const code = instagramShortcode(r.url);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    reels.push({ code, likes: r.likes || 0, topLiked: !!r.topLiked });
  }

  if (reels.length === 0) return <FollowUsSection />;

  // Top 6 reels (most liked first when auto-detected, then the pasted ones). One reel: side by side with the text.
  // Several: text on top, then a slider with 3 per row (2 on tablets, 1 on phones), arrows + dots for the rest.
  const shown = reels.slice(0, 6);
  const single = shown.length === 1;
  const perPage = 3;
  const pages = Math.ceil(shown.length / perPage);

  const scrollToPage = (page: number) => {
    const track = trackRef.current;
    if (!track) return;
    const next = Math.max(0, Math.min(pages - 1, page));
    setPage(next);
    track.scrollTo({ left: next * track.clientWidth, behavior: 'smooth' });
  };

  const intro = (
    <div className="relative">
      <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3.5 py-1.5 text-sm font-semibold">
        <Instagram className="w-4 h-4" />
        @autoapplycv
      </span>
      <h2 id="instagram-reels-heading" className="mt-5 text-3xl md:text-4xl font-bold leading-tight">
        Watch AutoApply CV in action
      </h2>
      <p className="mt-4 text-[#e3dcf5] text-lg leading-relaxed max-w-2xl">
        Short reels on auto applying to LinkedIn, Naukri and Indeed jobs, messaging HR on WhatsApp and cracking
        interviews. Follow us for a new one every week.
      </p>
      {/* What the reels answer, as questions and answers (first one open). */}
      <div className={`mt-6 grid gap-2.5 ${single ? '' : 'md:grid-cols-2 max-w-5xl'}`}>
        {REEL_TOPICS.map((topic, i) => (
          <details key={topic.title} open={i === 0} className="group rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 open:bg-white/[0.1]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-white [&::-webkit-details-marker]:hidden">
              <span className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 w-5 h-5 shrink-0 text-[#c8ff62]" />
                {topic.title}
              </span>
              <ChevronDown className="w-4 h-4 shrink-0 text-white/70 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2 pl-[30px] text-sm leading-relaxed text-[#cfc6e8]">{topic.text}</p>
          </details>
        ))}
      </div>
      <div className="mt-8 flex flex-col sm:flex-row gap-3">
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noreferrer"
          className="h-12 px-6 rounded-xl font-bold inline-flex items-center justify-center gap-2 bg-[linear-gradient(45deg,#f58529,#dd2a7b,#8134af)] hover:opacity-90 hover:-translate-y-px transition-all"
        >
          <Instagram className="w-5 h-5" />
          Follow on Instagram
        </a>
        <a
          href={FACEBOOK_URL}
          target="_blank"
          rel="noreferrer"
          className="h-12 px-6 rounded-xl font-bold inline-flex items-center justify-center gap-2 bg-[#1260cf] hover:bg-[#0f52b3] hover:-translate-y-px transition-all"
        >
          <Facebook className="w-5 h-5" />
          Like on Facebook
        </a>
      </div>
    </div>
  );

  const card = ({ code, likes, topLiked }: (typeof shown)[number], index: number, className: string) => (
    <div
      key={code}
      className={`relative snap-start shrink-0 rounded-[22px] overflow-hidden bg-white shadow-[0_18px_40px_rgba(0,0,0,.35)] ${
        topLiked ? 'ring-4 ring-[#dd2a7b]/60' : 'ring-1 ring-white/20'
      } ${className}`}
    >
      {topLiked && (
        <span className="absolute top-14 right-3 z-10 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow-md bg-[linear-gradient(45deg,#f58529,#dd2a7b,#8134af)] pointer-events-none">
          <Heart className="w-3 h-3 fill-white" />
          #{index + 1} Most liked{likes > 0 ? ` · ${formatLikes(likes)}` : ''}
        </span>
      )}
      {embedsOn ? (
  <iframe
        src={`https://www.instagram.com/reel/${code}/embed`}
        title="AutoApply CV reel on Instagram"
        loading="lazy"
        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
        allowFullScreen
        scrolling="no"
        className="w-full h-[600px] border-0 block bg-white"
      />
      ) : (
        // Same size as the embed, so nothing moves when it loads.
        <a
          href={`https://www.instagram.com/reel/${code}/`}
          target="_blank"
          rel="noreferrer"
          aria-label="Watch this AutoApply CV reel on Instagram"
          className="flex h-[600px] w-full flex-col items-center justify-center gap-3 bg-[linear-gradient(160deg,#f58529,#dd2a7b_55%,#8134af)] text-white"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/25 backdrop-blur">
            <Play className="h-7 w-7 fill-white" />
          </span>
          <span className="text-sm font-semibold">Loading reel…</span>
        </a>
      )}
    </div>
  );

  const frame = 'relative overflow-hidden rounded-[28px] p-6 sm:p-10 lg:p-12 text-white bg-[linear-gradient(135deg,#17142e_0%,#3b1d5e_45%,#8a2b6f_100%)] shadow-[0_24px_60px_rgba(35,27,66,.25)]';
  const glow = (
    <>
      <div className="absolute w-80 h-80 rounded-full bg-[#dd2a7b] opacity-30 blur-[100px] -top-24 -right-16 pointer-events-none" />
      <div className="absolute w-72 h-72 rounded-full bg-[#f58529] opacity-20 blur-[100px] -bottom-24 left-10 pointer-events-none" />
    </>
  );

  return (
    <section ref={sectionRef} className="py-24 bg-white" aria-labelledby="instagram-reels-heading">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        {single ? (
          <div className={`${frame} grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-10 items-center`}>
            {glow}
            {intro}
            <div className="relative flex justify-center">{card(shown[0], 0, 'w-[300px] sm:w-[340px]')}</div>
          </div>
        ) : (
          <div className={frame}>
            {glow}
            {intro}
            <div className="relative mt-10">
              <div
                ref={trackRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.clientWidth) setPage(Math.round(el.scrollLeft / el.clientWidth));
                }}
                className="flex gap-5 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {shown.map((reel, i) => card(reel, i, 'w-[85%] sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]'))}
              </div>
              {shown.length > perPage && (
                <div className="mt-6 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => scrollToPage(page - 1)}
                    disabled={page === 0}
                    aria-label="Previous reels"
                    className="w-11 h-11 rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 inline-flex items-center justify-center"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="flex gap-2">
                    {Array.from({ length: pages }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => scrollToPage(i)}
                        aria-label={`Reels ${i * perPage + 1}-${Math.min(shown.length, (i + 1) * perPage)}`}
                        className={`h-2.5 rounded-full transition-all ${i === page ? 'w-7 bg-white' : 'w-2.5 bg-white/40 hover:bg-white/70'}`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollToPage(page + 1)}
                    disabled={page >= pages - 1}
                    aria-label="Next reels"
                    className="w-11 h-11 rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 inline-flex items-center justify-center"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
