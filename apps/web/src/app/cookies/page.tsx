import { LegalPageShell, type LegalSection } from "@/components/legal/LegalPageShell";

const COOKIE_SECTIONS: LegalSection[] = [
  {
    title: "What Cookies & Local Storage We Use",
    paragraphs: [
      "Hopp uses strictly necessary browser cookies and local storage to keep you signed in, remember your selected delivery address, and preserve the items in your shopping basket across page reloads.",
    ],
  },
  {
    title: "Essential Authentication Cookies",
    paragraphs: [
      "Supabase authentication sets secure session cookies and tokens so your account, saved addresses, order history, and Hopp Wallet balance remain accessible as you navigate between pages.",
    ],
  },
  {
    title: "Basket & Location Preferences",
    paragraphs: [
      "Your active cart items and selected delivery pin are stored locally in browser storage (`hopp-cart`) so you do not lose your basket if you refresh or return later.",
    ],
  },
  {
    title: "Third-Party Services",
    paragraphs: [
      "When you open checkout, Razorpay may set functional fraud-prevention cookies to process test or live payments securely. Map views use OpenStreetMap / Nominatim services for address lookup and live rider tracking.",
    ],
  },
];

export default function CookiePolicyPage() {
  return (
    <LegalPageShell
      activeRoute="/cookies"
      title="Cookie Policy"
      subtitle="How Hopp uses essential cookies and local storage for authentication, basket state, and checkout."
      lastUpdated="December 28, 2026"
      sections={COOKIE_SECTIONS}
    />
  );
}
