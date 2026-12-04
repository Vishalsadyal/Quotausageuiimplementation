import { useEffect, useState } from 'react';
import { BadgeCheck } from 'lucide-react';

export type MarqueeReview = {
  id: string;
  name: string;
  /** e.g. "Senior SDE · Google". Real user reviews show "Verified user" instead. */
  subtitle?: string;
  rating: number;
  text: string;
  verified?: boolean;
};

const AVATAR_COLORS = ['bg-[#1a73e8]', 'bg-[#e8710a]', 'bg-[#188038]', 'bg-[#a142f4]', 'bg-[#d93025]', 'bg-[#6047f5]'];
const MIN_PER_ROW = 5;

function ReviewCard({ review, index }: { review: MarqueeReview; index: number }) {
  return (
    <article className="w-[300px] sm:w-[340px] shrink-0 bg-white rounded-2xl p-6 border border-gray-200 shadow-[0_1px_2px_rgba(60,64,67,.15),0_1px_3px_1px_rgba(60,64,67,.08)]">
      <div className="flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center text-base font-medium text-white ${AVATAR_COLORS[index % AVATAR_COLORS.length]}`}
          aria-hidden="true"
        >
          {review.name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-medium text-gray-900 truncate">{review.name}</div>
          <div className="text-xs text-gray-500 truncate inline-flex items-center gap-1">
            {review.verified && <BadgeCheck className="w-3.5 h-3.5 text-[#188038]" />}
            {review.subtitle || (review.verified ? 'Verified AutoApply CV user' : '')}
          </div>
        </div>
      </div>
      <div className="flex gap-0.5 mt-4 mb-3" role="img" aria-label={`Rated ${review.rating} out of 5`}>
        {/* Text stars: as icons they were 77 KB of the home page's HTML. */}
        <span aria-hidden="true" className="text-lg leading-none tracking-wide text-[#fbbc04]">
          {'★'.repeat(review.rating)}
          <span className="text-gray-200">{'★'.repeat(5 - review.rating)}</span>
        </span>
      </div>
      <p className="text-[15px] text-gray-700 leading-relaxed line-clamp-4">{review.text}</p>
    </article>
  );
}

function MarqueeRow({ items, reverse, offset }: { items: MarqueeReview[]; reverse?: boolean; offset: number }) {
  if (items.length === 0) return null;
  // Repeat short lists so one copy is wider than the screen, then render it twice for a seamless loop.
  const filled: MarqueeReview[] = [];
  while (filled.length < MIN_PER_ROW) filled.push(...items);
  const loop = [...filled, ...filled];
  const duration = `${Math.max(filled.length * 7, 40)}s`;

  return (
    <div className="review-marquee overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]">
      <div
        className={`review-marquee-track flex w-max gap-5 py-2 ${reverse ? 'reverse' : ''}`}
        style={{ ['--marquee-duration' as string]: duration }}
      >
        {loop.map((review, i) => (
          <div key={`${review.id}-${i}`} aria-hidden={i >= filled.length ? true : undefined}>
            <ReviewCard review={review} index={i + offset} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Reviews sliding past (pause on hover): one row, or two in opposite directions once there are enough.
 * Real reviews come from /api/public/reviews (users who allowed it in the Rate us popup);
 * `fallback` fills in while there are only a few.
 */
export function ReviewsMarquee({ fallback }: { fallback: MarqueeReview[] }) {
  const [real, setReal] = useState<MarqueeReview[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/public/reviews')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const list = body?.data?.reviews;
        if (cancelled || !Array.isArray(list)) return;
        setReal(
          list.map((r: { id: string; name: string; rating: number; text: string }) => ({
            id: r.id,
            name: r.name,
            rating: r.rating,
            text: r.text,
            verified: true,
          })),
        );
      })
      .catch(() => {
        // Keep the fallback reviews.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const all = real.length >= MIN_PER_ROW * 2 ? real : [...real, ...fallback];
  // Two rows only when both fill up by themselves: splitting a few reviews showed the same one six times.
  const twoRows = all.length >= MIN_PER_ROW * 2;
  const top = twoRows ? all.filter((_, i) => i % 2 === 0) : all;
  const bottom = twoRows ? all.filter((_, i) => i % 2 === 1) : [];

  return (
    <div className={twoRows ? 'space-y-5' : 'mx-auto max-w-[1700px]'}>
      <MarqueeRow items={top} offset={0} />
      <MarqueeRow items={bottom} reverse offset={3} />
    </div>
  );
}
