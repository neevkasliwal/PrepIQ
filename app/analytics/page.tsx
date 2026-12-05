"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { QUIZRR_DEMO_DATA, QuizrrAnalysisData } from "@/mocks/quizrrDemoData";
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
  Legend
} from "recharts";
import {
  Eye,
  Trophy,
  ArrowRight,
  Filter,
  Check,
  X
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
  { value: "QUESTIONS", label: "Qs by Qs Analysis" }
];

export default function AnalyticsPage() {
  // Active Topic/Sub-division state (default to OVERVIEW)
  const [activeTab, setActiveTab] = useState<AnalysisTab>("OVERVIEW");

  // Active question filter in "Qs by Qs Analysis"
  const [qsSubjectFilter, setQsSubjectFilter] = useState<string>("ALL");
  const [qsStatusFilter, setQsStatusFilter] = useState<string>("ALL");

  // Selected question for solution modal
  const [selectedSolutionQuestion, setSelectedSolutionQuestion] = useState<any | null>(null);

  // We use the authentic Quizrr Demo dataset as the primary benchmark
  const data: QuizrrAnalysisData = QUIZRR_DEMO_DATA;

  // Filtered questions for Qs by Qs Analysis
  const filteredQuestions = useMemo(() => {
    return data.questionsLog.filter((q) => {
      const matchSub = qsSubjectFilter === "ALL" || q.subject.toUpperCase() === qsSubjectFilter.toUpperCase();
      const matchStatus = qsStatusFilter === "ALL" || q.status === qsStatusFilter;
      return matchSub && matchStatus;
    });
  }, [data.questionsLog, qsSubjectFilter, qsStatusFilter]);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* 1. Quizrr / MathonGo Top Header & Breadcrumbs */}
      <div className="coffee-glass-card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[rgba(255,240,226,0.14)]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="text-[#FFD47C] font-semibold">Quizrr Powered</span>
              <span>/</span>
              <span>{data.examName}</span>
              <span>/</span>
              <span className="text-foreground font-medium">{data.testTitle}</span>
            </div>
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-foreground">
              Detailed Test Analysis
            </h1>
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
              {data.overallScore} <span className="text-xs text-muted-foreground font-normal">/ {data.totalMarks}</span>
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Accuracy</span>
            <span className="text-base sm:text-lg font-semibold text-[#C8E89E] tabular-nums">
              {data.accuracyPercentage}%
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Attempted</span>
            <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums">
              {data.attemptedQuestions} <span className="text-xs text-muted-foreground font-normal">/ {data.totalQuestions}</span>
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
            <span className="text-[11px] text-muted-foreground font-medium block">Time Taken</span>
            <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums">
              {data.timeTakenMinutes}m <span className="text-xs text-muted-foreground font-normal">/ {data.durationMinutes}m</span>
            </span>
          </div>

          <div className="p-2.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] col-span-2 sm:col-span-1">
            <span className="text-[11px] text-muted-foreground font-medium block">Negative Marks</span>
            <span className="text-base sm:text-lg font-semibold text-[#FFADA0] tabular-nums">
              -{data.marksLost}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Single Dropdown Menu for Analytics Sub-Divisions */}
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

      {/* 3. TAB CONTENT ROUTER */}

      {/* ======================================================== */}
      {/* TAB 1: OVERVIEW */}
      {/* ======================================================== */}
      {activeTab === "OVERVIEW" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          {/* 3 Subject Performance Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Physics Card */}
            <Card className="p-5 border-l-4 border-l-[#C8E89E] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C8E89E]" />
                  <h3 className="font-semibold text-foreground text-[15px]">Physics</h3>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-1">
                <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                  {data.subjects.physics.markScored} <span className="text-xs text-muted-foreground font-normal">/ 100</span>
                </div>
                <div className="text-xs font-semibold text-[#C8E89E] tabular-nums">
                  {data.subjects.physics.accuracy}% Accuracy
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center text-xs pt-2 border-t border-[rgba(255,240,226,0.12)]">
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Correct</span>
                  <span className="font-semibold text-[#C8E89E] tabular-nums">{data.subjects.physics.correct}</span>
                </div>
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Wrong</span>
                  <span className="font-semibold text-[#FFADA0] tabular-nums">{data.subjects.physics.incorrect}</span>
                </div>
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Time</span>
                  <span className="font-semibold text-foreground tabular-nums">{data.subjects.physics.timeSpentMinutes}m</span>
                </div>
              </div>
            </Card>

            {/* Chemistry Card */}
            <Card className="p-5 border-l-4 border-l-[#FFD47C] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFD47C]" />
                  <h3 className="font-semibold text-foreground text-[15px]">Chemistry</h3>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-1">
                <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                  {data.subjects.chemistry.markScored} <span className="text-xs text-muted-foreground font-normal">/ 100</span>
                </div>
                <div className="text-xs font-semibold text-[#C8E89E] tabular-nums">
                  {data.subjects.chemistry.accuracy}% Accuracy
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center text-xs pt-2 border-t border-[rgba(255,240,226,0.12)]">
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Correct</span>
                  <span className="font-semibold text-[#C8E89E] tabular-nums">{data.subjects.chemistry.correct}</span>
                </div>
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Wrong</span>
                  <span className="font-semibold text-[#FFADA0] tabular-nums">{data.subjects.chemistry.incorrect}</span>
                </div>
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Time</span>
                  <span className="font-semibold text-foreground tabular-nums">{data.subjects.chemistry.timeSpentMinutes}m</span>
                </div>
              </div>
            </Card>

            {/* Mathematics Card */}
            <Card className="p-5 border-l-4 border-l-[#ACC8DC] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ACC8DC]" />
                  <h3 className="font-semibold text-foreground text-[15px]">Mathematics</h3>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-1">
                <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                  {data.subjects.mathematics.markScored} <span className="text-xs text-muted-foreground font-normal">/ 100</span>
                </div>
                <div className="text-xs font-semibold text-[#C8E89E] tabular-nums">
                  {data.subjects.mathematics.accuracy}% Accuracy
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center text-xs pt-2 border-t border-[rgba(255,240,226,0.12)]">
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Correct</span>
                  <span className="font-semibold text-[#C8E89E] tabular-nums">{data.subjects.mathematics.correct}</span>
                </div>
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Wrong</span>
                  <span className="font-semibold text-[#FFADA0] tabular-nums">{data.subjects.mathematics.incorrect}</span>
                </div>
                <div className="p-1.5 rounded-[10px] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Time</span>
                  <span className="font-semibold text-foreground tabular-nums">{data.subjects.mathematics.timeSpentMinutes}m</span>
                </div>
              </div>
            </Card>
          </div>

          {/* Performance Summary Matrix Table */}
          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-[15px] text-foreground">Section-wise Performance Breakdown</h3>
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
                    <th className="py-2.5 px-3">Time Spent</th>
                    <th className="py-2.5 px-3 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                  {Object.values(data.subjects).map((sub) => (
                    <tr key={sub.id} className="hover:bg-[rgba(255,240,226,0.05)]">
                      <td className="py-3 px-3 font-semibold flex items-center gap-2 text-foreground">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sub.color }} />
                        {sub.title}
                      </td>
                      <td className="py-3 px-3">{sub.correct + sub.incorrect} / {sub.totalQuestions}</td>
                      <td className="py-3 px-3 text-[#C8E89E] font-semibold">{sub.correct}</td>
                      <td className="py-3 px-3 text-[#FFADA0] font-semibold">{sub.incorrect}</td>
                      <td className="py-3 px-3 text-muted-foreground">{sub.unattempted}</td>
                      <td className="py-3 px-3 font-semibold text-foreground">{sub.accuracy}%</td>
                      <td className="py-3 px-3">{sub.timeSpentMinutes}m</td>
                      <td className="py-3 px-3 text-right font-semibold text-foreground">
                        {sub.markScored} / {sub.totalScore}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[rgba(255,240,226,0.06)] font-semibold border-t border-[rgba(255,240,226,0.18)]">
                    <td className="py-3 px-3 text-foreground">Total / Overall</td>
                    <td className="py-3 px-3">{data.attemptedQuestions} / {data.totalQuestions}</td>
                    <td className="py-3 px-3 text-[#C8E89E]">57</td>
                    <td className="py-3 px-3 text-[#FFADA0]">2</td>
                    <td className="py-3 px-3 text-muted-foreground">16</td>
                    <td className="py-3 px-3 text-[#C8E89E]">{data.accuracyPercentage}%</td>
                    <td className="py-3 px-3">{data.timeTakenMinutes}m</td>
                    <td className="py-3 px-3 text-right text-[#FFD47C]">
                      {data.overallScore} / {data.totalMarks}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: PERFORMANCE ANALYSIS */}
      {/* ======================================================== */}
      {activeTab === "PERFORMANCE" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Score Comparison Chart */}
            <Card className="lg:col-span-2 p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
                <div>
                  <h3 className="font-semibold text-[15px] text-foreground">Marks Scored vs Total Available</h3>
                  <p className="text-xs text-muted-foreground">Direct subject score compared against maximum marks</p>
                </div>
                <Badge variant="outline" className="text-xs tabular-nums font-semibold text-[#FFD47C]">
                  {data.overallScore} / {data.totalMarks}
                </Badge>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: "Physics", scored: 90, total: 100, fill: "#C8E89E" },
                      { name: "Chemistry", scored: 91, total: 100, fill: "#FFD47C" },
                      { name: "Mathematics", scored: 77, total: 100, fill: "#ACC8DC" },
                      { name: "Overall", scored: 226, total: 300, fill: "#FFFAF5" }
                    ]}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,240,226,0.12)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={{ stroke: "rgba(255,240,226,0.16)" }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(255,240,226,0.06)" }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="coffee-dropdown-panel p-2.5 text-xs tabular-nums">
                              <p className="font-semibold text-[#FFFAF5]">{d.name}</p>
                              <p className="text-[#C8E89E] font-medium">Scored: {d.scored} Marks</p>
                              <p className="text-[#E0D3C8]">Total: {d.total} Marks</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="scored" radius={[8, 8, 0, 0]}>
                      {[
                        { fill: "#C8E89E" },
                        { fill: "#FFD47C" },
                        { fill: "#ACC8DC" },
                        { fill: "#FFFAF5" }
                      ].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Score Potential Card */}
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-[rgba(255,240,226,0.14)]">
                <Trophy className="w-4 h-4 text-[#FFD47C]" />
                <h3 className="font-semibold text-[15px] text-foreground">Score Potential Calculator</h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-1">
                  <span className="text-[11px] text-muted-foreground font-medium">Current Score</span>
                  <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">226 / 300</div>
                </div>

                <div className="p-3 rounded-[14px] bg-[rgba(255,173,160,0.12)] border border-[rgba(255,173,160,0.28)] space-y-1">
                  <span className="text-[11px] text-[#FFADA0] font-semibold">Marks Lost in Negatives</span>
                  <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">-2 Marks</div>
                  <p className="text-[11px] text-muted-foreground">2 incorrect questions cost -1 mark penalty each</p>
                </div>

                <div className="p-3 rounded-[14px] bg-[rgba(200,232,158,0.12)] border border-[rgba(200,232,158,0.3)] space-y-1">
                  <span className="text-[11px] text-[#C8E89E] font-semibold">
                    Potential Score Without Negatives
                  </span>
                  <div className="text-[28px] leading-none font-semibold text-[#C8E89E] tabular-nums">
                    228 / 300
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: TIME ANALYSIS */}
      {/* ======================================================== */}
      {activeTab === "TIME" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          {/* Quality of Time Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-5 border-l-4 border-l-[#C8E89E] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Time on Correct Questions</span>
              <div className="text-[28px] leading-none font-semibold text-[#C8E89E] tabular-nums">
                {data.qualityOfTime.timeSpentCorrect} mins
              </div>
              <p className="text-xs text-muted-foreground">71% of test time spent productively</p>
            </Card>

            <Card className="p-5 border-l-4 border-l-[#FFADA0] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Time on Incorrect Questions</span>
              <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">
                {data.qualityOfTime.timeSpentIncorrect} mins
              </div>
              <p className="text-xs text-muted-foreground">Only 2% wasted on faulty attempts</p>
            </Card>

            <Card className="p-5 border-l-4 border-l-[#ACC8DC] space-y-1.5">
              <span className="text-[12px] font-medium text-muted-foreground">Time on Unattempted Questions</span>
              <div className="text-[28px] leading-none font-semibold text-[#ACC8DC] tabular-nums">
                {data.qualityOfTime.timeSpentUnattempted} mins
              </div>
              <p className="text-xs text-muted-foreground">27% spent reading, filtering & skipping</p>
            </Card>
          </div>

          {/* Time Journey Across 30m Intervals */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
              <div>
                <h3 className="font-semibold text-[15px] text-foreground">Time Journey by 30-Minute Blocks</h3>
                <p className="text-xs text-muted-foreground">Question solving pace and strike rate across the examination duration</p>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.qualityOfTime.intervals} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,240,226,0.12)" vertical={false} />
                  <XAxis dataKey="interval" tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={{ stroke: "rgba(255,240,226,0.16)" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#E0D3C8" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(255,240,226,0.06)" }}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="coffee-dropdown-panel p-2.5 text-xs tabular-nums space-y-0.5">
                            <p className="font-semibold text-[#FFFAF5]">{label}</p>
                            {payload.map((entry: any) => (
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
          </Card>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: ATTEMPT ANALYSIS */}
      {/* ======================================================== */}
      {activeTab === "ATTEMPT" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <Card className="p-4 bg-[rgba(200,232,158,0.12)] border-[rgba(200,232,158,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#C8E89E]">
                Perfect Attempts
              </span>
              <div className="text-[28px] leading-none font-semibold text-[#C8E89E] tabular-nums">
                {data.attemptQuality.perfect}
              </div>
              <p className="text-[11px] text-muted-foreground">Correct & within ideal benchmark</p>
            </Card>

            <Card className="p-4 bg-[rgba(255,212,124,0.12)] border-[rgba(255,212,124,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#FFD47C]">
                Confused / Hesitant
              </span>
              <div className="text-[28px] leading-none font-semibold text-[#FFD47C] tabular-nums">
                {data.attemptQuality.confused}
              </div>
              <p className="text-[11px] text-muted-foreground">Multiple visits or option toggled</p>
            </Card>

            <Card className="p-4 bg-[rgba(172,200,220,0.12)] border-[rgba(172,200,220,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#ACC8DC]">
                Overtime Attempts
              </span>
              <div className="text-[28px] leading-none font-semibold text-[#ACC8DC] tabular-nums">
                {data.attemptQuality.overtime}
              </div>
              <p className="text-[11px] text-muted-foreground">Correct but exceeded target time</p>
            </Card>

            <Card className="p-4 bg-[rgba(255,173,160,0.12)] border-[rgba(255,173,160,0.3)] space-y-1">
              <span className="text-[11px] font-semibold text-[#FFADA0]">
                Wasted Attempts
              </span>
              <div className="text-[28px] leading-none font-semibold text-[#FFADA0] tabular-nums">
                {data.attemptQuality.wasted}
              </div>
              <p className="text-[11px] text-muted-foreground">Wrong after prolonged time spent</p>
            </Card>
          </div>

          {/* Subject-Wise Attempt Quality Table */}
          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-[15px] text-foreground">Attempt Quality by Subject</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] text-[11px] font-semibold text-[#E0D3C8] uppercase">
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Perfect Attempts</th>
                    <th className="py-2.5 px-3">Confused Attempts</th>
                    <th className="py-2.5 px-3">Overtime</th>
                    <th className="py-2.5 px-3">Wasted Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                  <tr className="hover:bg-[rgba(255,240,226,0.05)]">
                    <td className="py-3 px-3 font-semibold text-[#C8E89E]">Physics</td>
                    <td className="py-3 px-3 text-[#C8E89E] font-semibold">20 questions (83%)</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                  </tr>
                  <tr className="hover:bg-[rgba(255,240,226,0.05)]">
                    <td className="py-3 px-3 font-semibold text-[#FFD47C]">Chemistry</td>
                    <td className="py-3 px-3 text-[#C8E89E] font-semibold">19 questions (95%)</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                  </tr>
                  <tr className="hover:bg-[rgba(255,240,226,0.05)]">
                    <td className="py-3 px-3 font-semibold text-[#ACC8DC]">Mathematics</td>
                    <td className="py-3 px-3 text-[#C8E89E] font-semibold">7 questions (47%)</td>
                    <td className="py-3 px-3 text-[#FFD47C] font-semibold">3 questions</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                    <td className="py-3 px-3 text-muted-foreground">0</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: DIFFICULTY ANALYSIS */}
      {/* ======================================================== */}
      {activeTab === "DIFFICULTY" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-5 border-t-4 border-t-[#C8E89E] space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-[15px] text-foreground">Easy Tier</h3>
                <Badge variant="success" className="text-xs tabular-nums">100% Accuracy</Badge>
              </div>
              <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                {data.difficultyAnalysis.easy.correct} Correct
              </div>
              <p className="text-xs text-muted-foreground">
                0 Incorrect, {data.difficultyAnalysis.easy.unattempted} Unattempted of {data.difficultyAnalysis.easy.total} total
              </p>
            </Card>

            <Card className="p-5 border-t-4 border-t-[#FFD47C] space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-[15px] text-foreground">Moderate Tier</h3>
                <Badge variant="warning" className="text-xs tabular-nums">90.9% Accuracy</Badge>
              </div>
              <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                {data.difficultyAnalysis.moderate.correct} Correct
              </div>
              <p className="text-xs text-muted-foreground">
                {data.difficultyAnalysis.moderate.incorrect} Incorrect, {data.difficultyAnalysis.moderate.unattempted} Unattempted of {data.difficultyAnalysis.moderate.total} total
              </p>
            </Card>

            <Card className="p-5 border-t-4 border-t-[#FFADA0] space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-[15px] text-foreground">Tough Tier</h3>
                <Badge variant="destructive" className="text-xs tabular-nums">100% Accuracy</Badge>
              </div>
              <div className="text-[28px] leading-none font-semibold text-foreground tabular-nums">
                {data.difficultyAnalysis.tough.correct} Correct
              </div>
              <p className="text-xs text-muted-foreground">
                0 Incorrect, {data.difficultyAnalysis.tough.unattempted} Unattempted of {data.difficultyAnalysis.tough.total} total
              </p>
            </Card>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 6: SUBJECT MOVEMENT */}
      {/* ======================================================== */}
      {activeTab === "MOVEMENT" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
              <div>
                <h3 className="font-semibold text-[15px] text-foreground">Chronological Examination Flow</h3>
                <p className="text-xs text-muted-foreground">
                  The exact sequence of subject transitions and Section switches made during the 3-hour examination
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {data.subjectMovement.map((step, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-3.5 rounded-[16px] border border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] coffee-interactive-lift"
                >
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 text-[#251913] tabular-nums"
                    style={{ backgroundColor: step.color }}
                  >
                    {idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <h4 className="font-semibold text-xs text-foreground">{step.title}</h4>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        Time Spent: {Math.round(step.timeSpentSeconds / 60)} mins
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Solved <strong className="text-foreground">{step.questionsAttemptedBeforeSwitch} questions</strong> before switching to the next section.
                      {step.isOpenedAgain && (
                        <span className="text-[#FFD47C] font-semibold ml-1.5">(Revisited section)</span>
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 7: QUESTION JOURNEY */}
      {/* ======================================================== */}
      {activeTab === "JOURNEY" && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
              <div>
                <h3 className="font-semibold text-[15px] text-foreground">Step-by-Step Question Progression</h3>
                <p className="text-xs text-muted-foreground">Every question visited, response time, and outcome in order</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {data.questionsLog.map((q) => (
                <button
                  key={q.questionNumber}
                  type="button"
                  onClick={() => setSelectedSolutionQuestion(q)}
                  className={`p-3 rounded-[14px] border text-left text-xs coffee-interactive-lift flex flex-col justify-between ${
                    q.status === "CORRECT"
                      ? "border-[rgba(200,232,158,0.35)] bg-[rgba(200,232,158,0.12)]"
                      : q.status === "INCORRECT"
                      ? "border-[rgba(255,173,160,0.35)] bg-[rgba(255,173,160,0.12)]"
                      : "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)] hover:border-[rgba(255,240,226,0.3)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="tabular-nums font-semibold text-foreground">Q.{q.questionNumber}</span>
                    {q.status === "CORRECT" ? (
                      <Check className="w-3.5 h-3.5 text-[#C8E89E]" />
                    ) : q.status === "INCORRECT" ? (
                      <X className="w-3.5 h-3.5 text-[#FFADA0]" />
                    ) : (
                      <span className="text-[10px] text-muted-foreground">Skip</span>
                    )}
                  </div>
                  <div className="pt-2 text-[10px] text-muted-foreground tabular-nums flex justify-between">
                    <span>{q.subject.slice(0, 4)}</span>
                    <span>{q.timeTakenSeconds}s</span>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 8: QS BY QS ANALYSIS */}
      {/* ======================================================== */}
      {activeTab === "QUESTIONS" && (
        <div className="space-y-4 animate-in fade-in-50 duration-200">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 coffee-glass-card">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-medium text-muted-foreground flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Subject:
              </span>
              {["ALL", "Physics", "Chemistry", "Mathematics"].map((sub) => (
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
              <span className="font-medium text-muted-foreground">Status:</span>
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

          {/* Questions Table */}
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] text-[11px] font-semibold text-[#E0D3C8] uppercase">
                    <th className="py-3 px-3">Q#</th>
                    <th className="py-3 px-3">Subject & Chapter</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Your Answer</th>
                    <th className="py-3 px-3">Correct Key</th>
                    <th className="py-3 px-3">Score</th>
                    <th className="py-3 px-3">Time</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,240,226,0.1)] tabular-nums">
                  {filteredQuestions.map((q) => (
                    <tr key={q.questionNumber} className="hover:bg-[rgba(255,240,226,0.05)]">
                      <td className="py-3 px-3 font-semibold text-foreground">
                        Q.{q.questionNumber}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-foreground block">{q.chapter}</span>
                        <span className="text-[11px] text-muted-foreground">{q.subject}</span>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-muted-foreground">
                        {q.questionType.replace("_", " ")}
                      </td>
                      <td className="py-3 px-3 font-medium text-foreground">
                        {q.studentAnswer}
                      </td>
                      <td className="py-3 px-3 text-[#C8E89E] font-semibold">
                        {q.correctAnswer}
                      </td>
                      <td className="py-3 px-3">
                        {q.status === "CORRECT" ? (
                          <span className="text-[#C8E89E] font-semibold">+{q.marksAwarded}</span>
                        ) : q.status === "INCORRECT" ? (
                          <span className="text-[#FFADA0] font-semibold">{q.marksAwarded}</span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        {q.timeTakenSeconds}s
                      </td>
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
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* 4. Solution Modal View */}
      {selectedSolutionQuestion && (
        <Dialog open={!!selectedSolutionQuestion} onOpenChange={() => setSelectedSolutionQuestion(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[17px] font-semibold flex items-center justify-between gap-2 pr-6">
                <span>
                  Question {selectedSolutionQuestion.questionNumber} — {selectedSolutionQuestion.subject} ({selectedSolutionQuestion.chapter})
                </span>
                <Badge
                  variant={selectedSolutionQuestion.status === "CORRECT" ? "success" : "destructive"}
                  className="text-xs"
                >
                  {selectedSolutionQuestion.status}
                </Badge>
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] leading-relaxed text-foreground">
                <MathView content={selectedSolutionQuestion.statement} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="p-3 rounded-[14px] border border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)]">
                  <span className="text-[11px] text-muted-foreground block">Your Answer</span>
                  <span className={`font-semibold ${selectedSolutionQuestion.status === "CORRECT" ? "text-[#C8E89E]" : "text-[#FFADA0]"}`}>
                    {selectedSolutionQuestion.studentAnswer}
                  </span>
                </div>

                <div className="p-3 rounded-[14px] border border-[rgba(200,232,158,0.3)] bg-[rgba(200,232,158,0.12)]">
                  <span className="text-[11px] text-[#C8E89E] block font-semibold">
                    Official Answer Key
                  </span>
                  <span className="font-semibold text-[#C8E89E]">
                    {selectedSolutionQuestion.correctAnswer}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-2">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Step-by-Step Verified Solution Walkthrough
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
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
