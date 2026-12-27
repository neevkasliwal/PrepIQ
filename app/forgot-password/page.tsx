"use client";

import React, { useState } from "react";
import Link from "next/link";
import { GraduationCap, Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="w-full max-w-md coffee-shell-panel p-6 sm:p-8 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex w-12 h-12 rounded-full coffee-grad-rust text-[#FFFAF5] items-center justify-center mb-1 border border-[rgba(255,240,226,0.22)]">
          <GraduationCap className="w-6 h-6" />
        </div>
        <h1 className="text-[26px] font-semibold tracking-tight text-foreground">Reset Password</h1>
        <p className="text-xs text-muted-foreground">Enter your student email address to receive password reset links</p>
      </div>

      {submitted ? (
        <div className="p-4 rounded-[16px] bg-[rgba(200,232,158,0.12)] border border-[rgba(200,232,158,0.32)] text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-[#C8E89E] mx-auto" />
          <p className="text-xs text-[#FFFAF5]">
            A password reset link has been dispatched to <strong>{email || "aarav.sharma@prepiq.edu"}</strong>.
          </p>
          <Link href="/login" className="inline-block">
            <Button size="sm" variant="outline" className="text-xs">
              Return to Login
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Registered Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs min-h-[40px]"
                placeholder="aarav.sharma@prepiq.edu"
                required
              />
            </div>
          </div>

          <Button type="submit" className="w-full">
            Send Reset Link
          </Button>
        </form>
      )}

      <div className="text-center">
        <Link href="/login" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sign In</span>
        </Link>
      </div>
    </div>
  );
}

