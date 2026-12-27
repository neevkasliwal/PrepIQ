"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useAppStore, WeakAreaQuestion } from "@/store/useAppStore";
import { CHAPTERS } from "@/mocks/chapters";
import { SUBJECTS } from "@/mocks/subjects";
import { QuestionItem } from "@/types";
import { MathView } from "@/components/ui/math-view";
import {
  AlertTriangle,
  ArrowRight,
  Zap,
  HelpCircle,
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  Check,
  XCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function WeakAreasPage() {
  const {
    currentUser,
    testAttempts,
    tests,
    pyqs,
    generatedQuestions,
    wrongQuestions,
    resolvedWrongIds,
    bookmarks,
    toggleQuestionBookmark,
    removeWrongQuestion,
  } = useAppStore();

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Merge explicitly recorded wrong questions with any incorrect responses inside saved testAttempts
  const allWrongItems: WeakAreaQuestion[] = useMemo(() => {
    const resolvedSet = new Set(resolvedWrongIds);
    const byQuestionId = new Map<string, WeakAreaQuestion>();

    const allKnownQuestions = new Map<string, QuestionItem>();
    pyqs.forEach((q) => allKnownQuestions.set(q.id, q));
    generatedQuestions.forEach((q) => allKnownQuestions.set(q.id, q));
    tests.forEach((t) => t.questions.forEach((q) => allKnownQuestions.set(q.id, q)));
    wrongQuestions.forEach((w) => allKnownQuestions.set(w.questionId, w.question));

    wrongQuestions.forEach((w) => {
      if (!resolvedSet.has(w.questionId)) {
        byQuestionId.set(w.questionId, w);
      }
    });

    testAttempts.forEach((att) => {
      Object.entries(att.responses || {}).forEach(([qId, resp]) => {
        if (resp.isCorrect === false && !resolvedSet.has(qId) && !byQuestionId.has(qId)) {
          const q = allKnownQuestions.get(qId);
          if (!q) return;
          const chosenOpt =
            resp.selectedOption !== undefined && q.options
              ? q.options.find((o) => o.index === resp.selectedOption)
              : undefined;
          const correctOpt =
            q.correctOption !== undefined && q.options
              ? q.options.find((o) => o.index === q.correctOption)
              : undefined;
          const studentAnswer = chosenOpt
            ? `${chosenOpt.label}: ${chosenOpt.text}`
            : resp.numericalInput || "Incorrect";
          const correctAnswer = correctOpt
            ? `${correctOpt.label}: ${correctOpt.text}`
            : String(q.numericalAnswer ?? "");

          byQuestionId.set(qId, {
            id: `wrong-${qId}`,
            questionId: qId,
            question: q,
            studentAnswer,
            correctAnswer,
            sourceTitle: att.testTitle,
            attemptId: att.id,
            recordedAt: att.submittedAt || new Date().toISOString(),
          });
        }
      });
    });

    return Array.from(byQuestionId.values());
  }, [wrongQuestions, resolvedWrongIds, testAttempts, tests, pyqs, generatedQuestions]);

  // Aggregate chapter-level weak areas dynamically from wrong items and saved testAttempts
  const weakChapters = useMemo(() => {
    const chapterStats = new Map<
      string,
      { chapterId: string; incorrect: number; correct: number }
    >();

    const allKnownQuestions = new Map<string, QuestionItem>();
    pyqs.forEach((q) => allKnownQuestions.set(q.id, q));
    generatedQuestions.forEach((q) => allKnownQuestions.set(q.id, q));
    tests.forEach((t) => t.questions.forEach((q) => allKnownQuestions.set(q.id, q)));
    allWrongItems.forEach((w) => allKnownQuestions.set(w.questionId, w.question));

    testAttempts.forEach((att) => {
      Object.entries(att.responses || {}).forEach(([qId, resp]) => {
        const q = allKnownQuestions.get(qId);
        if (!q?.chapterId) return;
        const curr = chapterStats.get(q.chapterId) || {
          chapterId: q.chapterId,
          incorrect: 0,
          correct: 0,
        };
        if (resp.isCorrect === true) curr.correct += 1;
        if (resp.isCorrect === false) curr.incorrect += 1;
        chapterStats.set(q.chapterId, curr);
      });
    });

    // Also count practice mistakes from wrongItems not already represented in attempts
    allWrongItems.forEach((w) => {
      const chapId = w.question.chapterId;
      if (!chapId) return;
      if (!chapterStats.has(chapId)) {
        chapterStats.set(chapId, { chapterId: chapId, incorrect: 1, correct: 0 });
      } else {
        const curr = chapterStats.get(chapId)!;
        if (curr.incorrect === 0) curr.incorrect = 1;
      }
    });

    return Array.from(chapterStats.values())
      .filter((s) => s.incorrect > 0)
      .map((s) => {
        const chapObj = CHAPTERS.find((c) => c.id === s.chapterId);
        const subObj = chapObj ? SUBJECTS.find((sub) => sub.id === chapObj.subjectId) : undefined;
        const total = s.correct + s.incorrect;
        const accuracy = total > 0 ? Math.round((s.correct / total) * 1000) / 10 : 0;
        const subName = subObj?.name || "Core Subject";
        const subjectColor = subName.toLowerCase().includes("chem")
          ? "text-[#C8E89E]"
          : subName.toLowerCase().includes("math")
          ? "text-[#FFD47C]"
          : "text-[#ACC8DC]";

        return {
          id: s.chapterId,
          name: chapObj?.name || s.chapterId,
          subject: subName,
          subjectColor,
          targetSubjectId: chapObj?.subjectId || "sub-phy",
          accuracy,
          correctCount: s.correct,
          incorrectCount: s.incorrect,
        };
      });
  }, [allWrongItems, testAttempts, tests, pyqs, generatedQuestions]);

  const firstName = (currentUser?.name || "Student").split(" ")[0];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              Weak-Area Diagnostics & Remediation
            </h1>
            <Badge variant={allWrongItems.length > 0 ? "destructive" : "success"} className="text-[11px] tabular-nums">
              {allWrongItems.length} Incorrect {allWrongItems.length === 1 ? "Question" : "Questions"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Every incorrect question from your CBT tests and practice drills is automatically captured here for targeted revision.
          </p>
        </div>

        <Link href="/pyqs?mode=generate">
          <Button size="sm" className="gap-1.5 text-xs">
            <Zap className="w-3.5 h-3.5" />
            <span>Generate Remedial Practice Drill</span>
          </Button>
        </Link>
      </div>

      {/* Priority Alert Box */}
      <div className="p-4 rounded-[18px] bg-[rgba(255,212,124,0.12)] border border-[rgba(255,212,124,0.3)] flex items-start gap-3.5 text-xs">
        <AlertTriangle className="w-5 h-5 text-[#FFD47C] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="font-semibold text-[#FFD47C] text-[15px] block">
            {allWrongItems.length > 0
              ? "Targeted Remediation Queue Active"
              : "All Weak Questions Resolved!"}
          </strong>
          <p className="text-[#E0D3C8] leading-relaxed">
            {allWrongItems.length > 0 ? (
              <>
                {firstName}, you currently have{" "}
                <strong className="text-[#FFFAF5]">{allWrongItems.length} incorrect question{allWrongItems.length === 1 ? "" : "s"}</strong>{" "}
                across <strong className="text-[#FFFAF5]">{weakChapters.length} chapter{weakChapters.length === 1 ? "" : "s"}</strong>. Review the step-by-step explanations below, bookmark tricky items, or launch a fresh chapter drill.
              </>
            ) : (
              <>
                Great work, {firstName}! You have zero unresolved mistakes right now. Any incorrect response from future tests or practice sets will appear here automatically.
              </>
            )}
          </p>
        </div>
      </div>

      {/* Section 1: Captured Incorrect Questions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-foreground">
            Incorrect Questions to Review ({allWrongItems.length})
          </h2>
        </div>

        {allWrongItems.length === 0 ? (
          <Card className="p-8 text-center space-y-2.5">
            <CheckCircle2 className="w-8 h-8 text-[#C8E89E] mx-auto" />
            <h3 className="text-[15px] font-semibold text-foreground">No unresolved mistakes</h3>
            <p className="text-xs text-muted-foreground">
              Incorrect answers from CBT exams and Practice Studio will automatically show up here.
            </p>
          </Card>
        ) : (
          allWrongItems.map((item, idx) => {
            const q = item.question;
            const chap = CHAPTERS.find((c) => c.id === q.chapterId);
            const sub = SUBJECTS.find((s) => s.id === q.subjectId);
            const isSaved = bookmarks.some((b) => b.questionId === q.id);
            const isRevealed = !!revealedIds[item.questionId];

            return (
              <Card key={item.id} className="p-5 space-y-3.5 border-l-4 border-l-[#FFADA0]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[11px] tabular-nums">
                      Mistake #{idx + 1}
                    </Badge>
                    {sub && (
                      <Badge variant="info" className="text-[11px]">
                        {sub.name}
                      </Badge>
                    )}
                    {chap && (
                      <Badge variant="secondary" className="text-[11px]">
                        {chap.name}
                      </Badge>
                    )}
                    {item.sourceTitle && (
                      <span className="text-[11px] text-muted-foreground">
                        from {item.sourceTitle}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleQuestionBookmark(q)}
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-[#FFD47C] text-[#FFD47C]" : ""}`} />
                      <span>{isSaved ? "Saved" : "Save"}</span>
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => removeWrongQuestion(item.questionId)}
                      className="h-7 px-2.5 text-xs text-[#C8E89E] border-[rgba(200,232,158,0.3)] hover:bg-[rgba(200,232,158,0.12)] gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Resolved</span>
                    </Button>
                  </div>
                </div>

                <div className="text-sm text-foreground font-medium leading-relaxed">
                  <MathView content={q.statement} />
                </div>

                {(item.studentAnswer || item.correctAnswer) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {item.studentAnswer && (
                      <div className="p-3 rounded-[14px] border border-[rgba(255,173,160,0.3)] bg-[rgba(255,173,160,0.12)]">
                        <span className="text-[11px] font-semibold text-[#FFADA0] block mb-0.5 flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" /> Your Answer
                        </span>
                        <div className="text-[#FFFAF5]">
                          <MathView content={item.studentAnswer} />
                        </div>
                      </div>
                    )}
                    {item.correctAnswer && (
                      <div className="p-3 rounded-[14px] border border-[rgba(200,232,158,0.3)] bg-[rgba(200,232,158,0.12)]">
                        <span className="text-[11px] font-semibold text-[#C8E89E] block mb-0.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Correct Answer
                        </span>
                        <div className="text-[#FFFAF5]">
                          <MathView content={item.correctAnswer} />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(255,240,226,0.12)] text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setRevealedIds((prev) => ({
                          ...prev,
                          [item.questionId]: !prev[item.questionId],
                        }))
                      }
                      className="h-7 px-2.5 text-xs text-[#FFD47C] hover:text-[#FFFAF5] gap-1.5"
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isRevealed ? "Hide Solution" : "View Step-by-Step Solution"}</span>
                    </Button>

                    <Link href={`/pyqs?mode=generate&chapter=${q.chapterId}&subject=${q.subjectId}`}>
                      <Button size="sm" className="h-7 text-xs bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold gap-1">
                        <Zap className="w-3 h-3" />
                        <span>Practice Chapter</span>
                      </Button>
                    </Link>
                  </div>

                  {item.attemptId && (
                    <Link href={`/history/${item.attemptId}`} className="text-xs text-[#FFD47C] hover:underline flex items-center gap-1">
                      <span>Inspect Test Mistake</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {isRevealed && q.stepByStepSolution && q.stepByStepSolution.length > 0 && (
                  <div className="p-4 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-2 text-xs animate-in fade-in-50">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C8E89E]" />
                      <span>Verified Explanation</span>
                    </span>
                    <div className="space-y-1.5 text-[#E0D3C8] pt-1">
                      {q.stepByStepSolution.map((s, sIdx) => (
                        <div key={sIdx} className="flex items-start gap-1.5">
                          <span className="tabular-nums text-[#FFD47C]">{sIdx + 1}.</span>
                          <MathView content={s} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      {/* Section 2: Chapter Summary Breakdown */}
      {weakChapters.length > 0 && (
        <div className="space-y-4 pt-2">
          <h2 className="text-[17px] font-semibold text-foreground">
            Chapter-Wise Accuracy Impact ({weakChapters.length})
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {weakChapters.map((chap, idx) => (
              <Card key={chap.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="tabular-nums text-xs font-semibold text-muted-foreground">0{idx + 1}.</span>
                      <h3 className="text-[15px] font-semibold text-foreground">{chap.name}</h3>
                    </div>
                    <Badge variant="outline" className={`text-[11px] ${chap.subjectColor} font-semibold`}>
                      {chap.subject}
                    </Badge>
                  </div>

                  <div className="text-right tabular-nums">
                    <span className="text-[11px] text-muted-foreground block">Chapter Accuracy</span>
                    <span className="text-base font-semibold text-[#FFADA0]">{chap.accuracy}%</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[rgba(255,240,226,0.12)] text-xs">
                  <span className="text-muted-foreground tabular-nums">
                    <strong className="text-[#C8E89E]">{chap.correctCount}</strong> Correct •{" "}
                    <strong className="text-[#FFADA0]">{chap.incorrectCount}</strong> Incorrect
                  </span>

                  <Link href={`/pyqs?mode=generate&chapter=${chap.id}&subject=${chap.targetSubjectId}`}>
                    <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                      <HelpCircle className="w-3 h-3 text-[#FFD47C]" />
                      <span>Drill Chapter</span>
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
