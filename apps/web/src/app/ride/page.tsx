"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import { HoppLogo } from "@/components/ui/HoppLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { cn } from "@/lib/cn";

const RIDER_STEPS = [
  {
    image: "/partner/setting-up-store.jpg",
    step: "Step 01",
    title: "Select your neighborhood zone",
    description:
      "Pick a dark store close to home and submit your Aadhaar, PAN, and bank details in under 2 minutes.",
  },
  {
    image: "/partner/hiring-people.jpg",
    step: "Step 02",
    title: "Choose your vehicle & shifts",
    description:
      "Ride with your own motorcycle, scooter, EV, or bicycle. Pick morning, evening, weekend, or full-time slots.",
  },
  {
    image: "/partner/start-earning.jpg",
    step: "Step 03",
    title: "Deliver & get weekly payouts",
    description:
      "Collect your Hopp delivery kit at your hub, complete short 1–3 km trips, and receive direct Monday payouts.",
  },
] as const;

const RIDER_BENEFITS = [
  {
    icon: "/ride/ride-payouts.svg",
    title: "Weekly direct bank payouts",
    description:
      "Earnings are transferred straight to your bank account every Monday with a transparent per-trip ledger.",
  },
  {
    icon: "/ride/ride-zone.svg",
    title: "Short 1–3 km hyperlocal trips",
    description:
      "Every pickup starts at one nearby dark store, saving fuel and letting you complete more orders per hour.",
  },
  {
    icon: "/ride/ride-flex.svg",
    title: "Flexible full & part-time shifts",
    description:
      "Go online whenever it suits you—ideal for full-time earners, college students, or weekend riders.",
  },
  {
    icon: "/ride/ride-bonus.svg",
    title: "Peak-hour & target slab bonuses",
    description:
      "Unlock extra daily order incentives plus surge payouts during busy evening hours and rainy weather.",
  },
  {
    icon: "/ride/ride-insurance.svg",
    title: "On-duty accident & health cover",
    description:
      "Ride with peace of mind knowing active delivery partners receive accident and medical insurance support.",
  },
] as const;

const RIDER_STORIES = [
  {
    name: "Arjun Nair",
    subtitle: "EV rider · Indiranagar, Bengaluru",
    avatar: "/ride/ride-hero-1.jpg",
    rating: 5,
    metric: "₹41,000 / month",
    quote:
      "Because all pickups come from the same Indiranagar dark store within a 2.5 km radius, I finish 22 to 25 orders a day without exhausting long highway rides. Weekly payouts arrive every Monday morning without fail.",
  },
  {
    name: "Rohan Das",
    subtitle: "Part-time rider · Salt Lake, Kolkata",
    avatar: "/partner/hero-partner-7.jpg",
    rating: 5,
    metric: "₹18,500 / month · Part-time",
    quote:
      "I ride evenings after college from 6 PM to 10 PM. Peak-hour bonuses easily cover my expenses, and the handoff at the store takes less than two minutes.",
  },
  {
    name: "Vikram Yadav",
    subtitle: "Full-time rider · Koramangala, Bengaluru",
    avatar: "/partner/hero-partner-4.jpg",
    rating: 5,
    metric: "175+ weekly trips",
    quote:
      "The app shows exact order pay and distance before you head out, and customer tips go 100% to us. Switching to Hopp was the best move for my family's monthly income.",
  },
] as const;

const RIDER_FAQS = [
  {
    question: "What documents do I need to join as a Hopp rider?",
    answer:
      "You only need an Aadhaar Card or Voter ID, PAN Card, active bank account details for weekly payouts, and a smartphone. If you ride a petrol two-wheeler, a valid Driving Licence and Vehicle RC are also required.",
  },
  {
    question: "Can I deliver using an electric scooter or bicycle?",
    answer:
      "Yes. You can deliver with your own motorcycle, scooter, EV, or bicycle. Driving licences are not required for bicycles or exempted low-speed electric scooters.",
  },
  {
    question: "How and when do I receive my payouts?",
    answer:
      "Your per-order base pay, distance pay, target incentives, and 100% of customer tips are settled directly to your linked bank account every Monday.",
  },
  {
    question: "How far do I have to travel for each delivery?",
    answer:
      "Unlike restaurant food delivery across the city, Hopp quick-commerce trips start from a single neighborhood dark store and typically cover 1 to 3 km—keeping fuel costs low and trip counts high.",
  },
] as const;

const VEHICLE_OPTIONS = [
  "Motorcycle / Scooter",
  "Electric Scooter (EV)",
  "Bicycle",
] as const;

const SHIFT_OPTIONS = ["Full-time", "Part-time / Weekends"] as const;

export default function RideWithUsPage() {
  const { user, profile } = useAuth();

  const [registerModalOpen, setRegisterModalOpen] = React.useState(false);
  const [activeStory, setActiveStory] = React.useState(0);
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number | null>(0);

  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [city, setCity] = React.useState("");
  const [zone, setZone] = React.useState("");
  const [vehicleType, setVehicleType] = React.useState<string>(VEHICLE_OPTIONS[0]);
  const [shiftType, setShiftType] = React.useState<string>(SHIFT_OPTIONS[0]);
  const [submitted, setSubmitted] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (profile?.fullName && !fullName) setFullName(profile.fullName);
  }, [profile?.fullName, user, fullName]);

  const openRegisterModal = () => {
    setSubmitted(false);
    setFormError(null);
    setRegisterModalOpen(true);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setFormError("Please enter your full name.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setFormError("Please enter a valid 10-digit phone number.");
      return;
    }
    if (city.trim().length < 2) {
      setFormError("Please enter your city.");
      return;
    }
    setFormError(null);
    setSubmitted(true);
  };

  const currentStory = RIDER_STORIES[activeStory] ?? RIDER_STORIES[0];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* 1. Hero Section */}
      <section className="border-b border-hairline-soft bg-surface-soft px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1040px] flex-col items-center gap-8 md:flex-row md:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex w-full flex-col gap-3.5 md:w-[46%]"
          >
            <div className="flex items-center gap-2.5">
              <HoppLogo />
              <span className="rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-[12px] font-semibold text-rausch">
                Delivery Partner
              </span>
            </div>

            <h1 className="font-display text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-ink sm:text-[32px]">
              Earn up to ₹45,000/month delivering in your area
            </h1>

            <p className="text-[14px] leading-[1.55] text-muted">
              Short 1–3 km dark-store trips, weekly bank payouts every Monday, and complete shift freedom—ride on your own schedule.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openRegisterModal}
              >
                Join as a Rider
              </Button>
              <span className="text-[12px] font-medium tabular-nums text-muted">
                Weekly payouts · 1–3 km zones
              </span>
            </div>
          </motion.div>

          {/* Rider Editorial Photo Grid */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.05, ease: "easeOut" }}
            className="grid w-full grid-cols-[1.25fr_1fr] gap-2.5 md:w-[54%]"
          >
            <img
              src="/ride/ride-hero-1.jpg"
              alt="Hopp delivery rider with electric scooter"
              className="h-full min-h-[260px] w-full rounded-[14px] object-cover"
            />
            <div className="flex flex-col gap-2.5">
              <img
                src="/ride/ride-hero-2.jpg"
                alt="Hopp female delivery partner with electric bike"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
              <img
                src="/partner/hero-partner-7.jpg"
                alt="Hopp dark-store dispatch handoff"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Start Delivering in 3 Steps */}
      <section className="bg-canvas px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1040px]">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
              Start delivering in 3 easy steps
            </h2>
            <p className="text-[14px] leading-[1.55] text-muted">
              Fast digital onboarding so you can pick a nearby hub and start earning right away.
            </p>
          </div>

          <div className="mt-8 grid gap-10 md:grid-cols-3 md:gap-6">
            {RIDER_STEPS.map((item) => (
              <div key={item.step} className="text-center">
                <div className="overflow-hidden rounded-[14px] border border-hairline-soft bg-surface-soft">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-auto w-full object-cover"
                  />
                </div>
                <div className="mt-4 text-[12px] font-bold uppercase tracking-wide tabular-nums text-rausch">
                  {item.step}
                </div>
                <h3 className="mt-1 text-[16px] font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-[1.45] text-muted">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Why Ride With Hopp */}
      <section className="border-y border-hairline-soft bg-surface-soft px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1040px]">
          <div className="mb-8">
            <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
              Why ride with Hopp?
            </h2>
            <p className="mt-1 text-[14px] text-muted">
              Built for predictable income, short routes, and full flexibility
            </p>
          </div>

          <div className="overflow-hidden rounded-[14px] border border-hairline bg-canvas">
            <div className="grid md:grid-cols-3">
              {RIDER_BENEFITS.slice(0, 3).map((benefit, idx) => (
                <div
                  key={benefit.title}
                  className={cn(
                    "border-b border-hairline p-6",
                    idx < 2 && "md:border-r"
                  )}
                >
                  <img
                    src={benefit.icon}
                    alt={benefit.title}
                    className="h-16 w-16 object-contain"
                  />
                  <h3 className="mt-4 text-[15px] font-semibold leading-snug text-ink">
                    {benefit.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[1.45] text-muted">
                    {benefit.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2">
              {RIDER_BENEFITS.slice(3).map((benefit, idx) => (
                <div
                  key={benefit.title}
                  className={cn(
                    "p-6",
                    idx === 0 && "border-b border-hairline md:border-b-0 md:border-r"
                  )}
                >
                  <img
                    src={benefit.icon}
                    alt={benefit.title}
                    className="h-16 w-16 object-contain"
                  />
                  <h3 className="mt-4 text-[15px] font-semibold leading-snug text-ink">
                    {benefit.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[1.45] text-muted">
                    {benefit.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Dark Community & Rider Reviews Section */}
      <section className="bg-ink px-4 py-16 text-white sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1040px] flex-col items-center gap-10 md:flex-row">
          <div className="w-full space-y-5 md:w-2/5">
            <h2 className="font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] text-white">
              Join thousands of riders powering 10-minute deliveries across India.
            </h2>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openRegisterModal}
            >
              Join as a Rider
            </Button>
          </div>

          <div className="w-full md:w-3/5">
            <div className="relative flex items-center gap-3">
              <button
                type="button"
                aria-label="Previous rider review"
                onClick={() =>
                  setActiveStory((i) =>
                    i === 0 ? RIDER_STORIES.length - 1 : i - 1
                  )
                }
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/10 sm:flex"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="w-full">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentStory.name}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="rounded-[14px] border border-white/15 bg-white/5 p-6 sm:p-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className="flex items-center gap-1"
                        aria-label={`${currentStory.rating} out of 5 stars`}
                      >
                        {Array.from({ length: currentStory.rating }).map((_, idx) => (
                          <Star
                            key={idx}
                            className="h-4 w-4 fill-rausch text-rausch"
                          />
                        ))}
                      </div>
                      <span className="rounded-full border border-white/20 px-3 py-1 text-[12px] font-semibold tabular-nums text-white/90">
                        {currentStory.metric}
                      </span>
                    </div>

                    <p className="mt-5 text-[16px] leading-[1.6] text-white/95 sm:text-[17px]">
                      &ldquo;{currentStory.quote}&rdquo;
                    </p>

                    <div className="mt-6 flex items-center gap-3.5 border-t border-white/15 pt-5">
                      <img
                        src={currentStory.avatar}
                        alt={currentStory.name}
                        className="h-12 w-12 shrink-0 rounded-full border border-white/20 object-cover"
                      />
                      <div>
                        <div className="text-[15px] font-semibold text-white">
                          {currentStory.name}
                        </div>
                        <div className="text-[13px] text-white/70">
                          {currentStory.subtitle}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              <button
                type="button"
                aria-label="Next rider review"
                onClick={() =>
                  setActiveStory((i) => (i + 1) % RIDER_STORIES.length)
                }
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/10 sm:flex"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex justify-center gap-2">
              {RIDER_STORIES.map((story, idx) => (
                <button
                  key={story.name}
                  type="button"
                  aria-label={`View review ${idx + 1}`}
                  onClick={() => setActiveStory(idx)}
                  className={cn(
                    "h-2 rounded-full transition-all duration-150",
                    activeStory === idx
                      ? "w-6 bg-rausch"
                      : "w-2 bg-white/30 hover:bg-white/50"
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Frequently Asked Questions */}
      <section className="bg-canvas px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1040px] flex-col gap-8 md:flex-row md:gap-12">
          <div className="md:w-1/3">
            <h2 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="flex flex-1 flex-col gap-3">
            {RIDER_FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.question}
                  className="overflow-hidden rounded-[12px] border border-hairline bg-canvas"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenFaqIdx((prev) => (prev === idx ? null : idx))
                    }
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-soft"
                  >
                    <span className="text-[15px] font-semibold text-ink">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted transition-transform duration-150",
                        isOpen && "rotate-180 text-ink"
                      )}
                      strokeWidth={2}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <p className="border-t border-hairline-soft px-5 py-4 text-[14px] leading-[1.55] text-body">
                          {faq.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Rider Onboarding Modal */}
      <Modal
        open={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title="Join as a Hopp Delivery Partner"
      >
        {submitted ? (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2
              className="mx-auto h-10 w-10 text-emerald-600"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="text-[17px] font-bold text-ink">
                Rider application received
              </h3>
              <p className="mt-1 text-[14px] leading-[1.5] text-muted">
                Thank you, {fullName.trim()}. Our onboarding coordinator in{" "}
                <span className="font-medium text-ink">{city.trim()}</span> will call{" "}
                <span className="font-medium tabular-nums text-ink">{phone.trim()}</span>{" "}
                shortly to activate your {vehicleType.toLowerCase()} kit.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => setRegisterModalOpen(false)}
            >
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <Input
              label="Full Name"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Input
              label="Phone Number"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Input
                label="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
              <Input
                label="Preferred Zone"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
              />
            </div>

            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-muted">
                Vehicle Type
              </div>
              <div className="flex flex-wrap gap-2">
                {VEHICLE_OPTIONS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVehicleType(v)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors",
                      vehicleType === v
                        ? "border-rausch bg-rausch/10 text-rausch"
                        : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-muted">
                Shift Preference
              </div>
              <div className="flex flex-wrap gap-2">
                {SHIFT_OPTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShiftType(s)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors",
                      shiftType === s
                        ? "border-ink bg-ink text-white"
                        : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {formError && (
              <p className="text-[13px] font-medium text-error">{formError}</p>
            )}

            <Button type="submit" variant="primary" className="w-full">
              Submit Rider Application
            </Button>
          </form>
        )}
      </Modal>

      <SupportChatWidget />
    </div>
  );
}
