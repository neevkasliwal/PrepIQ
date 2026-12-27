"use client";

import React, { useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { TestAttempt, QuestionItem } from "@/types";
import { MathView } from "@/components/ui/math-view";
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Clock,
  Check,
  X,
  Bookmark,
  Sparkles,
  BarChart3,
  RotateCcw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function AttemptDetailPage() {
  const params = useParams();
  const attemptId = params.attemptId as string;

  const { testAttempts, tests, pyqs, generatedQuestions, bookmarks, toggleQuestionBookmark } = useAppStore();

  const attempt: TestAttempt | undefined = useMemo(() => {
    return testAttempts.find((a) => a.id === attemptId) || testAttempts[0];
  }, [testAttempts, attemptId]);

  const test = useMemo(() => {
    if (!attempt) return undefined;
    return tests.find((t) => t.id === attempt.testId);
  }, [tests, attempt]);

  // Combine questions in test or fall back to questions from store
  const allQuestionsMap = useMemo(() => {
    const map = new Map<string, QuestionItem>();
    pyqs.forEach((q) => map.set(q.id, q));
    generatedQuestions.forEach((q) => map.set(q.id, q));
    test?.questions.forEach((q) => map.set(q.id, q));
    return map;
  }, [pyqs, generatedQuestions, test]);

  if (!attempt) {
    return (
      <div className="p-8 text-center">
        <p>Attempt not found.</p>
        <Link href="/history">
          <Button size="sm" className="mt-4">Back to History</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top Navigation & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <Link href="/history">
            <Button variant="outline" size="icon" className="h-8 w-8">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Solution & Response Audit
              </h1>
              <Badge variant="outline" className="text-[10px] font-mono">
                {attempt.examId.toUpperCase()}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{attempt.testTitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/analytics">
            <Button size="sm" variant="outline" className="text-xs gap-1.5 h-8">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Full Analytics</span>
            </Button>
          </Link>

          <Link href={`/tests/cbt/${attempt.testId}`}>
            <Button size="sm" className="text-xs gap-1.5 h-8">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reattempt Test</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Attempt Score Overview Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs tabular-nums">
          <div>
            <span className="text-[11px] text-muted-foreground block font-medium">Total Score</span>
            <div className="text-xl font-semibold text-foreground">
              {attempt.totalScore} <span className="text-xs text-muted-foreground font-normal">/ {attempt.maxScore}</span>
            </div>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block font-medium">Accuracy</span>
            <div className="text-xl font-semibold text-[#C8E89E]">{attempt.accuracyPercentage}%</div>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block font-medium">Correct (+4)</span>
            <div className="text-xl font-semibold text-[#C8E89E]">{attempt.correctCount}</div>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block font-medium">Incorrect (-1)</span>
            <div className="text-xl font-semibold text-[#FFADA0]">{attempt.incorrectCount}</div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <span className="text-[11px] text-muted-foreground block font-medium">Duration</span>
            <div className="text-xl font-semibold text-[#ACC8DC]">{Math.round(attempt.durationSeconds / 60)}m</div>
          </div>
        </div>
      </Card>

      {/* Question Responses Stream */}
      <div className="space-y-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Item-by-Item Verified Walkthrough ({Object.keys(attempt.responses).length} Questions)
        </h3>

        {Object.entries(attempt.responses).map(([qId, resp], idx) => {
          const q = allQuestionsMap.get(qId);
          if (!q) return null;

          const isUnattempted = resp.selectedOption === undefined && !resp.numericalInput;
          const isCorrect = resp.isCorrect;

          return (
            <Card
              key={qId}
              className={`p-5 space-y-4 border-l-4 ${
                isUnattempted
                  ? "border-l-[#E0D3C8]"
                  : isCorrect
                  ? "border-l-[#C8E89E]"
                  : "border-l-[#FFADA0]"
              }`}
            >
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="text-[11px] tabular-nums">
                    Question {idx + 1}
                  </Badge>

                  {q.year && (
                    <Badge variant="outline" className="text-[11px] tabular-nums">
                      {q.year}
                    </Badge>
                  )}

                  {isUnattempted ? (
                    <Badge variant="secondary" className="text-[11px]">Unattempted (0 Marks)</Badge>
                  ) : isCorrect ? (
                    <Badge variant="success" className="text-[11px] gap-1">
                      <Check className="w-3 h-3" />
                      <span>Correct (+4 Marks)</span>
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="text-[11px] gap-1">
                      <X className="w-3 h-3" />
                      <span>Incorrect (-1 Mark)</span>
                    </Badge>
                  )}

                  <span className="text-[11px] text-muted-foreground tabular-nums flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {resp.timeSpentSeconds}s spent
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {(() => {
                    const isSaved = bookmarks.some((b) => b.questionId === q.id);
                    return (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleQuestionBookmark(q)}
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-[#FFD47C] text-[#FFD47C]" : ""}`} />
                        <span>{isSaved ? "Bookmarked" : "Bookmark"}</span>
                      </Button>
                    );
                  })()}
                </div>
              </div>

              {/* Question Statement */}
              <div className="text-sm text-foreground font-medium leading-relaxed">
                <MathView content={q.statement} />
              </div>

              {/* Options Breakdown */}
              {q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {q.options.map((opt) => {
                    const isStudentChoice = resp.selectedOption === opt.index;
                    const isActualCorrect = q.correctOption === opt.index;

                    let classes = "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.05)] text-foreground";
                    if (isActualCorrect) {
                      classes = "border-[#C8E89E] bg-[rgba(200,232,158,0.16)] text-[#FFFAF5] font-semibold";
                    } else if (isStudentChoice && !isActualCorrect) {
                      classes = "border-[#FFADA0] bg-[rgba(255,173,160,0.16)] text-[#FFFAF5] font-semibold";
                    }

                    return (
                      <div
                        key={opt.id}
                        className={`p-3 rounded-[14px] border text-xs flex items-center justify-between gap-2 ${classes}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-[rgba(255,240,226,0.12)] flex items-center justify-center font-semibold text-[11px] shrink-0">
                            {opt.label}
                          </span>
                          <MathView content={opt.text} />
                        </div>

                        {isActualCorrect && (
                          <span className="text-[11px] bg-[#C8E89E] text-[#251913] px-2.5 py-0.5 rounded-full font-semibold shrink-0">
                            Correct Answer
                          </span>
                        )}
                        {isStudentChoice && !isActualCorrect && (
                          <span className="text-[11px] bg-[#FFADA0] text-[#251913] px-2.5 py-0.5 rounded-full font-semibold shrink-0">
                            Your Choice
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Numerical Response Breakdown */}
              {q.questionType === "NUMERICAL" && (
                <div className="p-3 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] rounded-[14px] space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Your Numerical Input: <strong className="tabular-nums text-foreground">{resp.numericalInput || "None"}</strong></span>
                    <span>Official Answer Key: <strong className="tabular-nums text-[#C8E89E] font-semibold">{q.numericalAnswer}</strong></span>
                  </div>
                </div>
              )}

              {/* Step-by-Step Verified Solution */}
              <div className="p-4 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-2 text-xs">
                <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C8E89E]" />
                  <span>Step-by-Step Verified Solution</span>
                </span>

                <div className="space-y-1.5 text-[#E0D3C8] leading-relaxed pt-1">
                  {q.stepByStepSolution.map((step, sIdx) => (
                    <div key={sIdx} className="flex items-start gap-1.5">
                      <span className="tabular-nums text-[#FFD47C]">{sIdx + 1}.</span>
                      <MathView content={step} />
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-[rgba(255,240,226,0.12)] text-[11px] text-muted-foreground flex items-center justify-between flex-wrap gap-2">
                  <span>Source: {q.sourceReference}</span>
                  <span>Status: Verified Official Key</span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

