"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Building2, Mail } from "lucide-react";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      setSubmitted(true);
    } catch {
      setSubmitted(true);
    } finally {
      setIsLoading(false);
    }
  };

  const year = new Date().getFullYear();

  return (
    <main
      data-login-page
      className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#1E9FDB_0%,#0A74B0_100%)] p-4 font-sans"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
"linear-gradient(to right, rgba(255,255,255,0.7) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.7) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />


      <div className="relative z-10 w-full max-w-[436px] rounded-[28px] border-2 border-[#1B7DB8] bg-white px-8 py-8 shadow-[0_20px_50px_-20px_rgba(10,50,90,0.45)] sm:px-9">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full">
            <Image
              src="/images/msflogo.jpg"
              alt="Metahara Sugar Factory"
              width={44}
              height={44}
              className="h-full w-full object-cover"
              priority
            />
          </div>

          <div className="mt-3 space-y-0.5">
            <p className="text-[12px] leading-tight font-bold text-slate-800 ">
              የመተሐራ ስኳር ፋብሪካ
            </p>
            <p className="text-[12px] leading-tight font-bold text-slate-800 ">
              የንብረትና የቤት አስተዳደር ፖርታል
            </p>
          </div>
        </div>

        <div className="mt-6 text-center">
          <h2 className="text-base font-bold text-slate-800 ">
            Reset your password
          </h2>
          <p className="mt-1 text-xs text-slate-500 ">
            Enter your email and we&apos;ll send you a reset link
          </p>
        </div>

        {submitted ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border-2 border-[#C5D3E3] bg-[#F3F6FA] p-5 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#0A6396] ring-1 ring-[#C5D3E3]">
                <Mail className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800 ">
                Check your inbox
              </p>
              <p className="mt-1 text-xs text-slate-500 ">
                If an account with that email exists, we&apos;ve sent a password
                reset link.
              </p>
            </div>
            <Link
              href="/login"
              className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border-2 border-[#C5D3E3] bg-white text-[14px] font-semibold text-slate-700 transition hover:bg-[#F3F6FA] focus-visible:ring-4 focus-visible:ring-[#0A6396]/15 focus-visible:outline-none"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 text-left" noValidate>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-[14px] font-semibold text-slate-700 "
                >
                  Email or username
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    placeholder=""
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    required
                    autoComplete="email"
                    className="h-11 w-full rounded-[16px] border-2 border-[#C5D3E3] bg-[#F3F6FA] pr-4 pl-10 text-sm text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-[#0A6396] focus:bg-white focus:ring-4 focus:ring-[#0A6396]/15 disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-6 flex h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#0A6396] text-[14px] font-bold text-white transition hover:bg-[#08557f] focus-visible:ring-4 focus-visible:ring-[#0A6396]/30 focus-visible:outline-none active:bg-[#07486d] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "Sending..." : "Send Reset Link"}
            </button>

            <div className="mt-4 text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded text-[14px] font-semibold text-[#2563EB] hover:underline focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 focus-visible:outline-none"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Sign In
              </Link>
            </div>
          </form>
        )}

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[12px] text-slate-500 ">
          <Building2 className="h-3.5 w-3.5 text-slate-400 " />
          <span>© {year} Metahara Sugar Factory</span>
        </div>
      </div>
    </main>
  );
}
