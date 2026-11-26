import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronDown, MessageCircle, ArrowRight } from 'lucide-react';
import { FAQ_PAGE_CATEGORIES } from 'src/app/seo/faqPageFaqs';

// Questions live in src/app/seo/faqPageFaqs.ts, shared with the /faq FAQPage JSON-LD.
const faqs = FAQ_PAGE_CATEGORIES;

// Guides that go deeper on each category, shown under its questions.
const RELATED: Record<string, Array<{ to: string; label: string }>> = {
  'Getting Started': [
    { to: '/how-it-works', label: 'How auto apply works, step by step' },
    { to: '/auto-apply-chrome-extension', label: 'Install the auto apply Chrome extension' },
  ],
  'Features & Functionality': [
    { to: '/auto-apply-linkedin', label: 'LinkedIn auto apply bot' },
    { to: '/naukri-auto-apply', label: 'Naukri auto apply' },
    { to: '/indeed-auto-apply', label: 'Indeed auto apply' },
    { to: '/hr-whatsapp-contacts', label: 'HR WhatsApp contacts' },
    { to: '/interview-call-ai', label: 'Interview Call AI' },
  ],
  'Pricing & Plans': [
    { to: '/pricing', label: 'Compare Free, Pro and Pro Connect pricing' },
    { to: '/recruitment-agency', label: 'Team plans for recruitment agencies' },
  ],
  'Privacy & Security': [
    { to: '/privacy-policy', label: 'Privacy policy' },
    { to: '/terms-of-service', label: 'Terms of service' },
  ],
  'Technical Support': [
    { to: '/help-center', label: 'Help center: setup and troubleshooting' },
    { to: '/contact', label: 'Contact support' },
  ],
};

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const navigate = useNavigate();


  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-purple-50 via-white to-blue-50 pt-20 pb-16">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <div className="inline-block px-4 py-2 bg-purple-100 rounded-full text-purple-700 text-sm font-semibold mb-6">
            Help Center
          </div>
          
          <h1 className="text-5xl lg:text-6xl font-bold text-gray-900 mb-6">
            Frequently Asked{' '}
            <span className="bg-[#6047f5] bg-clip-text text-transparent">
              Questions
            </span>
          </h1>
          
          <p className="text-xl text-gray-600">
            Answers about LinkedIn, Naukri and Indeed auto apply, AI resume builder tools, pricing, and job search automation
          </p>
        </div>
      </section>

      {/* FAQ Content */}
      <section className="py-24 bg-white">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          {faqs.map((category, catIndex) => (
            <div key={catIndex} className="mb-16">
              <h2 className="text-3xl font-bold text-gray-900 mb-8">
                {category.category}
              </h2>
              
              <div className="space-y-4">
                {category.questions.map((faq, faqIndex) => {
                  const globalIndex = catIndex * 100 + faqIndex;
                  const isOpen = openIndex === globalIndex;
                  
                  return (
                    <div
                      key={faqIndex}
                      className="bg-gradient-to-br from-white to-gray-50 border-2 border-gray-200 rounded-2xl overflow-hidden hover:border-purple-300 transition-all duration-200"
                    >
                      <button
                        onClick={() => setOpenIndex(isOpen ? null : globalIndex)}
                        className="w-full px-6 py-5 flex items-center justify-between text-left"
                      >
                        <span className="text-lg font-semibold text-gray-900 pr-4">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`w-6 h-6 text-purple-600 flex-shrink-0 transition-transform duration-300 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      
                      {/* Always in the page (hidden when closed), so search engines and AI see every answer. */}
                      <div hidden={!isOpen} className="px-6 pb-5 animate-in slide-in-from-top-2 duration-200">
                        <p className="text-gray-600 leading-relaxed">{faq.answer}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              {RELATED[category.category] ? (
                <p className="mt-6 text-gray-600">
                  Related:{' '}
                  {RELATED[category.category].map((link, lIndex) => (
                    <span key={link.to}>
                      {lIndex > 0 ? ' · ' : ''}
                      <Link to={link.to} className="font-semibold text-purple-700 hover:underline">
                        {link.label}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* Contact Support */}
      <section className="py-24 bg-gradient-to-br from-purple-50 to-blue-50">
        <div className="max-w-4xl mx-auto px-6 lg:px-8">
          <div className="bg-white rounded-3xl shadow-2xl p-12 text-center border border-purple-100">
            <div className="w-20 h-20 rounded-full bg-[#6047f5] flex items-center justify-center mx-auto mb-6 shadow-lg">
              <MessageCircle className="w-10 h-10 text-white" />
            </div>
            
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Still have questions?
            </h2>
            
            <p className="text-xl text-gray-600 mb-8">
              Our support team is here to help. Get in touch and we'll respond within 24 hours.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/contact"
                className="px-8 py-4 bg-[#6047f5] text-white rounded-xl font-semibold hover:shadow-xl hover:-translate-y-px transition-all duration-200"
              >
                Contact Support
              </Link>
              <button 
                onClick={() => navigate('/pricing')}
                className="px-8 py-4 bg-gradient-to-br from-purple-50 to-blue-50 text-purple-700 rounded-xl font-semibold border-2 border-purple-200 hover:border-purple-400 transition-all duration-200"
              >
                View Pricing
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Links */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                title: 'Getting Started Guide',
                description: 'Step-by-step guide to set up your account',
                link: '/how-it-works'
              },
              {
                title: 'Feature Documentation',
                description: 'Learn about all our powerful features',
                link: '/features'
              },
              {
                title: 'Auto Apply Blog Guides',
                description: 'Learn practical auto-apply and resume tactics',
                link: '/blog'
              }
            ].map((resource, index) => (
              <Link
                key={index}
                to={resource.link}
                className="group bg-gradient-to-br from-white to-gray-50 rounded-2xl p-6 border-2 border-gray-200 hover:border-purple-300 hover:shadow-lg transition-all duration-200 text-left"
              >
                <h3 className="text-xl font-bold text-gray-900 mb-2 flex items-center justify-between">
                  {resource.title}
                  <ArrowRight className="w-5 h-5 text-purple-600 group-hover:translate-x-1 transition-transform" />
                </h3>
                <p className="text-gray-600">{resource.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
