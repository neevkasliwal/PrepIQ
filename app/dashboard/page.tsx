"use client";

import React from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { EXAM_CONFIGURATIONS } from "@/mocks/examConfigurations";
import { MOCK_RECOMMENDATIONS } from "@/mocks/recommendations";
import {
  Sparkles,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FolderOpen,
  HelpCircle,
  FileText,
  Zap
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

export default function DashboardPage() {
  const { currentUser, selectedExamId, testAttempts } = useAppStore();

  const activeConfig = EXAM_CONFIGURATIONS[selectedExamId] || EXAM_CONFIGURATIONS["jee-main"];

  // Compute live consistent statistics from saved attempts
  const testsAttemptedCount = testAttempts.length;
  const totalCorrect = testAttempts.reduce((acc, curr) => acc + curr.correctCount, 0);
  const totalAttempted = testAttempts.reduce((acc, curr) => acc + curr.attemptedCount, 0);
  const overallAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
  const totalScoreEarned = testAttempts.reduce((acc, curr) => acc + curr.totalScore, 0);
  const totalMaxScore = testAttempts.reduce((acc, curr) => acc + curr.maxScore, 0);
  const averagePercentage = totalMaxScore > 0 ? Math.round((totalScoreEarned / totalMaxScore) * 100) : 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* 1. Welcome & Primary Banner */}
      <div className="relative overflow-hidden coffee-feature-card coffee-grad-rust text-[#FFFAF5]">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[rgba(255,240,226,0.12)] border border-[rgba(255,240,226,0.2)] text-xs font-medium text-[#FFFAF5]">
              <Sparkles className="w-3.5 h-3.5 text-[#FFD47C]" />
              <span>Diagnostic Phase: {currentUser.preparationStage}</span>
            </div>
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-[#FFFAF5]">
              Welcome back, {currentUser.name}!
            </h1>
            <p className="text-xs sm:text-sm text-[#E0D3C8] leading-relaxed">
              Targeting <strong className="text-[#FFFAF5]">{activeConfig.name}</strong> ({activeConfig.currentYear}) with a goal score of{" "}
              <strong className="text-[#FFD47C] tabular-nums">{currentUser.targetScore} / {activeConfig.totalMarks} Marks</strong>.
              Your recent CBT attempts demonstrate high chemistry proficiency, with priority revision needed in mechanics.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <Link href="/tests">
              <Button className="gap-2">
                <FileText className="w-3.5 h-3.5" />
                <span>Launch Mock Test</span>
              </Button>
            </Link>
            <Link href="/library">
              <Button variant="outline" className="gap-2">
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Upload Material</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Top Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <Card className="coffee-stat-card coffee-interactive-lift p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <span className="text-[12.5px] font-medium text-[#E0D3C8]">Tests Attempted</span>
          <div className="text-[28px] leading-tight font-semibold tracking-tight text-[#FFFAF5] tabular-nums">
            {testsAttemptedCount}
          </div>
          <div className="text-xs text-[#C8E89E] font-medium flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>2 CBT Drills Logged</span>
          </div>
        </Card>

        <Card className="coffee-stat-card coffee-interactive-lift p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <span className="text-[12.5px] font-medium text-[#E0D3C8]">Average Accuracy</span>
          <div className="text-[28px] leading-tight font-semibold tracking-tight text-[#FFD47C] tabular-nums">
            {overallAccuracy}%
          </div>
          <div className="text-xs text-[#E0D3C8] tabular-nums">
            {totalCorrect} correct of {totalAttempted}
          </div>
        </Card>

        <Card className="coffee-stat-card coffee-interactive-lift p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <span className="text-[12.5px] font-medium text-[#E0D3C8]">Score Performance</span>
          <div className="text-[28px] leading-tight font-semibold tracking-tight text-[#FFFAF5] tabular-nums">
            {averagePercentage}%
          </div>
          <div className="text-xs text-[#E0D3C8] tabular-nums">
            {totalScoreEarned} / {totalMaxScore} marks total
          </div>
        </Card>

        <Card className="coffee-stat-card coffee-interactive-lift p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <span className="text-[12.5px] font-medium text-[#E0D3C8]">Daily Goal</span>
          <div className="text-[28px] leading-tight font-semibold tracking-tight text-[#C8E89E] tabular-nums">
            {currentUser.dailyCompletedQuestions} / {currentUser.dailyGoalQuestions}
          </div>
          <Progress
            value={Math.min(100, (currentUser.dailyCompletedQuestions / Math.max(1, currentUser.dailyGoalQuestions)) * 100)}
            className="h-2 mt-0.5"
          />
        </Card>
      </div>

      {/* 3. Quick Action Ribbon */}
      <div className="flex flex-wrap gap-2 pt-1">
        <Link href="/pyqs">
          <Button variant="secondary" size="sm" className="text-xs gap-1.5 h-8">
            <HelpCircle className="w-3.5 h-3.5 text-[#ACC8DC]" />
            <span>Explore PYQs by Chapter</span>
          </Button>
        </Link>
        <Link href="/pyqs?mode=generate">
          <Button variant="secondary" size="sm" className="text-xs gap-1.5 h-8">
            <Zap className="w-3.5 h-3.5 text-[#FFD47C]" />
            <span>Generate Targeted Questions</span>
          </Button>
        </Link>
        <Link href="/weak-areas">
          <Button variant="secondary" size="sm" className="text-xs gap-1.5 h-8">
            <AlertTriangle className="w-3.5 h-3.5 text-[#FFADA0]" />
            <span>Review 2 Weak Chapters</span>
          </Button>
        </Link>
        <Link href="/mentor">
          <Button variant="secondary" size="sm" className="text-xs gap-1.5 h-8">
            <Sparkles className="w-3.5 h-3.5 text-[#C8E89E]" />
            <span>Consult AI Mentor</span>
          </Button>
        </Link>
      </div>

      {/* 4. Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Subject Performance, Recent Tests */}
        <div className="lg:col-span-2 space-y-6">
          {/* Subject Mastery Breakdown */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[17px]">Subject Mastery Breakdown</CardTitle>
                <p className="text-xs text-muted-foreground">Derived from saved computer-based examinations</p>
              </div>
              <Link href="/analytics" className="text-xs text-[#FFD47C] font-medium hover:underline flex items-center gap-1">
                <span>Detailed Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#C8E89E]">Chemistry (Organic & Bonding)</span>
                  <span className="tabular-nums font-semibold text-[#FFFAF5]">100% Accuracy (12/12 Marks)</span>
                </div>
                <Progress value={100} indicatorColor="bg-[#C8E89E]" className="h-2" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#ACC8DC]">Physics (Mechanics & Electrostatics)</span>
                  <span className="tabular-nums font-semibold text-[#FFFAF5]">80% Accuracy (15/24 Marks)</span>
                </div>
                <Progress value={80} indicatorColor="bg-[#ACC8DC]" className="h-2" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#FFD47C]">Mathematics (Vectors & Calculus)</span>
                  <span className="tabular-nums font-semibold text-[#FFFAF5]">66.7% Accuracy (7/12 Marks)</span>
                </div>
                <Progress value={66.7} indicatorColor="bg-[#FFD47C]" className="h-2" />
              </div>
            </CardContent>
          </Card>

          {/* Recent Test Attempts */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[17px]">Recent Examination Attempts</CardTitle>
                <p className="text-xs text-muted-foreground">Historical test records with instant review</p>
              </div>
              <Link href="/history" className="text-xs text-[#FFD47C] font-medium hover:underline flex items-center gap-1">
                <span>View All History</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-[rgba(255,240,226,0.12)]">
                {testAttempts.map((att) => (
                  <div key={att.id} className="p-4 flex items-center justify-between hover:bg-[rgba(255,240,226,0.06)] transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-foreground">{att.testTitle}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {att.examId.toUpperCase()}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                        <span>Score: <strong className="text-foreground">{att.totalScore}/{att.maxScore}</strong></span>
                        <span>•</span>
                        <span>Accuracy: <strong className="text-[#C8E89E]">{att.accuracyPercentage}%</strong></span>
                        <span>•</span>
                        <span>Time: <strong className="text-foreground">{Math.round(att.durationSeconds / 60)} min</strong></span>
                      </div>
                    </div>
                    <Link href={`/history/${att.id}`}>
                      <Button size="sm" variant="outline" className="text-xs h-7 px-2.5">
                        Review Solutions
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right 1 Col: AI Recommendations */}
        <div className="space-y-6">
          {/* Recommended Practice Actions */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[17px] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FFD47C]" />
                <span>Recommended for You</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {MOCK_RECOMMENDATIONS.map((rec) => (
                <div key={rec.id} className="p-3.5 rounded-[16px] border border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.05)] coffee-interactive-lift space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant={rec.priority === "HIGH" ? "destructive" : "secondary"} className="text-[10px]">
                      {rec.badge}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {rec.estimatedMinutes}m
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-foreground leading-snug">{rec.title}</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{rec.subtitle}</p>
                  </div>
                  <Link href={rec.targetRoute} className="inline-block w-full">
                    <Button size="sm" variant="outline" className="w-full text-xs h-7 mt-1 font-medium">
                      {rec.actionText}
                    </Button>
                  </Link>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
