"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { ExamId } from "@/types";
import { authService } from "@/services";
import {
  GraduationCap,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Cpu,
  BarChart3,
  BookOpenCheck,
  Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";

type AuthMode = "SIGN_IN" | "CREATE_ACCOUNT";

function sanitizeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) {
    return "/dashboard";
  }
  return raw;
}

function LoginViewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = sanitizeRedirect(searchParams.get("redirect"));

  const { isAuthenticated, currentUser, loginSuccess, logout } = useAppStore();

  const [mode, setMode] = useState<AuthMode>("SIGN_IN");

  // Sign In fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);

  // Create Account fields
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regExamId, setRegExamId] = useState<ExamId>("jee-main");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError("");
  };

  const handleFillDemoAccount = () => {
    setMode("SIGN_IN");
    setEmail("aarav.sharma@prepiq.edu");
    setPassword("MockPassword123");
    setError("");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid student email address.");
      return;
    }
    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await authService.login(trimmedEmail, password);
      loginSuccess(res.user, res.token, rememberSession);
      router.push(redirectTarget);
    } catch (err: any) {
      setError(err?.message || "Invalid email or password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedName = regName.trim();
    const trimmedEmail = regEmail.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (regPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await authService.register({
        name: trimmedName,
        email: trimmedEmail,
        password: regPassword,
        targetExamId: regExamId,
        examYear: 2025,
        targetScore: 240,
      });
      loginSuccess(res.user, res.token, true);
      router.push("/onboarding");
    } catch (err: any) {
      setError(err?.message || "Could not create account. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-4xl space-y-4">
      {isAuthenticated && (
        <div className="coffee-shell-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#FFFAF5]">
            <CheckCircle2 className="w-4 h-4 text-[#C8E89E] shrink-0" />
            <span>
              Currently signed in as <strong>{currentUser.name}</strong> ({currentUser.email})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href={redirectTarget}>
              <Button size="sm" className="text-xs h-8 gap-1">
                <span>Continue to Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
            <Button size="sm" variant="outline" onClick={logout} className="text-xs h-8">
              Sign Out
            </Button>
          </div>
        </div>
      )}

      <div className="coffee-shell-panel p-4 sm:p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Feature Showcase */}
        <div className="lg:col-span-5 coffee-feature-card coffee-grad-rust flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-full bg-[rgba(255,240,226,0.16)] border border-[rgba(255,240,226,0.28)] flex items-center justify-center text-[#FFFAF5]">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <span className="font-semibold text-[17px] tracking-tight text-[#FFFAF5] block leading-none">
                  PrepIQ
                </span>
                <span className="text-[11px] text-[#E0D3C8]">Exam Intelligence Platform</span>
              </div>
            </Link>

            <div className="space-y-2">
              <h2 className="text-[22px] font-semibold tracking-tight text-[#FFFAF5] leading-snug">
                Focused preparation for JEE, NEET & GATE
              </h2>
              <p className="text-xs text-[#E0D3C8] leading-relaxed">
                Sign in to access chapter-wise previous year papers, live NTA-style CBT testing, and personalized accuracy diagnostics.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-2.5 text-xs">
                <BookOpenCheck className="w-4 h-4 text-[#FFD47C] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#FFFAF5] block">Verified PYQ Studio</span>
                  <span className="text-[11px] text-[#E0D3C8]">Chapter-mapped past papers & targeted practice sets</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-xs">
                <Cpu className="w-4 h-4 text-[#C8E89E] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#FFFAF5] block">Real-Time CBT Engine</span>
                  <span className="text-[11px] text-[#E0D3C8]">Timed sections, question palette & review tracking</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-xs">
                <BarChart3 className="w-4 h-4 text-[#ACC8DC] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#FFFAF5] block">Diagnostic Analytics</span>
                  <span className="text-[11px] text-[#E0D3C8]">Time-spent insights and chapter weak-area remediation</span>
                </div>
              </div>
            </div>
          </div>

          {/* Demo Helper Box */}
          <div className="p-3.5 rounded-[16px] bg-[rgba(37,25,19,0.48)] border border-[rgba(255,240,226,0.18)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#FFD47C] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Demo Student Account
              </span>
            </div>
            <div className="text-[11px] text-[#E0D3C8] space-y-0.5 tabular-nums">
              <div>
                Email: <code className="text-[#FFFAF5]">aarav.sharma@prepiq.edu</code>
              </div>
              <div>
                Password: <code className="text-[#FFFAF5]">MockPassword123</code>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleFillDemoAccount}
              className="w-full text-xs h-8 mt-1"
            >
              Use Demo Credentials
            </Button>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5 p-1 sm:p-2">
          {/* Mode Tabs */}
          <div className="flex items-center p-1 bg-[rgba(255,240,226,0.08)] rounded-full border border-[rgba(255,240,226,0.16)] w-fit">
            <button
              type="button"
              onClick={() => switchMode("SIGN_IN")}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mode === "SIGN_IN"
                  ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                  : "text-[#E0D3C8] hover:text-[#FFFAF5]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode("CREATE_ACCOUNT")}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mode === "CREATE_ACCOUNT"
                  ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                  : "text-[#E0D3C8] hover:text-[#FFFAF5]"
              }`}
            >
              Create Account
            </button>
          </div>

          <div>
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              {mode === "SIGN_IN" ? "Sign in to your account" : "Create your PrepIQ account"}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              {mode === "SIGN_IN"
                ? "Enter your registered email and password to continue."
                : "Set up your student credentials to track tests and study materials."}
            </p>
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

          {mode === "SIGN_IN" ? (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-[12.5px] font-medium text-[#E0D3C8]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="text-[12.5px] font-medium text-[#E0D3C8]">
                    Password
                  </label>
                  <Link href="/forgot-password" className="text-xs text-[#FFD47C] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-10 py-2 text-xs h-[40px]"
                    placeholder="Enter your password"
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

              <div className="flex items-center justify-between pt-0.5">
                <label className="flex items-center gap-2 text-xs text-[#E0D3C8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => setRememberSession(e.target.checked)}
                  />
                  <span>Keep me signed in</span>
                </label>
              </div>

              <Button type="submit" disabled={loading} className="w-full gap-2">
                <span>{loading ? "Signing in..." : "Sign In"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="reg-name" className="block text-[12.5px] font-medium text-[#E0D3C8]">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="reg-name"
                      type="text"
                      autoComplete="name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
                      placeholder="e.g. Aarav Sharma"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-exam" className="block text-[12.5px] font-medium text-[#E0D3C8]">
                    Target Exam
                  </label>
                  <select
                    id="reg-exam"
                    value={regExamId}
                    onChange={(e) => setRegExamId(e.target.value as ExamId)}
                    className="w-full px-3 py-2 text-xs h-[40px]"
                  >
                    {EXAMINATIONS_LIST.map((exam) => (
                      <option key={exam.id} value={exam.id}>
                        {exam.shortName} — {exam.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-[12.5px] font-medium text-[#E0D3C8]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="reg-password" className="block text-[12.5px] font-medium text-[#E0D3C8]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="reg-password"
                      type={showRegPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full pl-10 pr-10 py-2 text-xs h-[40px]"
                      placeholder="Min. 6 characters"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showRegPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      className="absolute right-3 top-3 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-confirm" className="block text-[12.5px] font-medium text-[#E0D3C8]">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="reg-confirm"
                      type={showRegPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 text-xs h-[40px]"
                      placeholder="Repeat password"
                      required
                    />
                  </div>
                </div>
              </div>

              <Button type="submit" disabled={loading} className="w-full gap-2">
                <span>{loading ? "Creating account..." : "Create Account & Continue"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-md coffee-shell-panel p-8 text-center text-xs text-muted-foreground">
          Loading sign-in portal...
        </div>
      }
    >
      <LoginViewContent />
    </Suspense>
  );
}
