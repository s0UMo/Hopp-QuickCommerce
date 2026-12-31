"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import { HoppLogo } from "@/components/ui/HoppLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { cn } from "@/lib/cn";

const BLUEPRINT_STEPS = [
  {
    image: "/partner/setting-up-store.jpg",
    title: "Setting up store",
    description:
      "We'll help you find the right strategic location & we'll set up all the essential processes.",
  },
  {
    image: "/partner/hiring-people.jpg",
    title: "Hiring the right people",
    description:
      "Pick the right people from your community & train them using our proven modules.",
  },
  {
    image: "/partner/start-earning.jpg",
    title: "Start earning the returns",
    description:
      "Once the store is set up and orders start coming in, you will receive monthly payouts.",
  },
] as const;

const PARTNER_BENEFITS = [
  {
    icon: "/partner/grow-exponentially.svg",
    title: "Grow exponentially with a proven business model",
    description:
      "Scale your business with a proven model designed for rapid and sustainable growth.",
  },
  {
    icon: "/partner/leverage.svg",
    title: "Leverage our marketing efforts & customer base",
    description:
      "Use Hopp's marketing power and extensive customer base to boost your store's visibility.",
  },
  {
    icon: "/partner/manage-store.svg",
    title: "Manage your store with tested processes & SLAs",
    description:
      "Operate seamlessly with Hopp's dark-store inventory tools, picking workflows, and SLA tracking.",
  },
  {
    icon: "/partner/accounting.svg",
    title: "Get transparent accounting of your returns",
    description:
      "Track and manage returns with complete transparency for better financial clarity.",
  },
  {
    icon: "/partner/purchase-transaction.svg",
    title: "Help your community with all the essentials they need",
    description:
      "Provide your community with essential products and build a strong local presence.",
  },
] as const;

const PARTNER_STORIES = [
  {
    name: "Mahesh Kulkarni",
    subtitle: "Dark store partner · Indiranagar, Bengaluru",
    avatar: "/partner/hero-partner-1.jpg",
    rating: 5,
    metric: "1,100+ daily orders",
    quote:
      "Hopp handled the catchment mapping, racking layout, and SLA playbooks from day one. Within four months our store reached steady daily volume without spending a rupee on local ads.",
  },
  {
    name: "Ekansh Agarwal",
    subtitle: "Operates 4 dark stores · Bengaluru & Kolkata",
    avatar: "/partner/hero-partner-3.jpg",
    rating: 5,
    metric: "4 dark stores",
    quote:
      "What sets Hopp apart is the warehouse dashboard and transparent monthly settlement. Picking and rider handoffs stay smooth even during weekend peaks, which made scaling to 4 hubs straightforward.",
  },
  {
    name: "Kiran Chatterjee",
    subtitle: "Dark store partner · Salt Lake, Kolkata",
    avatar: "/partner/hero-partner-6.jpg",
    rating: 5,
    metric: "Under 2 min pack time",
    quote:
      "Hiring from our own neighborhood and following Hopp's training modules got our team packing orders in under two minutes. Our monthly payouts have been predictable and on time every single cycle.",
  },
] as const;

const PARTNER_FAQS = [
  {
    question: "How will my store get orders?",
    answer:
      "All the demand is driven by the Hopp app. Orders placed within your store's catchment automatically flow to your warehouse dashboard. You don't need any local marketing to generate orders.",
  },
  {
    question: "What will be my core responsibilities?",
    answer:
      "As a Hopp Growth Partner, you'll be responsible for creating processes and ensuring a smooth flow of inventory and outbound operations including picking, packing, billing, and a seamless handover to our delivery partners.",
  },
  {
    question: "Do I deliver the orders to customers?",
    answer:
      "No, your responsibility ends at handing over packed orders to delivery partners. Hopp's delivery fleet handles the last-mile deliveries to customers.",
  },
  {
    question: "How soon can I break even in this business?",
    answer:
      "The ROI of your investment depends on your store's throughput, efficiency, and service levels. Our transparent revenue-share models and demand density create a clear path to profitability.",
  },
] as const;

export default function PartnerWithUsPage() {
  const { user, profile } = useAuth();

  const [registerModalOpen, setRegisterModalOpen] = React.useState(false);

  const [activeStory, setActiveStory] = React.useState(0);
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number | null>(0);

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [city, setCity] = React.useState("");
  const [locality, setLocality] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (profile?.fullName && !fullName) setFullName(profile.fullName);
    if (user?.email && !email) setEmail(user.email);
  }, [profile?.fullName, user?.email, fullName, email]);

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
    if (!email.trim().includes("@")) {
      setFormError("Please enter a valid email address.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setFormError("Please enter a valid 10-digit phone number.");
      return;
    }
    if (city.trim().length < 2) {
      setFormError("Please enter your preferred city.");
      return;
    }
    setFormError(null);
    setSubmitted(true);
  };

  const currentStory = PARTNER_STORIES[activeStory] ?? PARTNER_STORIES[0];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* 1. Hero Section */}
      <section className="border-b border-hairline-soft bg-surface-soft px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1040px] flex-col items-center gap-8 md:flex-row md:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex w-full flex-col gap-3 md:w-2/5 md:py-8"
          >
            <div className="flex items-center gap-2.5">
              <HoppLogo />
              <span className="rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-[12px] font-semibold text-rausch">
                Growth Partner
              </span>
            </div>

            <h1 className="font-display text-[28px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">
              Enter the perfect playground for your ambition
            </h1>

            <p className="text-[14px] leading-[1.5] text-muted md:max-w-[300px]">
              Own and operate a neighborhood Hopp dark store delivering daily essentials in minutes.
            </p>

            <div className="pt-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openRegisterModal}
              >
                Register Now
              </Button>
            </div>
          </motion.div>

          {/* 3-Column Partner Collage */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.05, ease: "easeOut" }}
            className="flex w-full gap-2.5 md:w-3/5"
          >
            <div className="flex flex-1 flex-col justify-center gap-2.5">
              <img
                src="/partner/hero-partner-1.jpg"
                alt="Hopp Growth Partner 1"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
              <img
                src="/partner/hero-partner-2.jpg"
                alt="Hopp Growth Partner 2"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
            </div>

            <div className="flex flex-1 flex-col gap-2.5">
              <img
                src="/partner/hero-partner-3.jpg"
                alt="Hopp Growth Partner 3"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
              <img
                src="/partner/hero-partner-4.jpg"
                alt="Hopp Growth Partner 4"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
              <img
                src="/partner/hero-partner-5.jpg"
                alt="Hopp Growth Partner 5"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
            </div>

            <div className="flex flex-1 flex-col justify-center gap-2.5">
              <img
                src="/partner/hero-partner-6.jpg"
                alt="Hopp Growth Partner 6"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
              <img
                src="/partner/hero-partner-7.jpg"
                alt="Hopp Growth Partner 7"
                className="aspect-square w-full rounded-[14px] object-cover"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. What is Hopp Growth Partner + Blueprint */}
      <section className="bg-canvas px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1040px]">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
              What is Hopp Growth Partner program?
            </h2>
            <p className="text-[14px] leading-[1.55] text-muted">
              An opportunity for you to run a dark store, fulfil last-minute needs in your area and be a part of the fastest chapter in India&apos;s quick-commerce story.
            </p>
          </div>

          <div className="mt-12">
            <h3 className="font-display text-[22px] font-bold tracking-[-0.02em] text-ink">
              How the magic happens
            </h3>
            <p className="mt-1 text-[14px] text-muted">
              The blueprint of your growth
            </p>

            <div className="mt-8 grid gap-10 md:grid-cols-3 md:gap-6">
              {BLUEPRINT_STEPS.map((step) => (
                <div key={step.title} className="text-center">
                  <div className="overflow-hidden rounded-[14px] border border-hairline-soft bg-surface-soft">
                    <img
                      src={step.image}
                      alt={step.title}
                      className="h-auto w-full object-cover"
                    />
                  </div>
                  <h4 className="mt-4 text-[16px] font-semibold text-ink">
                    {step.title}
                  </h4>
                  <p className="mt-1.5 text-[13px] leading-[1.45] text-muted">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. What's in it for you? */}
      <section className="border-y border-hairline-soft bg-surface-soft px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1040px]">
          <div className="mb-8">
            <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
              What&apos;s in it for you?
            </h2>
            <p className="mt-1 text-[14px] text-muted">
              Benefits of becoming a Hopp Growth Partner
            </p>
          </div>

          <div className="overflow-hidden rounded-[14px] border border-hairline bg-canvas">
            <div className="grid md:grid-cols-3">
              {PARTNER_BENEFITS.slice(0, 3).map((benefit, idx) => (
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
              {PARTNER_BENEFITS.slice(3).map((benefit, idx) => (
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

      {/* 4. Dark Community & Testimonials Section */}
      <section className="bg-ink px-4 py-16 text-white sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1040px] flex-col items-center gap-10 md:flex-row">
          <div className="w-full space-y-5 md:w-2/5">
            <h2 className="font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] text-white">
              Join a community of entrepreneurs in shaping the future today!
            </h2>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openRegisterModal}
            >
              Register Now
            </Button>
          </div>

          <div className="w-full md:w-3/5">
            <div className="relative flex items-center gap-3">
              <button
                type="button"
                aria-label="Previous partner story"
                onClick={() =>
                  setActiveStory((i) =>
                    i === 0 ? PARTNER_STORIES.length - 1 : i - 1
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
                      <div className="flex items-center gap-1" aria-label={`${currentStory.rating} out of 5 stars`}>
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
                aria-label="Next partner story"
                onClick={() =>
                  setActiveStory((i) => (i + 1) % PARTNER_STORIES.length)
                }
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/10 sm:flex"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex justify-center gap-2">
              {PARTNER_STORIES.map((story, idx) => (
                <button
                  key={story.name}
                  type="button"
                  aria-label={`View story ${idx + 1}`}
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
            {PARTNER_FAQS.map((faq, idx) => {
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

      {/* Partner Registration Modal */}
      <Modal
        open={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title="Register as a Hopp Growth Partner"
      >
        {submitted ? (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2
              className="mx-auto h-10 w-10 text-emerald-600"
              strokeWidth={1.75}
            />
            <div>
              <h3 className="text-[17px] font-bold text-ink">
                Application received
              </h3>
              <p className="mt-1 text-[14px] leading-[1.5] text-muted">
                Thank you, {fullName.trim()}. Our dark-store expansion team will reach out to{" "}
                <span className="font-medium text-ink">{email.trim()}</span> shortly for{" "}
                <span className="font-medium text-ink">{city.trim()}</span>.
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
              label="Email address"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
                label="Preferred Locality"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
              />
            </div>

            {formError && (
              <p className="text-[13px] font-medium text-error">{formError}</p>
            )}

            <Button type="submit" variant="primary" className="w-full">
              Submit Partner Application
            </Button>
          </form>
        )}
      </Modal>

      <SupportChatWidget />
    </div>
  );
}
