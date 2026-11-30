"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { AppSidebar } from "./AppSidebar";
import { AppHeader } from "./AppHeader";
import { useAppStore } from "@/store/useAppStore";
import { auth } from "@/services/firebase";

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const theme = useAppStore((state) => state.theme);

  const [authReady, setAuthReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (typeof document !== "undefined") {
      if (theme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }
  }, [theme]);

  // Ask Firebase whether someone is logged in (runs once, then on every login/logout)
  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setSignedIn(!!user);
      setAuthReady(true);
    });
  }, []);

  // Check if CBT exam or auth/onboarding
  const isCBTExam = pathname.includes("/tests/cbt/");
  const isAuthOrOnboarding =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password" ||
    pathname === "/onboarding";

  // Pages anyone can open without logging in
  const isPublic =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password";

  // Not logged in and trying to open a private page -> send to login
  useEffect(() => {
    if (authReady && !signedIn && !isPublic) {
      router.replace("/login");
    }
  }, [authReady, signedIn, isPublic, router]);

  // Show nothing while checking login (or while redirecting) to avoid flashing private pages
  if (!isPublic && (!authReady || !signedIn)) {
    return null;
  }

  if (isCBTExam) {
    // Pure distraction-free CBT interface
    return <div className="min-h-screen bg-slate-900 text-slate-100">{children}</div>;
  }

  if (isAuthOrOnboarding) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <main className="flex-1 flex items-center justify-center p-4">{children}</main>
      </div>
    );
  }

  // Standard Dashboard Layout
  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <div className="flex-1 flex h-full overflow-hidden">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <AppHeader />
          <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50 dark:bg-slate-950/40">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
};