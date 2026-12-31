import { LegalPageShell, type LegalSection } from "@/components/legal/LegalPageShell";

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "Information We Collect",
    paragraphs: [
      "When you sign up or place an order on Hopp, we collect your email address, full name, saved delivery addresses (including coordinates and landmarks), order history, product reviews, and Hopp Wallet transaction records.",
    ],
  },
  {
    title: "How We Use Your Information",
    paragraphs: [
      "Your information is used strictly to verify your account via OTP or Google sign-in, route orders to the nearest active dark store, enable real-time delivery tracking, process payments via Razorpay, and power order support in the Hopp Assistant.",
      "We do not sell your personal information to third-party advertisers.",
    ],
  },
  {
    title: "Data Retention & Account Deletion",
    paragraphs: [
      "You can update your name or manage your saved delivery addresses anytime from your Account page (/account).",
      "You may also permanently delete your account at any time under Account → Profile → Delete my account. Deleting your account removes your profile, saved addresses, order history, reviews, and Hopp Wallet records.",
    ],
  },
  {
    title: "Security",
    paragraphs: [
      "Access to user profiles, orders, and wallet balances is enforced using authenticated session tokens, server-side validation, and Postgres Row-Level Security (RLS) policies.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      activeRoute="/privacy"
      title="Privacy Policy"
      subtitle="How Hopp collects, uses, protects, and lets you delete your personal account data."
      lastUpdated="December 28, 2026"
      sections={PRIVACY_SECTIONS}
    />
  );
}
