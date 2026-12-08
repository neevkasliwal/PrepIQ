"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { ExamId } from "@/types";
import {
  GraduationCap,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { authService } from "@/services";

export default function RegisterPage() {
  const router = useRouter();
  const { loginSuccess } = useAppStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [targetExamId, setTargetExamId] = useState<ExamId>("jee-main");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await authService.register({
        name: trimmedName,
        email: trimmedEmail,
        password,
        targetExamId,
        examYear: 2025,
        targetScore: 240,
      });
      loginSuccess(res.user, res.token, true);
      router.push("/onboarding");
    } catch (err: any) {
      setError(err?.message || "Could not create account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md coffee-shell-panel p-6 sm:p-8 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex w-12 h-12 rounded-full coffee-grad-rust text-[#FFFAF5] items-center justify-center mb-1 border border-[rgba(255,240,226,0.22)]">
          <GraduationCap className="w-6 h-6" />
        </div>
        <h1 className="text-[26px] font-semibold tracking-tight text-foreground">Create PrepIQ Account</h1>
        <p className="text-xs text-muted-foreground">Join India&apos;s competitive exam preparation workspace</p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 text-xs bg-[rgba(255,173,160,0.14)] border border-[rgba(255,173,160,0.34)] text-[#FFADA0] rounded-[12px] font-medium flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleRegister} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="register-name" className="block text-[12.5px] font-medium text-[#E0D3C8]">
            Full Name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="register-email" className="block text-[12.5px] font-medium text-[#E0D3C8]">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="register-exam" className="block text-[12.5px] font-medium text-[#E0D3C8]">
            Target Examination
          </label>
          <select
            id="register-exam"
            value={targetExamId}
            onChange={(e) => setTargetExamId(e.target.value as ExamId)}
            className="w-full px-3 py-2 text-xs h-[40px]"
          >
            {EXAMINATIONS_LIST.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.shortName} — {exam.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="register-password" className="block text-[12.5px] font-medium text-[#E0D3C8]">
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 6 characters"
              className="w-full pl-10 pr-10 py-2 text-xs h-[40px]"
              required
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-3 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="register-confirm-password" className="block text-[12.5px] font-medium text-[#E0D3C8]">
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
            <input
              id="register-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
              required
            />
          </div>
        </div>

        <Button type="submit" disabled={loading} className="w-full gap-2">
          <span>{loading ? "Creating Account..." : "Continue to Onboarding"}</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </form>

      <div className="text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="text-[#FFD47C] font-semibold hover:underline">
          Sign In
        </Link>
      </div>
    </div>
  );
}
