"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Mail, User } from "lucide-react";
import { Button, Input, OtpInput } from "@/components/ui";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getApiUrl } from "@/lib/api";
import { useAuth } from "./AuthProvider";

interface LoginPanelProps {
  onSuccess?: () => void;
  redirectTo?: string;
}

export function LoginPanel({ onSuccess, redirectTo = "/" }: LoginPanelProps) {
  const { refreshProfile } = useAuth();
  const configured = isSupabaseConfigured();

  const [email, setEmail] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [accessToken, setAccessToken] = React.useState<string | null>(null);
  const [step, setStep] = React.useState<"email" | "otp" | "name">("email");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);

  const isEmailValid = email.trim().includes("@");

  const handleGoogleLogin = async () => {
    if (!configured) {
      setError("Supabase credentials are not configured in .env.local.");
      return;
    }
    setError(null);
    setSubmitting(true);
    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      },
    });
    if (oauthError) {
      setError(oauthError.message);
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      setError("Supabase credentials are not configured in .env.local.");
      return;
    }
    if (!isEmailValid) {
      setError("Enter a valid email address.");
      return;
    }

    setError(null);
    setInfo(null);
    setSubmitting(true);

    const supabase = createClient();
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: true,
      },
    });

    setSubmitting(false);
    if (otpError) {
      setError(otpError.message);
      return;
    }

    setInfo(`We sent a verification code to ${email.trim()}.`);
    setStep("otp");
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim().length < 6) {
      setError("Enter the verification code from your email.");
      return;
    }

    setError(null);
    setSubmitting(true);

    const supabase = createClient();
    const { data: verifyData, error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otp.trim(),
      type: "email",
    });

    if (verifyError) {
      setError(verifyError.message);
      setSubmitting(false);
      return;
    }

    const signedInUser = verifyData.user;
    if (signedInUser) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", signedInUser.id)
        .maybeSingle();

      const metaName =
        typeof signedInUser.user_metadata?.full_name === "string"
          ? signedInUser.user_metadata.full_name
          : "";
      const existingName = (prof?.full_name ?? metaName).trim();

      if (!existingName) {
        setAccessToken(verifyData.session?.access_token ?? null);
        setInfo(null);
        setStep("name");
        setSubmitting(false);
        return;
      }
    }

    await refreshProfile();
    setSubmitting(false);
    onSuccess?.();
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      setError("Please enter your name.");
      return;
    }

    setError(null);
    setSubmitting(true);

    const supabase = createClient();
    const token =
      accessToken ?? (await supabase.auth.getSession()).data.session?.access_token;

    try {
      let savedViaApi = false;
      if (token) {
        const res = await fetch(`${getApiUrl()}/api/auth/profile`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ fullName: trimmed }),
        });
        savedViaApi = res.ok;
      }

      await supabase.auth.updateUser({ data: { full_name: trimmed } });

      if (!savedViaApi) {
        const { data: userRes } = await supabase.auth.getUser();
        if (userRes.user) {
          await supabase
            .from("profiles")
            .update({ full_name: trimmed })
            .eq("id", userRes.user.id);
        }
      }

      await refreshProfile();
      setSubmitting(false);
      onSuccess?.();
    } catch {
      setError("Unable to save your name right now. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="font-display text-[22px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink">
          Groceries delivered in{" "}
          <span className="block text-rausch">minutes</span>
        </h2>
      </div>

      {!configured && (
        <div className="rounded-sm border border-hairline bg-surface-soft px-3.5 py-2.5 text-[13px] text-body">
          Add <code className="font-medium text-ink">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
          and <code className="font-medium text-ink">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
          to enable live sign-in.
        </div>
      )}

      {step === "email" ? (
        <form onSubmit={handleSendOtp} className="space-y-3.5">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(null);
            }}
            error={error ?? undefined}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || !isEmailValid}
          >
            <Mail className="mr-2 h-4 w-4" strokeWidth={1.75} />
            {submitting ? "Sending code..." : "Continue"}
          </Button>
        </form>
      ) : step === "otp" ? (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {info && <p className="text-center text-[13px] text-body">{info}</p>}
          <OtpInput
            label="One Time Password"
            length={8}
            value={otp}
            onChange={setOtp}
            error={error ?? undefined}
          />
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || otp.length < 6}
          >
            {submitting ? "Verifying..." : "Verify & sign in"}
          </Button>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setOtp("");
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            Use another email
          </button>
        </form>
      ) : (
        <form onSubmit={handleSaveName} className="space-y-4">
          <div className="text-center">
            <p className="text-[15px] font-semibold text-ink">
              What&apos;s your name?
            </p>
            <p className="mt-1 text-[13px] text-muted">
              Enter your name to complete your account setup.
            </p>
          </div>
          <Input
            label="Full Name"
            autoComplete="name"
            autoFocus
            maxLength={80}
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (error) setError(null);
            }}
            error={error ?? undefined}
          />
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || fullName.trim().length < 2}
          >
            <User className="mr-2 h-4 w-4" strokeWidth={1.75} />
            {submitting ? "Saving..." : "Save & continue"}
          </Button>
        </form>
      )}

      <p className="text-center text-[12px] leading-[1.4] text-muted">
        By continuing, you agree to our{" "}
        <Link href="/terms" className="font-medium text-rausch hover:underline">
          Terms of Use
        </Link>{" "}
        &amp;{" "}
        <Link href="/privacy" className="font-medium text-rausch hover:underline">
          Privacy Policy
        </Link>
      </p>

      {step === "email" && (
        <>
          <div className="relative flex items-center">
        <div className="flex-grow border-t border-hairline" />
        <span className="mx-3 text-[12px] font-medium text-muted">or</span>
        <div className="flex-grow border-t border-hairline" />
      </div>

      <Button
        type="button"
        variant="secondary"
        className="w-full"
        onClick={handleGoogleLogin}
        disabled={submitting}
      >
        <svg className="mr-2.5 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        Continue with Google
      </Button>
        </>
      )}
    </div>
  );
}
