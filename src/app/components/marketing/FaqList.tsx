import { ChevronDown } from "lucide-react";
import type { FeatureFaq } from "../../seo/featureFaqs";

/**
 * Question-and-answer list for marketing pages. Uses <details> so every answer is in the HTML
 * (search engines and AI answer engines can read it) while still opening and closing like an accordion.
 * Pair it with faqPageJsonLd(sameList) in seoConfig so the visible text and the structured data match.
 */
export function FaqList({ faqs, openFirst = true }: { faqs: FeatureFaq[]; openFirst?: boolean }) {
  return (
    <div className="space-y-4">
      {faqs.map((faq, index) => (
        <details
          key={faq.question}
          open={openFirst && index === 0}
          className="group rounded-2xl border border-gray-200 bg-white shadow-sm open:border-purple-200"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left [&::-webkit-details-marker]:hidden">
            <h3 className="text-lg font-semibold text-gray-900">{faq.question}</h3>
            <ChevronDown className="h-5 w-5 shrink-0 text-purple-600 transition-transform group-open:rotate-180" />
          </summary>
          <p className="px-6 pb-5 text-gray-600 leading-relaxed">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
