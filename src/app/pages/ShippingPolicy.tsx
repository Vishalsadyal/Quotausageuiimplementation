import MarketingInfoPage from "../components/marketing/MarketingInfoPage";

export default function ShippingPolicy() {
  return (
    <MarketingInfoPage
      eyebrow="Shipping & Delivery Policy"
      title="Everything is delivered online"
      description="AutoApply CV is an online service. We don't ship any physical products, so there are no shipping charges."
      metrics={[
        { label: "Last updated", value: "December 4, 2026" },
        { label: "Delivery", value: "Online", note: "to your account" },
      ]}
      sections={[
        {
          title: "When you get what you paid for",
          bullets: [
            "Plans and Hires are added to your account after Razorpay confirms the payment, usually within a few minutes.",
            "Sign in with the same account you paid from to use them.",
            "The Chrome extension is free to install from the Chrome Web Store.",
          ],
        },
        {
          title: "Paid, but nothing changed?",
          bullets: [
            "Refresh your dashboard and open Billing to check your plan.",
            "If it is still missing after an hour, email billing@autoapplycv.in with your Razorpay payment ID.",
            "If we can't add what you paid for, we refund the payment.",
          ],
          link: { label: "Refund & Cancellation Policy", to: "/refund-policy" },
        },
      ]}
      ctaTitle="Still waiting for your plan?"
      ctaDescription="Send us your Razorpay payment ID and we'll check it."
      primaryAction={{ label: "Contact Support", to: "/contact" }}
      secondaryAction={{ label: "Refund Policy", to: "/refund-policy" }}
    />
  );
}
