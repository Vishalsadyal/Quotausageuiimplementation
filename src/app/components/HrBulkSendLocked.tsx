import { useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Bot, Check, Lock, Mail, MessageCircle, Send, X, Zap } from "lucide-react";
import { useUpgradePrice } from "../hooks/useUpgradePrice";

// "Message all" for people without Pro Connect (HR Contacts, free and Pro): the same button as the real one
// (HrBulkSend) with a lock, so they see the feature exists. Clicking explains what it does and links to the
// upgrade. It never sends anything.

const fmt = (n: number) => n.toLocaleString("en-IN");

export function HrBulkSendLocked({ whatsapp, email }: { whatsapp: number; email: number }) {
  const [open, setOpen] = useState(false);
  const q = useUpgradePrice("connect");
  const price = q?.finalRupees ?? 499;
  const total = whatsapp + email;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
        title="Pro Connect: message every recruiter in one click"
      >
        <Send className="h-3.5 w-3.5" />
        Message all ({fmt(whatsapp)} WhatsApp · {fmt(email)} email)
        <span className="ml-0.5 inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
          <Lock className="h-3 w-3" /> Pro Connect
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Message all recruiters">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="relative bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-800 px-5 py-4 text-white">
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-1 text-purple-200 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
              <div className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">
                <Bot className="h-3 w-3 text-amber-300" /> Automatic sending
              </div>
              <h3 className="mt-1.5 text-lg font-black leading-snug">
                Message all <span className="text-amber-300">{fmt(total)} recruiters</span> in one click
              </h3>
              <p className="mt-0.5 text-xs text-purple-100">You write the message once. AutoApply CV sends it for you while you do something else.</p>
            </div>

            <div className="space-y-3 px-5 py-4 text-sm text-gray-700">
              <ol className="space-y-2">
                {[
                  ["Pick the recruiters", "Filter by role, location, experience. Everyone in view gets your message."],
                  ["Click Message all", "Your intro, your details and your resume link are filled in for each recruiter."],
                  ["It sends by itself", "WhatsApp Web and Gmail send one by one, with a pause in between, never to the same person twice."],
                ].map(([title, text], i) => (
                  <li key={title} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-black text-emerald-700">{i + 1}</span>
                    <span>
                      <b className="text-gray-900">{title}.</b> <span className="text-gray-600">{text}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">
                  <MessageCircle className="h-3.5 w-3.5" /> {fmt(whatsapp)} on WhatsApp
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-1 font-semibold text-sky-700">
                  <Mail className="h-3.5 w-3.5" /> {fmt(email)} by email
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-700">
                  <Check className="h-3.5 w-3.5" /> Your resume link in every message
                </span>
              </div>
            </div>

            <div className="border-t border-gray-100 px-5 py-4">
              <Link
                to="/dashboard/billing?plan=connect"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-3 text-sm font-black text-gray-950 shadow hover:from-amber-300 hover:to-amber-400"
              >
                <Zap className="h-4 w-4 fill-gray-950" />
                Unlock Message all · ₹{fmt(price)}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <p className="mt-2 text-center text-[11px] text-gray-500">Pro Connect · Chrome extension needed for automatic sending</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
