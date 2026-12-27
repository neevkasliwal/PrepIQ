"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { authService } from "@/services";
import { AppHeader } from "./AppHeader";

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, setUser, setAuthenticated, logout } = useAppStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof document !== "undefined") {
      document.documentElement.classList.add("dark");
    }
  }, []);

  const isCBTExam = pathname.includes("/tests/cbt/");
  const isAuthOrOnboarding =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password" ||
    pathname === "/onboarding";
  const isPublicRoute = pathname === "/" || isAuthOrOnboarding;

  useEffect(() => {
    if (!mounted) return;

    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("prepiq_auth_token") || sessionStorage.getItem("prepiq_auth_token")
        : null;

    if (!isPublicRoute && (!isAuthenticated || !token)) {
      if (isAuthenticated && !token) {
        logout();
      }
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    // Refresh user profile silently if token exists and session is active
    if (token && isAuthenticated) {
      authService
        .getCurrentUser()
        .then((user) => {
          setUser(user);
          setAuthenticated(true);
        })
        .catch(() => {
          logout();
          if (!isPublicRoute) {
            router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
          }
        });
    }
  }, [mounted, isPublicRoute, isAuthenticated, pathname, router, setUser, setAuthenticated, logout]);

  const hasToken =
    mounted &&
    typeof window !== "undefined" &&
    !!(localStorage.getItem("prepiq_auth_token") || sessionStorage.getItem("prepiq_auth_token"));

  if (!isPublicRoute && (!mounted || !isAuthenticated || !hasToken)) {
    return (
      <div className="min-h-screen bg-[#7D6354] text-[#FFFAF5] flex items-center justify-center p-6">
        <div className="coffee-shell-panel px-6 py-5 text-xs text-[#E0D3C8] flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFD47C] animate-pulse" />
          <span>Verifying student session...</span>
        </div>
      </div>
    );
  }

  if (isCBTExam) {
    return (
      <div className="min-h-screen bg-[#251913] text-[#FFFAF5] overflow-x-hidden">
        {children}
      </div>
    );
  }

  if (isAuthOrOnboarding) {
    return (
      <div className="min-h-screen flex flex-col bg-[#7D6354] text-[#FFFAF5] overflow-x-hidden">
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">{children}</main>
      </div>
    );
  }

  if (pathname === "/" && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#7D6354] text-[#FFFAF5] p-2.5 sm:p-5 md:p-6 overflow-x-hidden">
        <div className="max-w-[1440px] mx-auto w-full coffee-shell-panel flex flex-col min-h-[calc(100vh-1.25rem)] sm:min-h-[calc(100vh-2.5rem)] md:min-h-[calc(100vh-3rem)] overflow-x-hidden">
          <main className="flex-1 p-4 sm:p-6 md:p-8 min-w-0">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#7D6354] text-[#FFFAF5] p-2.5 sm:p-5 md:p-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] min-[901px]:pb-6 overflow-x-hidden">
      <div className="max-w-[1440px] mx-auto w-full coffee-shell-panel flex flex-col min-h-[calc(100vh-1.25rem)] sm:min-h-[calc(100vh-2.5rem)] md:min-h-[calc(100vh-3rem)] overflow-x-hidden">
        <AppHeader />
        <main className="flex-1 p-4 sm:p-6 md:p-8 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
};
