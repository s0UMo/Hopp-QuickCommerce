import { LegalPageShell, type LegalSection } from "@/components/legal/LegalPageShell";

const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "Using Hopp",
    paragraphs: [
      "Hopp provides rapid neighborhood grocery and daily-essentials delivery from local dark stores. By creating an account or placing an order, you agree to provide accurate contact and delivery address details.",
      "Orders are fulfilled within serviceable dark-store catchments. Delivery ETAs shown on product pages, the basket, and live order tracking are estimates and may vary due to weather, traffic, or store volume.",
    ],
  },
  {
    title: "Pricing, Quantity Limits & Availability",
    paragraphs: [
      "All product prices are displayed in Indian Rupees (₹) inclusive of applicable taxes. To ensure fair availability of daily staples across neighborhoods, customers may order up to 5 units per SKU in a single order.",
      "Orders under ₹199 carry a ₹25 delivery fee; orders of ₹199 or more qualify for free delivery unless otherwise noted at checkout.",
    ],
  },
  {
    title: "Payments & Hopp Wallet",
    paragraphs: [
      "Payments can be completed via Razorpay (UPI, cards) or Hopp Wallet, including split wallet + online payments. Wallet top-ups and order deductions are verified server-side before fulfillment begins.",
      "If an online payment is cancelled or fails verification before completion, pending orders are automatically cancelled and any reserved wallet portion remains untouched.",
    ],
  },
  {
    title: "Delivery Handoff & Cancellations",
    paragraphs: [
      "Each confirmed order generates a 4-digit delivery OTP displayed on your order tracking screen. Please share this OTP with your Hopp delivery partner upon arrival to complete handoff.",
      "If an item becomes unavailable after order placement, our warehouse team or customer support will assist with an update or refund.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPageShell
      activeRoute="/terms"
      title="Terms & Conditions"
      subtitle="The rules and service terms governing orders, Hopp Wallet, and deliveries on Hopp."
      lastUpdated="December 28, 2026"
      sections={TERMS_SECTIONS}
    />
  );
}
