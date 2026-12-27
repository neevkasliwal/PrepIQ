"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  AttemptAnalysisQuestion,
  LatestAttemptAnalysisResponse,
} from "@/types";
import { analyticsService } from "@/services";
import { MathView } from "@/components/ui/math-view";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend,
} from "recharts";
import {
  Eye,
  Trophy,
  ArrowRight,
  Filter,
  Check,
  X,
  BarChart3,
  Clock,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type AnalysisTab =
  | "OVERVIEW"
  | "PERFORMANCE"
  | "TIME"
  | "ATTEMPT"
  | "DIFFICULTY"
  | "MOVEMENT"
  | "JOURNEY"
  | "QUESTIONS";

const ANALYTICS_SUBDIVISIONS: { value: AnalysisTab; label: string }[] = [
  { value: "OVERVIEW", label: "Overview" },
  { value: "PERFORMANCE", label: "Performance Analysis" },
  { value: "TIME", label: "Time Analysis" },
  { value: "ATTEMPT", label: "Attempt Analysis" },
  { value: "DIFFICULTY", label: "Difficulty Analysis" },
  { value: "MOVEMENT", label: "Subject Movement" },
  { value: "JOURNEY", label: "Question Journey" },
  { value: "QUESTIONS", label: "Qs by Qs Analysis" },
];

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  return `${rem}s`;
}

function formatMinutesCompact(seconds: number): string {
  const s = Math.max(0, Number(seconds || 0));
  if (s >= 60) {
    return `${(s / 60).toFixed(s >= 600 ? 0 : 1)}m`;
  }
  return `${Math.round(s)}s`;
}

function formatSubmittedDate(iso: string): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatNum(val: number): string {
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(2).replace(/\.?0+$/, "");
}

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<AnalysisTab>("OVERVIEW");
  const [qsSubjectFilter, setQsSubjectFilter] = useState<string>("ALL");
  const [qsStatusFilter, setQsStatusFilter] = useState<string>("ALL");
  const [selectedSolutionQuestion, setSelectedSolutionQuestion] =
    useState<AttemptAnalysisQuestion | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<LatestAttemptAnalysisResponse | null>(null);

  const loadAnalysis = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await analyticsService.getLatestQualifyingAttempt();
      setPayload(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load performance analysis from the server.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalysis();
  }, [loadAnalysis]);

  const summary = payload?.summary || null;
  const questions = payload?.questions || [];

  const subjectFilterOptions = useMemo(() => {
    const names = Array.from(new Set(questions.map((q) => q.subject).filter(Boolean)));
    return ["ALL", ...names];
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchSub =
        qsSubjectFilter === "ALL" ||
        q.subject.toUpperCase() === qsSubjectFilter.toUpperCase();
      const matchStatus = qsStatusFilter === "ALL" || q.outcome === qsStatusFilter;
      return matchSub && matchStatus;
    });
  }, [questions, qsSubjectFilter, qsStatusFilter]);

  const scoreChartData = useMemo(() => {
    if (!summary) return [];
    return [
      ...summary.subjectBreakdown.map((sub) => ({
        name: sub.subjectName,
        scored: sub.score,
        total: sub.maxScore,
        fill: sub.color || "#ACC8DC",
      })),
      {
        name: "Overall",
        scored: summary.totalScore,
        total: summary.maxScore,
        fill: "#FFFAF5",
      },
    ];
  }, [summary]);

  // Loading state
  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-16 text-center space-y-2">
        <p className="text-sm font-medium text-foreground">Loading latest qualifying CBT analysis…</p>
        <p className="text-xs text-muted-foreground">Reading stored attempt records and summary.</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="max-w-2xl mx-auto py-16">
        <Card className="p-8 text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-[#FFADA0] mx-auto" />
          <h1 className="text-lg font-semibold text-foreground">Unable to Load Analysis</h1>
          <p className="text-xs text-muted-foreground">{error}</p>
          <div className="flex justify-center gap-2">
            <Button size="sm" onClick={loadAnalysis} className="gap-1.5 text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Empty state (no qualifying attempt — show NO zeros and NO sample data)
  if (!payload?.hasQualifyingAttempt || !summary) {
    return (
      <div className="max-w-2xl mx-auto py-16">
        <Card className="p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] flex items-center justify-center mx-auto">
            <BarChart3 className="w-6 h-6 text-[#FFD47C]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold text-foreground">
              No Qualifying CBT Test Yet
            </h1>
            <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
              Performance analysis is generated strictly from your most recent full-length test
              taken in CBT mode and submitted (manually or by timer expiry). Abandoned tests,
              chapter/topic drills, and non-CBT attempts are excluded.
            </p>
          </div>
          <div className="pt-2">
            <Link href="/tests">
              <Button size="sm" className="text-xs gap-1.5">
                <span>Go to Full-Length CBT Tests</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const targetTimeSec = summary.attemptQuality?.targetTimePerQuestionSec || summary.targetTimePerQuestionSec || 0;
  const markingPositive = summary.markingScheme?.positive;
  const markingNegative = summary.markingScheme?.negative;

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* 1. Header & Attempt Metadata */}
      <div className="coffee-glass-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[rgba(255,240,226,0.14)]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
              <span className="text-[#FFD47C] font-semibold">Latest Qualifying CBT</span>
              <span>/</span>
              <span>{summary.examName}</span>
              <span>/</span>
              <span className="text-foreground font-medium">{summary.testTitle}</span>
            </div>
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-foreground">
              Performance Analysis
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
              <span>Submitted: <strong className="text-foreground">{formatSubmittedDate(summary.submittedAt)}</strong></span>
              <span>•</span>
              <Badge variant="outline" className="text-[10px]">
                {summary.submissionType === "TIMER_EXPIRY"
                  ? "Timer Expired (Auto)"
                  : summary.submissionType === "VIOLATION_AUTO_SUBMIT"
                  ? "Auto-Submitted (3 Warnings)"
                  : "Submitted Manually"}
              </Badge>
              {markingPositive !== undefined && markingNegative !== undefined && (
                <>
                  <span>•</span>
                  <span className="tabular-nums">
                    Marking: +{formatNum(markingPositive)} / -{formatNum(markingNegative)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/tests">
              <Button size="sm" className="text-xs h-8 gap-1.5">
                <span>Attempt Another Test</span>
                <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </div>
        </div>

        {/* Quick Highlights Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Score</span>
            <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums">
              {formatNum(summary.totalScore)}{" "}
              <span className="text-xs text-muted-foreground font-normal">/ {formatNum(summary.maxScore)}</span>
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Accuracy</span>
            <span className="text-base sm:text-lg font-semibold text-[#C8E89E] tabular-nums">
              {summary.accuracyPercentage}%
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Attempted</span>
            <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums">
              {summary.attemptedCount}{" "}
              <span className="text-xs text-muted-foreground font-normal">/ {summary.totalQuestions}</span>
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Active Time</span>
            <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums">
              {formatDuration(summary.activeTimeSeconds)}{" "}
              <span className="text-xs text-muted-foreground font-normal">
                / {formatDuration(summary.plannedDurationSeconds)}
              </span>
            </span>
            {summary.hiddenTimeSeconds > 0 && (
              <span className="text-[10px] text-[#FFD47C] block tabular-nums">
                Tab hidden: {formatDuration(summary.hiddenTimeSeconds)}
              </span>
            )}
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] col-span-2 sm:col-span-1">
            <span className="text-[11px] text-muted-foreground font-medium block">Negative Marks</span>
            <span className="text-base sm:text-lg font-semibold text-[#FFADA0] tabular-nums">
              {summary.negativeMarksLost > 0 ? `-${formatNum(summary.negativeMarksLost)}` : "0"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Sub-Division Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[rgba(255,240,226,0.14)]">
        <label htmlFor="analytics-topic-select" className="text-[12.5px] font-medium text-[#E0D3C8]">
          Analytics Topic
        </label>
        <select
          id="analytics-topic-select"
          value={activeTab}
          onChange={(e) => setActiveTab(e.target.value as AnalysisTab)}
          className="w-full sm:w-72 text-xs font-medium px-3 py-2 rounded-[12px] border border-[rgba(255,240,226,0.2)] bg-[rgba(48,35,28,0.92)] text-[#FFFAF5] min-h-[40px]"
        >
          {ANALYTICS_SUBDIVISIONS.map((sub) => (
            <option key={sub.value} value={sub.value} className="bg-[#251913] text-[#FFFAF5]">
              {sub.label}
            </option>
          ))}
        </select>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "OVERVIEW" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          {/* Dynamic Subject Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {summary.subjectBreakdown.map((sub) => (
              <Card
                key={sub.subjectId}
                className="p-5 border-l-4 space-y-3"
                style={{ borderLeftColor: sub.color || "#ACC8DC" }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: sub.color || "#ACC8DC" }}
                    />
                    <h3 className="font-semibold text-foreground text-[15px]">{sub.subjectName}</h3>
                  </div>
                </div>

                <div className="flex items-baseline justify-between pt-1">
                  <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                    {formatNum(sub.score)}{" "}
                    <span className="text-xs text-muted-foreground font-normal">/ {formatNum(sub.maxScore)}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#C8E89E] tabular-nums">
                    {sub.attempted > 0 ? `${sub.accuracy}% Accuracy` : "—"}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center text-xs pt-2 border-t border-[rgba(255,240,226,0.12)]">
                  <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                    <span className="text-[11px] text-muted-foreground block">Correct</span>
                    <span className="font-semibold text-[#C8E89E] tabular-nums">{sub.correct}</span>
                  </div>
                  <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                    <span className="text-[11px] text-muted-foreground block">Wrong</span>
                    <span className="font-semibold text-[#FFADA0] tabular-nums">{sub.incorrect}</span>
                  </div>
                  <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                    <span className="text-[11px] text-muted-foreground block">Time</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatMinutesCompact(sub.timeSpentSeconds)}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Section-wise Performance Breakdown Table */}
          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-[15px] text-foreground">Subject-wise Performance Breakdown</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] text-[11px] font-semibold text-[#E0D3C8] uppercase">
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Attempted / Total</th>
                    <th className="py-2.5 px-3">Correct</th>
                    <th className="py-2.5 px-3">Incorrect</th>
                    <th className="py-2.5 px-3">Unattempted</th>
                    <th className="py-2.5 px-3">Accuracy</th>
                    <th className="py-2.5 px-3">Active Time</th>
                    <th className="py-2.5 px-3 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                  {summary.subjectBreakdown.map((sub) => (
                    <tr key={sub.subjectId} className="hover:bg-[rgba(255,240,226,0.05)]">
                      <td className="py-3 px-3 font-semibold flex items-center gap-2 text-foreground">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sub.color || "#ACC8DC" }} />
                        {sub.subjectName}
                      </td>
                      <td className="py-3 px-3">{sub.attempted} / {sub.totalQuestions}</td>
                      <td className="py-3 px-3 text-[#C8E89E] font-semibold">{sub.correct}</td>
                      <td className="py-3 px-3 text-[#FFADA0] font-semibold">{sub.incorrect}</td>
                      <td className="py-3 px-3 text-muted-foreground">{sub.unattempted}</td>
                      <td className="py-3 px-3 font-semibold text-foreground">
                        {sub.attempted > 0 ? `${sub.accuracy}%` : "—"}
                      </td>
                      <td className="py-3 px-3">{formatDuration(sub.timeSpentSeconds)}</td>
                      <td className="py-3 px-3 text-right font-semibold text-foreground">
                        {formatNum(sub.score)} / {formatNum(sub.maxScore)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[rgba(255,240,226,0.06)] font-semibold border-t border-[rgba(255,240,226,0.18)]">
                    <td className="py-3 px-3 text-foreground">Total / Overall</td>
                    <td className="py-3 px-3">{summary.attemptedCount} / {summary.totalQuestions}</td>
                    <td className="py-3 px-3 text-[#C8E89E]">{summary.correctCount}</td>
                    <td className="py-3 px-3 text-[#FFADA0]">{summary.incorrectCount}</td>
                    <td className="py-3 px-3 text-muted-foreground">{summary.unattemptedCount}</td>
                    <td className="py-3 px-3 text-[#C8E89E]">
                      {summary.attemptedCount > 0 ? `${summary.accuracyPercentage}%` : "—"}
                    </td>
                    <td className="py-3 px-3">{formatDuration(summary.activeTimeSeconds)}</td>
                    <td className="py-3 px-3 text-right text-[#FFD47C]">
                      {formatNum(summary.totalScore)} / {formatNum(summary.maxScore)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {/* Chapter-wise Breakdown Table */}
          {summary.chapterBreakdown.length > 0 && (
            <Card className="p-5 space-y-3">
              <h3 className="font-semibold text-[15px] text-foreground">Chapter-wise Breakdown</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] text-[11px] font-semibold text-[#E0D3C8] uppercase">
                      <th className="py-2.5 px-3">Chapter</th>
                      <th className="py-2.5 px-3">Subject</th>
                      <th className="py-2.5 px-3">Attempted / Total</th>
                      <th className="py-2.5 px-3">Correct</th>
                      <th className="py-2.5 px-3">Incorrect</th>
                      <th className="py-2.5 px-3">Accuracy</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                    {summary.chapterBreakdown.map((ch) => (
                      <tr key={`${ch.subjectId}-${ch.chapterId}`} className="hover:bg-[rgba(255,240,226,0.05)]">
                        <td className="py-2.5 px-3 font-medium text-foreground">{ch.chapterName}</td>
                        <td className="py-2.5 px-3 text-muted-foreground">{ch.subjectName}</td>
                        <td className="py-2.5 px-3">{ch.attempted} / {ch.totalQuestions}</td>
                        <td className="py-2.5 px-3 text-[#C8E89E] font-semibold">{ch.correct}</td>
                        <td className="py-2.5 px-3 text-[#FFADA0] font-semibold">{ch.incorrect}</td>
                        <td className="py-2.5 px-3">{ch.attempted > 0 ? `${ch.accuracy}%` : "—"}</td>
                        <td className="py-2.5 px-3">{formatDuration(ch.timeSpentSeconds)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-foreground">
                          {formatNum(ch.score)} / {formatNum(ch.maxScore)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: PERFORMANCE ANALYSIS */}
      {activeTab === "PERFORMANCE" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
                <div>
                  <h3 className="font-semibold text-[15px] text-foreground">Marks Scored vs Total Available</h3>
                  <p className="text-xs text-muted-foreground">Subject score compared against maximum available marks</p>
                </div>
                <Badge variant="outline" className="text-xs tabular-nums font-semibold text-[#FFD47C]">
                  {formatNum(summary.totalScore)} / {formatNum(summary.maxScore)}
                </Badge>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoreChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,240,226,0.12)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={{ stroke: "rgba(255,240,226,0.16)" }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(255,240,226,0.06)" }}
                      content={({ active, payload: tp }) => {
                        if (active && tp && tp.length) {
                          const d = tp[0].payload;
                          return (
                            <div className="coffee-dropdown-panel p-2.5 text-xs tabular-nums">
                              <p className="font-semibold text-[#FFFAF5]">{d.name}</p>
                              <p className="text-[#C8E89E] font-medium">Scored: {formatNum(d.scored)} Marks</p>
                              <p className="text-[#E0D3C8]">Total: {formatNum(d.total)} Marks</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="scored" radius={[8, 8, 0, 0]}>
                      {scoreChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-[rgba(255,240,226,0.14)]">
                <Trophy className="w-4 h-4 text-[#FFD47C]" />
                <h3 className="font-semibold text-[15px] text-foreground">Score Potential Calculator</h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-1">
                  <span className="text-[11px] text-muted-foreground font-medium">Current Score</span>
                  <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                    {formatNum(summary.totalScore)} / {formatNum(summary.maxScore)}
                  </div>
                </div>

                <div className="p-3 rounded-[14px] bg-[rgba(255,173,160,0.12)] border border-[rgba(255,173,160,0.28)] space-y-1">
                  <span className="text-[11px] text-[#FFADA0] font-semibold">Marks Lost in Negatives</span>
                  <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">
                    {summary.negativeMarksLost > 0 ? `-${formatNum(summary.negativeMarksLost)}` : "0"} Marks
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {summary.incorrectCount} incorrect {summary.incorrectCount === 1 ? "question" : "questions"} penalized
                  </p>
                </div>

                <div className="p-3 rounded-[14px] bg-[rgba(200,232,158,0.12)] border border-[rgba(200,232,158,0.3)] space-y-1">
                  <span className="text-[11px] text-[#C8E89E] font-semibold">
                    Potential Score Without Negatives
                  </span>
                  <div className="text-[28px] leading-none font-semibold text-[#C8E89E] tabular-nums">
                    {formatNum(summary.positiveScore)} / {formatNum(summary.maxScore)}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: TIME ANALYSIS */}
      {activeTab === "TIME" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5 border-l-4 border-l-[#C8E89E] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Time on Correct Questions</span>
              <div className="text-[28px] leading-none font-semibold text-[#C8E89E] tabular-nums">
                {formatDuration(summary.timeQuality?.timeCorrectSeconds || 0)}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {summary.timeQuality?.pctCorrect ?? 0}% of active question time
              </p>
            </Card>

            <Card className="p-5 border-l-4 border-l-[#FFADA0] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Time on Incorrect Questions</span>
              <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">
                {formatDuration(summary.timeQuality?.timeIncorrectSeconds || 0)}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {summary.timeQuality?.pctIncorrect ?? 0}% of active question time
              </p>
            </Card>

            <Card className="p-5 border-l-4 border-l-[#ACC8DC] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Time on Unattempted Questions</span>
              <div className="text-[28px] leading-none font-semibold text-[#ACC8DC] tabular-nums">
                {formatDuration(summary.timeQuality?.timeUnattemptedSeconds || 0)}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {summary.timeQuality?.pctUnattempted ?? 0}% of active question time
              </p>
            </Card>

            <Card className="p-5 border-l-4 border-l-[#FFD47C] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Tab Hidden Time</span>
              <div className="text-[28px] leading-none font-semibold text-[#FFD47C] tabular-nums">
                {formatDuration(summary.hiddenTimeSeconds || 0)}
              </div>
              <p className="text-xs text-muted-foreground">Tracked separately from question time</p>
            </Card>
          </div>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
              <div>
                <h3 className="font-semibold text-[15px] text-foreground">Time Journey by 30-Minute Blocks</h3>
                <p className="text-xs text-muted-foreground">
                  Correct and incorrect answers grouped by the 30-minute window when each response was last saved
                </p>
              </div>
            </div>

            {summary.timeQuality?.hasTimelineData && (summary.timeQuality.intervals?.length || 0) > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.timeQuality.intervals} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,240,226,0.12)" vertical={false} />
                    <XAxis dataKey="interval" tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={{ stroke: "rgba(255,240,226,0.16)" }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(255,240,226,0.06)" }}
                      content={({ active, payload: tp, label }) => {
                        if (active && tp && tp.length) {
                          return (
                            <div className="coffee-dropdown-panel p-2.5 text-xs tabular-nums space-y-0.5">
                              <p className="font-semibold text-[#FFFAF5]">{label}</p>
                              {tp.map((entry: any) => (
                                <p key={entry.dataKey} style={{ color: entry.color }} className="font-medium">
                                  {entry.name}: {entry.value}
                                </p>
                              ))}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, color: "#E0D3C8" }} />
                    <Bar dataKey="correct" fill="#C8E89E" name="Correct Solved" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="incorrect" fill="#FFADA0" name="Incorrect" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-muted-foreground rounded-[12px] bg-[rgba(255,240,226,0.04)] border border-[rgba(255,240,226,0.1)]">
                No timestamped answer events were recorded for this attempt.
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: ATTEMPT ANALYSIS */}
      {activeTab === "ATTEMPT" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
            <Clock className="w-3.5 h-3.5 text-[#FFD47C]" />
            <span>
              Target time per question derived from this test: <strong className="text-foreground tabular-nums">{formatDuration(targetTimeSec)}</strong> (total duration ÷ total questions).
              Total visits: <strong className="text-foreground tabular-nums">{summary.totalVisits}</strong> • Answer changes: <strong className="text-foreground tabular-nums">{summary.totalAnswerChanges}</strong>.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <Card className="p-4 bg-[rgba(200,232,158,0.12)] border-[rgba(200,232,158,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#C8E89E]">Perfect Attempts</span>
              <div className="text-[28px] leading-none font-semibold text-[#C8E89E] tabular-nums">
                {summary.attemptQuality?.perfect ?? 0}
              </div>
              <p className="text-[11px] text-muted-foreground">Correct, single visit, no changes, within target time</p>
            </Card>

            <Card className="p-4 bg-[rgba(255,212,124,0.12)] border-[rgba(255,212,124,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#FFD47C]">Confused / Hesitant</span>
              <div className="text-[28px] leading-none font-semibold text-[#FFD47C] tabular-nums">
                {summary.attemptQuality?.confused ?? 0}
              </div>
              <p className="text-[11px] text-muted-foreground">Revisited or answer changed</p>
            </Card>

            <Card className="p-4 bg-[rgba(172,200,220,0.12)] border-[rgba(172,200,220,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#ACC8DC]">Overtime Attempts</span>
              <div className="text-[28px] leading-none font-semibold text-[#ACC8DC] tabular-nums">
                {summary.attemptQuality?.overtime ?? 0}
              </div>
              <p className="text-[11px] text-muted-foreground">Correct but exceeded target time</p>
            </Card>

            <Card className="p-4 bg-[rgba(255,173,160,0.12)] border-[rgba(255,173,160,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#FFADA0]">Wasted Attempts</span>
              <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">
                {summary.attemptQuality?.wasted ?? 0}
              </div>
              <p className="text-[11px] text-muted-foreground">Incorrect after exceeding target time</p>
            </Card>

            <Card className="p-4 bg-[rgba(255,240,226,0.06)] border-[rgba(255,240,226,0.16)] space-y-1 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-semibold text-[#E0D3C8]">Fast Incorrect</span>
              <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">
                {summary.attemptQuality?.fastIncorrect ?? 0}
              </div>
              <p className="text-[11px] text-muted-foreground">Incorrect within target time, 1 visit</p>
            </Card>
          </div>

          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-[15px] text-foreground">Attempt Quality by Subject</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] text-[11px] font-semibold text-[#E0D3C8] uppercase">
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Perfect</th>
                    <th className="py-2.5 px-3">Confused</th>
                    <th className="py-2.5 px-3">Overtime</th>
                    <th className="py-2.5 px-3">Wasted</th>
                    <th className="py-2.5 px-3">Fast Incorrect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                  {(summary.attemptQuality?.subjectWise || []).map((s) => (
                    <tr key={s.subjectId} className="hover:bg-[rgba(255,240,226,0.05)]">
                      <td className="py-3 px-3 font-semibold" style={{ color: s.color || "#FFFAF5" }}>
                        {s.subjectName}
                      </td>
                      <td className="py-3 px-3 text-[#C8E89E] font-semibold">
                        {s.perfect} {s.attempted > 0 ? `(${Math.round((s.perfect / s.attempted) * 100)}%)` : ""}
                      </td>
                      <td className="py-3 px-3 text-[#FFD47C]">{s.confused}</td>
                      <td className="py-3 px-3 text-[#ACC8DC]">{s.overtime}</td>
                      <td className="py-3 px-3 text-[#FFADA0]">{s.wasted}</td>
                      <td className="py-3 px-3 text-muted-foreground">{s.fastIncorrect}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: DIFFICULTY ANALYSIS */}
      {activeTab === "DIFFICULTY" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { key: "EASY" as const, label: "Easy Tier", border: "border-t-[#C8E89E]", badge: "success" as const },
              { key: "MODERATE" as const, label: "Moderate Tier", border: "border-t-[#FFD47C]", badge: "warning" as const },
              { key: "TOUGH" as const, label: "Tough Tier", border: "border-t-[#FFADA0]", badge: "destructive" as const },
            ].map((tier) => {
              const d = summary.difficultyBreakdown?.[tier.key] || {
                total: 0,
                attempted: 0,
                correct: 0,
                incorrect: 0,
                unattempted: 0,
                accuracy: null,
                timeSpentSeconds: 0,
              };
              return (
                <Card key={tier.key} className={`p-5 border-t-4 ${tier.border} space-y-2`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-[15px] text-foreground">{tier.label}</h3>
                    <Badge variant={tier.badge} className="text-xs tabular-nums">
                      {d.accuracy !== null ? `${d.accuracy}% Accuracy` : "—"}
                    </Badge>
                  </div>
                  <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                    {d.correct} Correct
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {d.incorrect} Incorrect, {d.unattempted} Unattempted of {d.total} total • {formatDuration(d.timeSpentSeconds)}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 6: SUBJECT MOVEMENT */}
      {activeTab === "MOVEMENT" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
              <div>
                <h3 className="font-semibold text-[15px] text-foreground">Chronological Examination Flow</h3>
                <p className="text-xs text-muted-foreground">
                  Sequence of subject transitions recorded during the CBT examination
                </p>
              </div>
            </div>

            {summary.subjectMovement.length > 0 ? (
              <div className="space-y-3">
                {summary.subjectMovement.map((step, idx) => (
                  <div
                    key={`${step.subjectId}-${idx}`}
                    className="flex items-start gap-3 p-3.5 rounded-[16px] border border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] coffee-interactive-lift"
                  >
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 text-[#251913] tabular-nums"
                      style={{ backgroundColor: step.color || "#ACC8DC" }}
                    >
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <h4 className="font-semibold text-xs text-foreground">
                          {idx === 0 ? `Started with ${step.subjectName}` : `Switched to ${step.subjectName}`}
                        </h4>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          Time Spent: {formatDuration(step.timeSpentSeconds)}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Answered <strong className="text-foreground">{step.questionsAnsweredCount}</strong>{" "}
                        {step.questionsAnsweredCount === 1 ? "question" : "questions"} during this block.
                        {step.isRevisit && (
                          <span className="text-[#FFD47C] font-semibold ml-1.5">(Revisited section)</span>
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-muted-foreground rounded-[12px] bg-[rgba(255,240,226,0.04)] border border-[rgba(255,240,226,0.1)]">
                No subject transition events were recorded for this attempt.
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 7: QUESTION JOURNEY */}
      {activeTab === "JOURNEY" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
              <div>
                <h3 className="font-semibold text-[15px] text-foreground">Question-by-Question Progression</h3>
                <p className="text-xs text-muted-foreground">Every question in test order with active time, visits, answer changes, and outcome</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {questions.map((q) => (
                <button
                  key={q.questionId}
                  type="button"
                  onClick={() => setSelectedSolutionQuestion(q)}
                  className={`p-3 rounded-[14px] border text-left text-xs coffee-interactive-lift flex flex-col justify-between ${
                    q.outcome === "CORRECT"
                      ? "border-[rgba(200,232,158,0.35)] bg-[rgba(200,232,158,0.12)]"
                      : q.outcome === "INCORRECT"
                      ? "border-[rgba(255,173,160,0.35)] bg-[rgba(255,173,160,0.12)]"
                      : "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)] hover:border-[rgba(255,240,226,0.3)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="tabular-nums font-semibold text-foreground">Q.{q.questionNumber}</span>
                    {q.outcome === "CORRECT" ? (
                      <Check className="w-3.5 h-3.5 text-[#C8E89E]" />
                    ) : q.outcome === "INCORRECT" ? (
                      <X className="w-3.5 h-3.5 text-[#FFADA0]" />
                    ) : (
                      <span className="text-[10px] text-muted-foreground">Skip</span>
                    )}
                  </div>
                  <div className="pt-2 text-[10px] text-muted-foreground tabular-nums flex justify-between">
                    <span>{q.subject.slice(0, 4)}</span>
                    <span>{formatDuration(q.timeTakenSeconds)}</span>
                  </div>
                  <div className="pt-0.5 text-[10px] text-muted-foreground/80 tabular-nums flex justify-between">
                    <span>V:{q.visitCount}</span>
                    <span>C:{q.answerChanges}</span>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 8: QS BY QS ANALYSIS */}
      {activeTab === "QUESTIONS" && (
        <div className="space-y-4 animate-in fade-in-50 duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 coffee-glass-card">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-medium text-muted-foreground flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Subject:
              </span>
              {subjectFilterOptions.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setQsSubjectFilter(sub)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    qsSubjectFilter === sub
                      ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                      : "bg-[rgba(255,240,226,0.08)] text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.14)]"
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-medium text-muted-foreground">Outcome:</span>
              {["ALL", "CORRECT", "INCORRECT", "UNATTEMPTED"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setQsStatusFilter(st)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    qsStatusFilter === st
                      ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                      : "bg-[rgba(255,240,226,0.08)] text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.14)]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] text-[11px] font-semibold text-[#E0D3C8] uppercase">
                    <th className="py-3 px-3">Q#</th>
                    <th className="py-3 px-3">Subject & Chapter</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Your Answer</th>
                    <th className="py-3 px-3">Correct Key</th>
                    <th className="py-3 px-3">Score</th>
                    <th className="py-3 px-3">Time</th>
                    <th className="py-3 px-3">Visits</th>
                    <th className="py-3 px-3">Changes</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                  {filteredQuestions.map((q) => (
                    <tr key={q.questionId} className="hover:bg-[rgba(255,240,226,0.05)]">
                      <td className="py-3 px-3 font-semibold text-foreground">Q.{q.questionNumber}</td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-foreground block">{q.chapter}</span>
                        <span className="text-[11px] text-muted-foreground">{q.subject}</span>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-muted-foreground">
                        {q.questionType.replace(/_/g, " ")}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-muted-foreground">
                        {q.status.replace(/_/g, " ")}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground">{q.studentAnswer}</td>
                      <td className="py-3 px-3 text-[#C8E89E] font-semibold">{q.correctAnswer}</td>
                      <td className="py-3 px-3">
                        {q.outcome === "CORRECT" ? (
                          <span className="text-[#C8E89E] font-semibold">+{formatNum(q.scoreAwarded)}</span>
                        ) : q.outcome === "INCORRECT" ? (
                          <span className="text-[#FFADA0] font-semibold">{formatNum(q.scoreAwarded)}</span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {formatDuration(q.timeTakenSeconds)}
                        {q.hiddenTimeSeconds > 0 && (
                          <span className="block text-[10px] text-[#FFD47C]">
                            +{formatDuration(q.hiddenTimeSeconds)} hidden
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">{q.visitCount}</td>
                      <td className="py-3 px-3 text-muted-foreground">{q.answerChanges}</td>
                      <td className="py-3 px-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedSolutionQuestion(q)}
                          className="text-xs h-7 gap-1"
                        >
                          <Eye className="w-3 h-3 text-[#FFD47C]" />
                          <span>View Solution</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {filteredQuestions.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-muted-foreground">
                        No questions match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Solution Modal View (from immutable snapshotted record) */}
      {selectedSolutionQuestion && (
        <Dialog
          open={!!selectedSolutionQuestion}
          onOpenChange={() => setSelectedSolutionQuestion(null)}
        >
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[17px] font-semibold flex items-center justify-between gap-2 pr-6">
                <span>
                  Question {selectedSolutionQuestion.questionNumber} — {selectedSolutionQuestion.subject} ({selectedSolutionQuestion.chapter})
                </span>
                <Badge
                  variant={
                    selectedSolutionQuestion.outcome === "CORRECT"
                      ? "success"
                      : selectedSolutionQuestion.outcome === "INCORRECT"
                      ? "destructive"
                      : "secondary"
                  }
                  className="text-xs"
                >
                  {selectedSolutionQuestion.outcome}
                </Badge>
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] leading-relaxed text-foreground">
                <MathView content={selectedSolutionQuestion.statement} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                <div className="p-2.5 rounded-[12px] border border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[10px] text-muted-foreground block">Your Answer</span>
                  <span className={`font-semibold ${selectedSolutionQuestion.outcome === "CORRECT" ? "text-[#C8E89E]" : selectedSolutionQuestion.outcome === "INCORRECT" ? "text-[#FFADA0]" : "text-muted-foreground"}`}>
                    {selectedSolutionQuestion.studentAnswer}
                  </span>
                </div>

                <div className="p-2.5 rounded-[12px] border border-[rgba(200,232,158,0.3)] bg-[rgba(200,232,158,0.12)]">
                  <span className="text-[10px] text-[#C8E89E] block font-semibold">Official Key</span>
                  <span className="font-semibold text-[#C8E89E]">
                    {selectedSolutionQuestion.correctAnswer}
                  </span>
                </div>

                <div className="p-2.5 rounded-[12px] border border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[10px] text-muted-foreground block">Marks (Snapshot)</span>
                  <span className="font-semibold text-foreground">
                    +{formatNum(selectedSolutionQuestion.marksPositive)} / -{formatNum(selectedSolutionQuestion.marksNegative)}
                  </span>
                </div>

                <div className="p-2.5 rounded-[12px] border border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[10px] text-muted-foreground block">Time / Visits / Changes</span>
                  <span className="font-semibold text-foreground">
                    {formatDuration(selectedSolutionQuestion.timeTakenSeconds)} • {selectedSolutionQuestion.visitCount}v • {selectedSolutionQuestion.answerChanges}c
                  </span>
                </div>
              </div>

              {selectedSolutionQuestion.solution && selectedSolutionQuestion.solution.length > 0 && (
                <div className="p-4 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-2">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Step-by-Step Solution
                  </span>
                  <div className="space-y-1.5 text-[#E0D3C8] text-xs">
                    {selectedSolutionQuestion.solution.map((step: string, sIdx: number) => (
                      <div key={sIdx} className="flex items-start gap-1.5">
                        <span className="tabular-nums text-[#FFD47C] font-semibold">{sIdx + 1}.</span>
                        <MathView content={step} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
