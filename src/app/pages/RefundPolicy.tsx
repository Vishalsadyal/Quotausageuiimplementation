import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function RefundPolicy() {
  return (
    <MarketingInfoPage
      eyebrow="Refund & Cancellation Policy"
      title="Refunds and cancellations"
      description="You can cancel a subscription at any time. Payments for a plan or Hires that are already active are not refunded, except in the cases below."
      metrics={[
        { label: "Last updated", value: "December 4, 2026" },
        { label: "Ask within", value: "7 days", note: "of the payment" },
      ]}
      sections={[
        {
          title: "When we refund you",
          bullets: [
            "You were charged twice for the same plan or top-up. We refund the extra payment.",
            "You paid, but your plan or Hires were not added and we could not add them.",
            "A subscription was renewed after you had cancelled it.",
          ],
        },
        {
          title: "When we don't refund",
          bullets: [
            "The plan or Hires are active, even if you used them only a little or not at all.",
            "You did not get interviews or offers. Employers decide, and we can't promise results.",
            "LinkedIn, Naukri, Indeed or another site limited your account or changed its pages.",
            "You forgot to cancel before the renewal date.",
          ],
        },
        {
          title: "Applications that don't go through",
          description: "Skipped or failed applications, and runs you stop before submitting, don't use your daily free applies or Hires.",
        },
        {
          title: "How to cancel a subscription",
          bullets: [
            "Open Billing in your dashboard and cancel there. You keep access until the period you paid for ends, and you are not charged again.",
            "One-time plan payments don't renew, so there is nothing to cancel.",
            "Agencies can turn off auto-renew from the plan page of their team dashboard.",
          ],
        },
        {
          title: "How to ask for a refund",
          bullets: [
            "Email billing@autoapplycv.in within 7 days of the payment, from the email on your account.",
            "Include your Razorpay payment ID and what went wrong.",
            "Approved refunds go back to the way you paid. Banks usually take 5 to 7 working days to show them.",
          ],
        },
        {
          title: "Your legal rights",
          description: "Nothing on this page takes away rights you have under the consumer law that applies to you.",
        },
      ]}
      ctaTitle="Problem with a payment?"
      ctaDescription="Send us your Razorpay payment ID and we'll look into it."
      primaryAction={{ label: "Contact Support", to: "/contact" }}
      secondaryAction={{ label: "Terms of Service", to: "/terms-of-service" }}
    />
  );
}
