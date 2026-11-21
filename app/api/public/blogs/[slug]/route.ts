import { Prisma } from "@prisma/client";
import { fail, handleApiError, ok } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { STATIC_BLOG_POSTS_BY_SLUG } from "src/content/blogPosts";
import { cacheGetOrSet } from "src/lib/cache";
import { withCacheControl } from "src/lib/http-cache";

type RouteParams = {
  params: Promise<{ slug: string }>;
};

export async function GET(_req: Request, { params }: RouteParams) {
  let cleanSlug = "";
  try {
    const { slug } = await params;
    cleanSlug = String(slug || "").trim().toLowerCase();
    if (!cleanSlug) return fail("Blog slug is required", 400, "VALIDATION_ERROR");

    const now = new Date();
    const cacheKey = `blog:full:${cleanSlug}`;

    const post = await cacheGetOrSet(cacheKey, 3600, async () => {
      const dbPost = await prisma.blogPost.findUnique({
        where: { slug: cleanSlug },
        select: {
          id: true,
          title: true,
          slug: true,
          excerpt: true,
          coverImage: true,
          contentHtml: true,
          keywordsJson: true,
          publishedAt: true,
          createdAt: true,
          updatedAt: true,
          category: true,
          ctaLabel: true,
          ctaHref: true,
          metaTitle: true,
          metaDescription: true,
          canonicalUrl: true,
          noindex: true,
          author: {
            select: {
              name: true,
            },
          },
          status: true,
        },
      });

      if (!dbPost || dbPost.status !== "published" || (dbPost.publishedAt && dbPost.publishedAt > now)) {
        return null;
      }
      return dbPost;
    });

    if (!post) {
      const fallback = STATIC_BLOG_POSTS_BY_SLUG[cleanSlug];
      if (fallback) {
        return withCacheControl(
          ok("Public blog post fetched", {
            post: {
              id: fallback.id,
              title: fallback.title,
              slug: fallback.slug,
              excerpt: fallback.excerpt,
              coverImage: fallback.coverImage,
              contentHtml: fallback.contentHtml,
              keywordsJson: fallback.keywordsJson,
              publishedAt: fallback.publishedAt,
              createdAt: fallback.createdAt,
              author: fallback.author,
              status: "published",
            },
          }),
          { maxAge: 300, sMaxAge: 1800, staleWhileRevalidate: 3600 },
        );
      }
      return fail("Blog post not found", 404, "NOT_FOUND");
    }

    return withCacheControl(ok("Public blog post fetched", { post }), {
      maxAge: 120,
      sMaxAge: 600,
      staleWhileRevalidate: 1800,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2021" || error.code === "P2022")
    ) {
      return fail("Blog post not found", 404, "NOT_FOUND");
    }

    if (error instanceof Prisma.PrismaClientInitializationError) {
      // Fallback to bundled static posts when DB isn't reachable.
      const fallback = STATIC_BLOG_POSTS_BY_SLUG[cleanSlug];
      if (fallback) {
        return withCacheControl(
          ok("Public blog post fetched", {
            post: {
              id: fallback.id,
              title: fallback.title,
              slug: fallback.slug,
              excerpt: fallback.excerpt,
              coverImage: fallback.coverImage,
              contentHtml: fallback.contentHtml,
              keywordsJson: fallback.keywordsJson,
              publishedAt: fallback.publishedAt,
              createdAt: fallback.createdAt,
              author: fallback.author,
              status: "published",
            },
          }),
          { maxAge: 300, sMaxAge: 1800, staleWhileRevalidate: 3600 },
        );
      }
    }

    return handleApiError(error, "Failed to fetch blog post");
  }
}
