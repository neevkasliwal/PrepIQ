"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/utils/cn";
import {
  ChevronDown,
  Sparkles,
  GraduationCap,
  LayoutDashboard,
  FolderOpen,
  HelpCircle,
  FileText,
  BarChart3,
  AlertOctagon,
  History,
  Bookmark,
  BookOpenCheck,
  LogOut
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface NavItem {
  name: string;
  mobileLabel: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  highlight?: boolean;
}

export const AppHeader: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, documents, bookmarks, wrongQuestions, testAttempts, resolvedWrongIds, logout } = useAppStore((state) => ({
    currentUser: state.currentUser,
    documents: state.documents,
    bookmarks: state.bookmarks,
    wrongQuestions: state.wrongQuestions,
    testAttempts: state.testAttempts,
    resolvedWrongIds: state.resolvedWrongIds,
    logout: state.logout,
  }));

  const weakCount = React.useMemo(() => {
    const resolvedSet = new Set(resolvedWrongIds);
    const ids = new Set<string>();
    wrongQuestions.forEach((w) => {
      if (!resolvedSet.has(w.questionId)) ids.add(w.questionId);
    });
    testAttempts.forEach((att) => {
      Object.entries(att.responses || {}).forEach(([qId, resp]) => {
        if (resp.isCorrect === false && !resolvedSet.has(qId)) {
          ids.add(qId);
        }
      });
    });
    return ids.size;
  }, [wrongQuestions, testAttempts, resolvedWrongIds]);

  const handleSignOut = () => {
    logout();
    router.push("/login");
  };

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const navContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (navContainerRef.current && !navContainerRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useEffect(() => {
    setOpenDropdown(null);
  }, [pathname]);

  const navGroups: { label: string; shortLabel: string; items: NavItem[] }[] = [
    {
      label: "Preparation Workflow",
      shortLabel: "Preparation",
      items: [
        { name: "Dashboard", mobileLabel: "Home", href: "/dashboard", icon: LayoutDashboard },
        { name: "My Library", mobileLabel: "Library", href: "/library", icon: FolderOpen, badge: documents.length },
        { name: "PYQs & Question Studio", mobileLabel: "Questions", href: "/pyqs", icon: HelpCircle, highlight: true },
        { name: "My Tests & Builder", mobileLabel: "Tests", href: "/tests", icon: FileText }
      ]
    },
    {
      label: "Intelligence & Analysis",
      shortLabel: "Analysis",
      items: [
        { name: "Analytics", mobileLabel: "Analytics", href: "/analytics", icon: BarChart3 },
        { name: "Weak Areas", mobileLabel: "Weak", href: "/weak-areas", icon: AlertOctagon, badge: weakCount > 0 ? `${weakCount} Active` : undefined, highlight: true },
        { name: "Previous Attempts", mobileLabel: "History", href: "/history", icon: History }
      ]
    },
    {
      label: "Revision & Resources",
      shortLabel: "Resources",
      items: [
        { name: "Bookmarks & Notebooks", mobileLabel: "Saved", href: "/bookmarks", icon: Bookmark, badge: bookmarks.length },
        { name: "References & Syllabi", mobileLabel: "Syllabi", href: "/references", icon: BookOpenCheck }
      ]
    }
  ];

  const mobileNavItems: NavItem[] = [
    ...navGroups.flatMap((g) => g.items),
    { name: "AI Mentor", mobileLabel: "Mentor", href: "/mentor", icon: Sparkles }
  ];

  const initials = (currentUser?.name || "AS")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "AS";

  return (
    <>
      <header className="min-h-[64px] border-b border-[rgba(255,240,226,0.16)] coffee-nav-blur px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-40 rounded-t-[29px] select-none">
        {/* Left: Compact Brand + Desktop Pill Navigation */}
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/dashboard" className="flex items-center space-x-2.5 group shrink-0">
            <div className="w-9 h-9 rounded-full coffee-grad-rust border border-[rgba(255,240,226,0.24)] flex items-center justify-center text-[#FFFAF5]">
              <GraduationCap className="w-[18px] h-[18px]" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="font-semibold text-[15px] tracking-tight text-[#FFFAF5]">PrepIQ</span>
                <span className="hidden min-[901px]:inline-block text-[10px] bg-[rgba(255,240,226,0.12)] text-[#FFD47C] font-semibold px-2 py-0.5 rounded-full border border-[rgba(255,212,124,0.3)]">
                  PRO
                </span>
              </div>
              <p className="text-[11px] text-[#E0D3C8] leading-none hidden lg:block">Exam Intelligence Platform</p>
            </div>
          </Link>

          <div className="h-6 w-px bg-[rgba(255,240,226,0.16)] hidden min-[901px]:block shrink-0" />

          {/* Desktop Navigation Pill Tabs with Hover & Tap Glass Dropdowns */}
          <nav ref={navContainerRef} className="hidden min-[901px]:flex items-center gap-1.5">
            {navGroups.map((group) => {
              const isOpen = openDropdown === group.label;
              const hasActiveChild = group.items.some(
                (item) => pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href))
              );

              return (
                <div
                  key={group.label}
                  className="relative"
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") {
                      setOpenDropdown(group.label);
                    }
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") {
                      setOpenDropdown(null);
                    }
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenDropdown((prev) => (prev === group.label ? null : group.label))}
                    className={cn(
                      "flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap border",
                      hasActiveChild || isOpen
                        ? "bg-[rgba(255,240,226,0.17)] text-[#FFFAF5] border-[rgba(255,240,226,0.22)] font-semibold"
                        : "bg-transparent text-[#E0D3C8] border-transparent hover:text-[#FFFAF5] hover:bg-[rgba(255,240,226,0.08)]"
                    )}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={cn(
                        "w-[15px] h-[15px] transition-transform duration-150",
                        isOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full pt-2 z-50">
                      <div className="w-64 coffee-dropdown-panel p-2 space-y-1">
                        <div className="px-2.5 py-1.5 border-b border-[rgba(255,240,226,0.14)] text-[11px] font-semibold tracking-wider text-[#E0D3C8] uppercase">
                          {group.label}
                        </div>
                        {group.items.map((item) => {
                          const isActive =
                            pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
                          const Icon = item.icon;

                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setOpenDropdown(null)}
                              className={cn(
                                "flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-colors group",
                                isActive
                                  ? "bg-[rgba(255,240,226,0.17)] text-[#FFFAF5] border border-[rgba(255,240,226,0.22)] font-semibold"
                                  : "text-[#E0D3C8] border border-transparent hover:text-[#FFFAF5] hover:bg-[rgba(255,240,226,0.08)]"
                              )}
                            >
                              <div className="flex items-center space-x-2.5 truncate">
                                <Icon
                                  className={cn(
                                    "w-[18px] h-[18px] shrink-0 transition-colors",
                                    isActive
                                      ? "text-[#FFFAF5]"
                                      : item.highlight
                                      ? "text-[#FFD47C]"
                                      : "text-[#E0D3C8] group-hover:text-[#FFFAF5]"
                                  )}
                                />
                                <span className="truncate">{item.name}</span>
                              </div>

                              {item.badge !== undefined && (
                                <span
                                  className={cn(
                                    "text-[11px] px-2 py-0.5 rounded-full font-medium tabular-nums-strict ml-2 shrink-0",
                                    item.highlight
                                      ? "bg-[rgba(255,212,124,0.20)] text-[#FFD47C] border border-[rgba(255,212,124,0.35)]"
                                      : "bg-[rgba(255,240,226,0.14)] text-[#FFFAF5]"
                                  )}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2 shrink-0">
          {/* AI Mentor Quick Trigger */}
          <Link href="/mentor" className="hidden min-[901px]:inline-flex">
            <Button size="sm" variant="outline" className="gap-1.5">
              <Sparkles className="w-[15px] h-[15px] text-[#FFD47C]" />
              <span>AI Mentor</span>
            </Button>
          </Link>

          {/* Profile & Settings (Circular gradient avatar; avatar only <= 900px) */}
          <Link
            href="/settings"
            title="Profile & Settings"
            className="inline-flex items-center gap-2 rounded-full p-0.5 min-[901px]:pr-3 bg-transparent hover:bg-[rgba(255,240,226,0.10)] transition-colors"
          >
            <div className="w-10 h-10 rounded-full coffee-grad-amber border border-[rgba(255,240,226,0.28)] flex items-center justify-center text-[#FFFAF5] text-xs font-semibold shrink-0">
              {initials}
            </div>
            <span className="hidden min-[901px]:inline text-[13px] font-medium text-[#FFFAF5]">
              Profile
            </span>
          </Link>

          {/* Sign Out */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleSignOut}
            aria-label="Sign Out"
            title="Sign Out"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </Button>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (<= 900px) */}
      <nav
        aria-label="Mobile Navigation"
        className="min-[901px]:hidden fixed bottom-2.5 left-2.5 right-2.5 z-50 coffee-nav-blur border border-[rgba(255,240,226,0.24)] rounded-[24px] px-2 py-1.5 shadow-[0_20px_50px_rgba(24,12,5,0.5)] pb-[calc(0.375rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {mobileNavItems.map((item) => {
            const isActive =
              pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center min-w-[64px] px-2.5 py-1.5 rounded-2xl transition-colors shrink-0 border",
                  isActive
                    ? "bg-[rgba(255,240,226,0.17)] text-[#FFFAF5] border-[rgba(255,240,226,0.24)] font-semibold"
                    : "bg-transparent text-[#E0D3C8] border-transparent hover:text-[#FFFAF5]"
                )}
              >
                <Icon className="w-[18px] h-[18px] mb-0.5" />
                <span className="text-[11px] leading-tight whitespace-nowrap">{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
};
