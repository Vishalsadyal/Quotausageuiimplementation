import { useEffect, useState } from 'react';
import { syncProfileToExtension } from 'src/lib/sync-profile';

/**
 * /team/campaign-signin: an agency's private window, right after the team login link (?to=site) signed the candidate in.
 *
 * The extension has one background for normal and private windows, and its server calls carry the normal window's
 * cookies (the agency owner). So this page sends the extension the CANDIDATE's settings (job titles, filters,
 * answers) plus a bearer token for this session (#t=..., made by the login link). Then it sets the title
 * "Signed in": the extension waits for that title and sends this tab on to Naukri / LinkedIn / Indeed.
 */
export default function CampaignSignIn() {
  const [text, setText] = useState('Signing in…');

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('t') || '';
    // Keep the token out of the address bar and history.
    window.history.replaceState(null, '', window.location.pathname);
    let cancelled = false;

    (async () => {
      let name = '';
      try {
        const [meRes, answersRes] = await Promise.all([
          fetch('/api/auth/me', { credentials: 'include' }),
          fetch('/api/user/screening/answers?limit=1000', { credentials: 'include' }),
        ]);
        const me = await meRes.json().catch(() => null);
        const answersBody = await answersRes.json().catch(() => null);
        const user = me?.data?.user;
        if (!user) throw new Error('Not signed in');
        name = String(user.name || '');
        const answers: Record<string, string> = {};
        for (const item of Array.isArray(answersBody?.data?.answers) ? answersBody.data.answers : []) {
          const key = String(item?.questionKey || '').trim();
          const value = String(item?.answer || '').trim();
          if (key && value) answers[key] = value;
        }
        if (!cancelled) setText(`Signed in as ${name}. Loading their job settings into the extension…`);
        const result = await syncProfileToExtension(user, answers, token ? { authToken: token } : {});
        if (!cancelled) {
          setText(
            result.ok
              ? `Signed in as ${name}. Opening the job site…`
              : `Signed in as ${name}, but the extension didn't take the settings (${result.error || 'no reply'}). Opening the job site…`,
          );
        }
      } catch {
        if (!cancelled) setText('Signed in. Opening the job site…');
      } finally {
        // The extension moves on when it sees this title.
        if (!cancelled) document.title = 'Signed in';
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0, background: '#F4F6F2', color: '#16201C' }}>
      <p>{text}</p>
    </div>
  );
}
