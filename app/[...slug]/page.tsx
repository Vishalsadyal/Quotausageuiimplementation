import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import App from "../../src/app/App";
import { OG_IMAGE, canonicalForPath, resolveSeo, withBrand } from "../../src/app/seo/seoConfig";
import { blogSlugFromPath, isKnownAppPath, prerenderedAppPaths } from "../../src/app/seo/routes";
import { STATIC_BLOG_POSTS, STATIC_BLOG_POSTS_BY_SLUG } from "../../src/content/blogPosts";
import { prisma } from "../../src/lib/prisma";
import { cacheGetOrSet } from "../../src/lib/cache";
import { SITE_UPDATED_AT } from "../../src/app/seo/siteDates";

// Build every public page and bundled blog post ahead of time so they are
// served from cache. Other paths (database posts, dashboard) render on demand.
export function generateStaticParams() {
  const pages = prerenderedAppPaths().map((path) => ({ slug: path.slice(1).split("/") }));
  const posts = STATIC_BLOG_POSTS.map((post) => ({ slug: ["blog", post.slug] }));
  return [...pages, ...posts];
}

// Re-render cached pages at most hourly, e.g. after a database post changes.
export const revalidate = 3600;

/**
 * Fetches and validates a database blog post.
 * Cached per request via React cache() so generateMetadata() and CatchAllPage()
 * share a single database lookup instead of executing duplicate queries.
 */
const getDatabaseBlogPost = cache(async (slug: string) => {
  if (!slug || STATIC_BLOG_POSTS_BY_SLUG[slug]) return null;
  // Strictly validate slug format: only lowercase alphanumeric and hyphens.
  // Immediately rejects malformed crawler/bot URLs with ZERO database calls.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;

  try {
    return await cacheGetOrSet(`blog:meta:${slug}`, 3600, async () => {
      const post = await prisma.blogPost.findUnique({
        where: { slug },
        select: {
          id: true,
          title: true,
          excerpt: true,
          coverImage: true,
          metaTitle: true,
          metaDescription: true,
          canonicalUrl: true,
          category: true,
          keywordsJson: true,
          noindex: true,
          status: true,
          publishedAt: true,
          updatedAt: true,
          author: { select: { name: true } },
        },
      });
      if (!post || post.status !== "published" || (post.publishedAt && post.publishedAt > new Date())) {
        return null;
      }
      return post;
    });
  } catch {
    return null;
  }
});

async function isPublishedBlogSlug(slug: string): Promise<boolean> {
  if (STATIC_BLOG_POSTS_BY_SLUG[slug]) return true;
  const post = await getDatabaseBlogPost(slug);
  return Boolean(post);
}

async function routeExists(pathname: string): Promise<boolean> {
  if (isKnownAppPath(pathname)) return true;
  const slug = blogSlugFromPath(pathname);
  // Unknown route that does not match /blog/:slug -> immediately false, 0 DB queries
  if (!slug) return false;
  return isPublishedBlogSlug(slug);
}

type PageSeo = ReturnType<typeof resolveSeo> & { canonical?: string; image?: string };

/**
 * SEO for a blog post written in the admin CMS (bundled posts come from resolveSeo): its own meta
 * title / description, canonical URL, cover image, "hide from Google" switch and Article data.
 */
async function databaseBlogSeo(pathname: string): Promise<PageSeo | null> {
  const slug = blogSlugFromPath(pathname);
  if (!slug || STATIC_BLOG_POSTS_BY_SLUG[slug]) return null;
  const post = await getDatabaseBlogPost(slug);
  if (!post) return null;

  const title = withBrand((post.metaTitle || post.title).trim());
  const description = (post.metaDescription || post.excerpt || post.title).trim().slice(0, 170);
  const canonical = post.canonicalUrl || canonicalForPath(pathname);
  const image = post.coverImage ? new URL(post.coverImage, "https://www.autoapplycv.in").toString() : undefined;
  const keywords = Array.isArray(post.keywordsJson) ? post.keywordsJson.map(String) : [];
  return {
    title,
    description,
    index: !post.noindex,
    canonical,
    image,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: post.metaTitle || post.title,
      description,
      ...(image ? { image } : {}),
      datePublished: (post.publishedAt || post.updatedAt).toISOString(),
      dateModified: post.updatedAt.toISOString(),
      mainEntityOfPage: canonical,
      ...(post.category ? { articleSection: post.category } : {}),
      ...(keywords.length ? { keywords: keywords.join(", ") } : {}),
      author: post.author?.name ? { "@type": "Person", name: post.author.name } : { "@type": "Organization", name: "AutoApply CV" },
      publisher: { "@type": "Organization", name: "AutoApply CV" },
    },
  };
}

async function pageSeo(pathname: string): Promise<PageSeo> {
  return (await databaseBlogSeo(pathname)) || resolveSeo(pathname === "/" ? "/" : pathname);
}

function breadcrumbsFor(pathname: string, pageTitle: string) {
  const crumbs = [{ name: "Home", url: canonicalForPath("/") }];
  if (pathname.startsWith("/blog/")) crumbs.push({ name: "Blog", url: canonicalForPath("/blog") });
  // Page titles read "Name | AutoApply CV"; the part before the separator is the crumb label.
  crumbs.push({ name: pageTitle.split(" | ")[0].trim(), url: canonicalForPath(pathname) });
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  };
}

async function pathnameFromParams(params?: Promise<{ slug?: string[] }>) {
  const resolvedParams = params ? await params : {};
  return `/${(resolvedParams.slug || []).join("/")}`;
}

export async function generateMetadata({ params }: { params?: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const pathname = await pathnameFromParams(params);
  if (!(await routeExists(pathname))) notFound();
  const seo = await pageSeo(pathname);
  const canonical = seo.canonical || canonicalForPath(pathname);
  const image = seo.image ? { url: seo.image } : OG_IMAGE;

  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical },
    robots: seo.index ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: canonical,
      type: seo.image || pathname.startsWith("/blog/") ? "article" : "website",
      siteName: "AutoApply CV",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [image.url],
    },
  };
}

export default async function CatchAllPage({ params }: { params?: Promise<{ slug?: string[] }> }) {
  const pathname = await pathnameFromParams(params);
  if (!(await routeExists(pathname))) notFound();
  const seo = await pageSeo(pathname);
  const pageData = seo.structuredData ? (Array.isArray(seo.structuredData) ? seo.structuredData : [seo.structuredData]) : [];
  // Indexed pages: breadcrumbs, plus a WebPage node with the real last-updated date (blog posts carry their own
  // Article dates). See src/app/seo/siteDates.ts.
  const webPage = blogSlugFromPath(pathname)
    ? []
    : [{ "@context": "https://schema.org", "@type": "WebPage", url: `https://www.autoapplycv.in${pathname === "/" ? "/" : pathname}`, name: seo.title, inLanguage: "en-IN", dateModified: SITE_UPDATED_AT }];
  const structuredData = seo.index ? [...pageData, ...webPage, breadcrumbsFor(pathname, seo.title)] : pageData;

  return (
    <>
      {structuredData.length ? (
        <script
          id="careerpilot-structured-data"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      ) : null}
      <App initialPathname={pathname === "/" ? "/" : pathname} />
    </>
  );
}
