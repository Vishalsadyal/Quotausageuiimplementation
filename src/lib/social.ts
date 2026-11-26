/** Official AutoApply CV social profiles. Used in the footer and in structured data (sameAs). */
export const INSTAGRAM_URL = 'https://www.instagram.com/autoapplycv/';
export const FACEBOOK_URL = 'https://www.facebook.com/autoapplycv';

export const SOCIAL_PROFILE_URLS = [INSTAGRAM_URL, FACEBOOK_URL];

/**
 * Extra reels for the home page slider. Reels are auto-detected via the Instagram API
 * (INSTAGRAM_ACCESS_TOKEN, see src/lib/instagram.ts); links listed here are shown as well, e.g.
 *   'https://www.instagram.com/reel/ABC123xyz/'
 * The section stays hidden while no reels are found.
 */
export const INSTAGRAM_REELS: string[] = [
  'https://www.instagram.com/reel/DgM5N2JDb5g/',
];

/** Pulls the short code out of a reel or post link ("/reel/CODE/" or "/p/CODE/"). */
export function instagramShortcode(url: string): string | null {
  const match = url.match(/instagram\.com\/(?:[^/]+\/)?(?:reels?|p)\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}
