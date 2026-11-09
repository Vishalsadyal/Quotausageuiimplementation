import { useEffect } from 'react';

// Browser tab title + icon for the team dashboard and white-labelled candidate dashboards.
// title: full tab title. iconUrl: the agency's logo (white label) or null to keep the site icon.
// Runs after the route's SEO title (SeoManager sets it on every page change), and puts the icons back on unmount.

const ICON_SELECTOR = 'link[rel~="icon"], link[rel="apple-touch-icon"]';

export function useBrandedTab(title: string, iconUrl: string | null, routeKey: string) {
  useEffect(() => {
    if (!title) return;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    // SeoManager may set its own title just after us (it is lazy-loaded); set ours again.
    const t1 = window.setTimeout(apply, 0);
    const t2 = window.setTimeout(apply, 300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [title, routeKey]);

  useEffect(() => {
    if (!iconUrl) return;
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>(ICON_SELECTOR));
    const saved = links.map((l) => [l, l.href, l.type] as const);
    links.forEach((l) => {
      l.href = iconUrl;
      l.removeAttribute('type');
    });
    // No icon link on the page yet: add one.
    let added: HTMLLinkElement | null = null;
    if (!links.length) {
      added = document.createElement('link');
      added.rel = 'icon';
      added.href = iconUrl;
      document.head.appendChild(added);
    }
    return () => {
      saved.forEach(([l, href, type]) => {
        l.href = href;
        if (type) l.type = type;
      });
      added?.remove();
    };
  }, [iconUrl]);
}
