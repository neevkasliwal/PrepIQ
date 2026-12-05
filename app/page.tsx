"use client";

import React from "react";
import Link from "next/link";
import {
  GraduationCap,
  Sparkles,
  ArrowRight,
  HelpCircle,
  FolderOpen,
  BarChart3,
  CheckCircle2,
  Cpu,
  BookOpenCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { useAppStore } from "@/store/useAppStore";

export default function HomePage() {
  const { isAuthenticated } = useAppStore();
  const stepGradients = [
    "coffee-grad-blue",
    "coffee-grad-olive",
    "coffee-grad-violet",
    "coffee-grad-amber",
  ];

  return (
    <div className="max-w-6xl mx-auto py-8 space-y-12">
      {/* Hero Section */}
      <div className="relative overflow-hidden coffee-feature-card coffee-grad-rust text-[#FFFAF5] p-8 md:p-12">
        <div className="relative z-10 max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[rgba(255,240,226,0.12)] border border-[rgba(255,240,226,0.22)] text-xs font-medium text-[#FFFAF5]">
            <Sparkles className="w-3.5 h-3.5 text-[#FFD47C]" />
            <span>PrepIQ Competitive Examination Platform</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight text-[#FFFAF5]">
            AI-Powered Competitive Examination Preparation Platform
          </h1>

          <p className="text-sm sm:text-base text-[#E0D3C8] leading-relaxed">
            PrepIQ connects student textbooks, verified previous-year questions, real-time CBT examination simulation, and adaptive diagnostic analytics into one cohesive preparation system.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            {isAuthenticated ? (
              <>
                <Link href="/dashboard">
                  <Button size="lg" className="gap-2">
                    <span>Enter Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/pyqs">
                  <Button size="lg" variant="outline" className="gap-2">
                    <HelpCircle className="w-4 h-4 text-[#ACC8DC]" />
                    <span>Explore PYQ Intelligence</span>
                  </Button>
                </Link>
                <Link href="/tests/cbt/test-jee-full-01">
                  <Button size="lg" variant="secondary" className="bg-[rgba(200,232,158,0.16)] hover:bg-[rgba(200,232,158,0.26)] text-[#C8E89E] border border-[rgba(200,232,158,0.3)] gap-2">
                    <Cpu className="w-4 h-4 text-[#C8E89E]" />
                    <span>Launch Live CBT Engine</span>
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button size="lg" className="gap-2">
                    <span>Sign In to Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/register">
                  <Button size="lg" variant="outline" className="gap-2">
                    <span>Create Student Account</span>
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Workflow Architecture Grid */}
      <div className="space-y-4">
        <div className="text-center space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">The PrepIQ Learning Continuum</h2>
          <p className="text-xs text-muted-foreground">End-to-end preparation architecture configured for multi-exam scalability</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="coffee-glass-card coffee-interactive-lift space-y-2.5">
            <div className={`w-8 h-8 rounded-full ${stepGradients[0]} text-[#FFFAF5] flex items-center justify-center font-semibold text-xs border border-[rgba(255,240,226,0.22)]`}>1</div>
            <h3 className="font-medium text-[15px] text-foreground">Upload & Structure</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">Upload textbooks & notes; simulated OCR extracts subjects, chapters, and key concepts.</p>
          </div>
          <div className="coffee-glass-card coffee-interactive-lift space-y-2.5">
            <div className={`w-8 h-8 rounded-full ${stepGradients[1]} text-[#FFFAF5] flex items-center justify-center font-semibold text-xs border border-[rgba(255,240,226,0.22)]`}>2</div>
            <h3 className="font-medium text-[15px] text-foreground">PYQ Intelligence</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">Filter authentic NTA/IIT questions examination-wise, chapter-wise, and year-wise.</p>
          </div>
          <div className="coffee-glass-card coffee-interactive-lift space-y-2.5">
            <div className={`w-8 h-8 rounded-full ${stepGradients[2]} text-[#FFFAF5] flex items-center justify-center font-semibold text-xs border border-[rgba(255,240,226,0.22)]`}>3</div>
            <h3 className="font-medium text-[15px] text-foreground">CBT Simulation</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">Timed NTA-style computer-based test with palette, mark for review, and section rules.</p>
          </div>
          <div className="coffee-glass-card coffee-interactive-lift space-y-2.5">
            <div className={`w-8 h-8 rounded-full ${stepGradients[3]} text-[#FFFAF5] flex items-center justify-center font-semibold text-xs border border-[rgba(255,240,226,0.22)]`}>4</div>
            <h3 className="font-medium text-[15px] text-foreground">Diagnostic Analytics</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">Identify weak chapters, analyze time management, and generate targeted practice.</p>
          </div>
        </div>
      </div>

      {/* Supported Multi-Exam Configurations */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-foreground">Configured Examination Registries</h2>
            <p className="text-xs text-muted-foreground">Dynamic marking schemes, section limits, and duration configurations</p>
          </div>
          <Link href="/references" className="text-xs text-[#FFD47C] font-medium hover:underline flex items-center gap-1">
            <span>View Official Syllabi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXAMINATIONS_LIST.map((exam) => (
            <Link
              key={exam.id}
              href={`/pyqs?exam=${exam.id}`}
              className="coffee-glass-card coffee-interactive-lift hover:border-[rgba(255,240,226,0.3)] group block"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-[#FFD47C] px-2.5 py-0.5 rounded-full bg-[rgba(255,212,124,0.14)] border border-[rgba(255,212,124,0.26)]">
                  {exam.shortName}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{exam.availableYearsCount} Years PYQs</span>
              </div>
              <h3 className="font-medium text-[15px] text-foreground group-hover:text-[#FFD47C] transition-colors">
                {exam.name}
              </h3>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{exam.tagline}</p>
              <div className="mt-3 pt-3 border-t border-[rgba(255,240,226,0.12)] flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{exam.conductingBody}</span>
                <span className="font-medium text-foreground tabular-nums">{exam.totalQuestionsDemo} Demo Items</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

