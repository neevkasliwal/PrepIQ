"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { CHAPTERS } from "@/mocks/chapters";
import { SUBJECTS } from "@/mocks/subjects";
import { TOPICS } from "@/mocks/topics";
import { OFFICIAL_PYQ_PAPERS, OfficialPYQPaper } from "@/mocks/previousYearPapers";
import { Test, QuestionItem, ExamId } from "@/types";
import { testService, questionService } from "@/services";
import { getExamMarking } from "@/utils/scoringEngine";
import {
  FileText,
  Clock,
  Sparkles,
  Play,
  Plus,
  Layers,
  CheckCircle2,
  Sliders,
  HelpCircle,
  FolderOpen,
  ArrowRight,
  Cpu,
  BookOpen,
  Award,
  ShieldCheck,
  Check
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const DURATION_QUESTION_COUNT: Record<number, number> = {
  15: 5,
  30: 10,
  45: 12,
  60: 20,
  180: 25,
};

function deduplicateByStatement(list: QuestionItem[]): QuestionItem[] {
  const seen = new Set<string>();
  return list.filter((q) => {
    const key = (q.statement || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function TestsPage() {
  const router = useRouter();
  const { tests, selectedExamId, pyqs, generatedQuestions, addTest, addGeneratedQuestion } = useAppStore();

  // Active top-level tab: "PYQ_PAPERS" or "CHAPTER_CUSTOM"
  const [activeCatalogTab, setActiveCatalogTab] = useState<"PYQ_PAPERS" | "CHAPTER_CUSTOM">("PYQ_PAPERS");

  // Custom Test Builder Modal State
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [testTitle, setTestTitle] = useState("Custom Diagnostic Drill");
  const [selectedSubjectId, setSelectedSubjectId] = useState("sub-phy");
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>(["chap-lom"]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>("ALL");
  const [includePYQs, setIncludePYQs] = useState(true);
  const [includeGenerated, setIncludeGenerated] = useState(true);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [isCreatingTest, setIsCreatingTest] = useState(false);

  const availableSubjects = useMemo(() => {
    const withChapters = SUBJECTS.filter(
      (s) =>
        (s.examId === selectedExamId || (selectedExamId === "jee-adv" && s.examId === "jee-main")) &&
        CHAPTERS.some((c) => c.subjectId === s.id)
    );
    if (withChapters.length > 0) return withChapters;
    return SUBJECTS.filter(
      (s) => s.examId === "jee-main" && CHAPTERS.some((c) => c.subjectId === s.id)
    );
  }, [selectedExamId]);

  useEffect(() => {
    if (availableSubjects.length === 0) return;
    if (!availableSubjects.some((s) => s.id === selectedSubjectId)) {
      const nextSub = availableSubjects[0];
      setSelectedSubjectId(nextSub.id);
      const firstChap = CHAPTERS.find((c) => c.subjectId === nextSub.id);
      if (firstChap) setSelectedChapterIds([firstChap.id]);
      setSelectedTopicId("ALL");
    }
  }, [availableSubjects, selectedSubjectId]);

  const availableChapters = useMemo(() => {
    return CHAPTERS.filter((c) => c.subjectId === selectedSubjectId || selectedSubjectId === "ALL");
  }, [selectedSubjectId]);

  // All topics belonging to the selected subject (with selected chapters listed first)
  const subjectTopics = useMemo(() => {
    const chapIds = new Set(availableChapters.map((c) => c.id));
    const allForSubject = TOPICS.filter((t) => chapIds.has(t.chapterId));
    return [...allForSubject].sort((a, b) => {
      const aSelected = selectedChapterIds.includes(a.chapterId) ? 0 : 1;
      const bSelected = selectedChapterIds.includes(b.chapterId) ? 0 : 1;
      return aSelected - bSelected;
    });
  }, [availableChapters, selectedChapterIds]);

  const selectedTopic = useMemo(
    () => (selectedTopicId === "ALL" ? null : TOPICS.find((t) => t.id === selectedTopicId) || null),
    [selectedTopicId]
  );

  const targetQuestionCount = DURATION_QUESTION_COUNT[durationMinutes] || 10;
  const markingScheme = useMemo(
    () => getExamMarking(selectedExamId, selectedSubjectId),
    [selectedExamId, selectedSubjectId]
  );

  // Full-length CBT papers loaded from backend API
  const [backendFullTests, setBackendFullTests] = useState<Test[]>([]);

  useEffect(() => {
    let active = true;
    testService
      .getTests(selectedExamId)
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const seenTitles = new Set<string>();
        const fullOnly = list.filter((t) => {
          const ok =
            (t.testType === "FULL_LENGTH" || t.testType === "PYQ_PAPER") &&
            Array.isArray(t.questions) &&
            t.questions.length > 0;
          if (!ok) return false;
          const key = `${t.examId}::${(t.title || "").trim().toLowerCase()}`;
          if (seenTitles.has(key)) return false;
          seenTitles.add(key);
          return true;
        });
        setBackendFullTests(fullOnly);
      })
      .catch(() => {
        if (active) setBackendFullTests([]);
      });
    return () => {
      active = false;
    };
  }, [selectedExamId]);

  // Retrieve full-length papers (prefer real backend full-length CBTs, fallback to static catalog)
  const currentExamPYQPapers: OfficialPYQPaper[] = useMemo(() => {
    if (backendFullTests.length > 0) {
      return backendFullTests.map((t) => {
        const subCounts = new Map<string, { name: string; count: number; marks: number }>();
        (t.questions || []).forEach((q) => {
          const sid = q.subjectId || "general";
          const sObj = SUBJECTS.find((s) => s.id === sid);
          const sName =
            sObj?.name ||
            (sid.includes("phy") ? "Physics" : sid.includes("chem") ? "Chemistry" : sid.includes("math") ? "Mathematics" : sid);
          const mark = getExamMarking(t.examId, sid).positive;
          const prev = subCounts.get(sid) || { name: sName, count: 0, marks: 0 };
          subCounts.set(sid, {
            name: prev.name,
            count: prev.count + 1,
            marks: prev.marks + mark,
          });
        });
        const scheme = getExamMarking(t.examId);
        return {
          id: t.id,
          examId: t.examId,
          examName: t.examId.toUpperCase(),
          authority: t.testType === "PYQ_PAPER" ? "Official PYQ Pattern" : "PrepIQ Full-Length Mock",
          title: t.title,
          year: new Date(t.createdAt || Date.now()).getFullYear() || 2025,
          sessionOrShift: t.testType === "PYQ_PAPER" ? "Full PYQ Paper" : "Full Syllabus CBT",
          durationMinutes: t.durationMinutes,
          totalMarks: t.totalMarks,
          totalQuestions: t.questions.length,
          markingScheme: `+${scheme.positive.toFixed(2)} for Correct / -${scheme.negative.toFixed(2)} for Incorrect`,
          subjects: Array.from(subCounts.values()).map((v) => ({
            name: v.name,
            questionsCount: v.count,
            marks: v.marks,
          })),
          description: t.description,
          instructions: [
            `Contains ${t.questions.length} questions across ${subCounts.size} subject(s) in authentic CBT mode.`,
            `Correct answer awards +${scheme.positive}; incorrect answer incurs -${scheme.negative}.`,
            "Timer, question visits, answer changes, and hidden-tab time are tracked automatically.",
          ],
          questions: t.questions,
        };
      });
    }
    return OFFICIAL_PYQ_PAPERS[selectedExamId] || OFFICIAL_PYQ_PAPERS["jee-main"];
  }, [backendFullTests, selectedExamId]);

  // Chapter-wise & Custom tests
  const chapterAndCustomTests = useMemo(() => {
    return tests.filter(
      (t) => t.testType === "CHAPTER_WISE" || t.testType === "CUSTOM_PRACTICE" || t.testType === "FULL_LENGTH"
    );
  }, [tests]);

  const handleToggleChapter = (chapId: string) => {
    let nextIds: string[];
    if (selectedChapterIds.includes(chapId)) {
      if (selectedChapterIds.length > 1) {
        nextIds = selectedChapterIds.filter((id) => id !== chapId);
      } else {
        return;
      }
    } else {
      nextIds = [...selectedChapterIds, chapId];
    }
    setSelectedChapterIds(nextIds);
    if (selectedTopic && !nextIds.includes(selectedTopic.chapterId)) {
      setSelectedTopicId("ALL");
    }
  };

  const handleSelectTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
    if (topicId !== "ALL") {
      const topicObj = TOPICS.find((t) => t.id === topicId);
      if (topicObj) {
        setSelectedChapterIds([topicObj.chapterId]);
      }
    }
  };

  const handleCreateCustomTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingTest) return;
    setIsCreatingTest(true);

    try {
      const activeChapterIds = selectedTopic ? [selectedTopic.chapterId] : selectedChapterIds;
      const topicKeywords = selectedTopic
        ? selectedTopic.name
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 4)
        : [];

      const matchesTopic = (q: QuestionItem) => {
        if (!selectedTopic) return true;
        if (q.topicId === selectedTopic.id) return true;
        const txt = `${q.statement} ${q.sourceReference || ""}`.toLowerCase();
        return topicKeywords.some((kw) => txt.includes(kw));
      };

      // 1. Collect matching existing questions when PYQs are included
      let pool: QuestionItem[] = [];
      if (includePYQs && !selectedTopic) {
        pool = [...pool, ...pyqs.filter((q) => activeChapterIds.includes(q.chapterId))];
      } else if (includePYQs && selectedTopic) {
        pool = [...pool, ...pyqs.filter((q) => q.chapterId === selectedTopic.chapterId && matchesTopic(q))];
      }

      if (includeGenerated) {
        const matchedGen = generatedQuestions.filter(
          (q) => activeChapterIds.includes(q.chapterId) && matchesTopic(q)
        );
        pool = [...pool, ...matchedGen];
      }

      pool = deduplicateByStatement(pool);

      // 2. Generate topic/chapter questions when a specific topic is picked, AI variations enabled, or pool < targetQuestionCount
      const needGeneration = !!selectedTopic || includeGenerated || pool.length < targetQuestionCount;
      const genCount = selectedTopic
        ? targetQuestionCount
        : Math.max(0, targetQuestionCount - pool.length);

      if (needGeneration && genCount > 0) {
        const effectiveExam = CHAPTERS.some(
          (c) => activeChapterIds.includes(c.id) && c.examId === selectedExamId
        )
          ? selectedExamId
          : "jee-main";

        const perChapterBase = Math.max(1, Math.ceil(genCount / activeChapterIds.length));
        const generatedBatches: QuestionItem[] = [];

        for (const chapId of activeChapterIds) {
          const chapObj = CHAPTERS.find((c) => c.id === chapId);
          const generated = await questionService.generateQuestions({
            examId: effectiveExam as ExamId,
            subjectId: selectedSubjectId,
            chapterId: chapId,
            chapterName: chapObj?.name,
            topicId: selectedTopic?.id,
            topicName: selectedTopic?.name,
            count: selectedTopic ? targetQuestionCount : perChapterBase,
            difficulty: "MEDIUM",
            questionSource: "BOTH",
            generationMode: "SIMILAR_PYQ",
          });
          if (Array.isArray(generated)) {
            generated.forEach((g) => addGeneratedQuestion(g));
            generatedBatches.push(...generated);
          }
        }

        // Prioritize newly generated topic-targeted questions first when a specific topic is chosen
        pool = selectedTopic
          ? deduplicateByStatement([...generatedBatches, ...pool])
          : deduplicateByStatement([...pool, ...generatedBatches]);
      }

      const finalQuestions = pool.slice(0, targetQuestionCount);
      if (finalQuestions.length === 0) {
        alert("Unable to assemble questions for this configuration. Please verify a processed PDF or PYQ chapter is available.");
        return;
      }

      const newTestId = `test-custom-${Date.now()}`;
      const newTest: Test = {
        id: newTestId,
        title: selectedTopic ? `${testTitle} — ${selectedTopic.name}` : testTitle,
        examId: selectedExamId,
        testType: "CUSTOM_PRACTICE",
        durationMinutes,
        totalMarks: finalQuestions.length * markingScheme.positive,
        questions: finalQuestions,
        subjectIds: [selectedSubjectId],
        chapterIds: activeChapterIds,
        description: selectedTopic
          ? `Topic-focused drill on ${selectedTopic.name} (${finalQuestions.length}Q • ${durationMinutes} mins).`
          : `Student-configured diagnostic drill targeting ${activeChapterIds.length} chapter(s) (${finalQuestions.length}Q • ${durationMinutes} mins).`,
        createdAt: new Date().toISOString()
      };

      addTest(newTest);
      testService.createTest(newTest).catch(() => {});
      setIsBuilderOpen(false);
      router.push(`/tests/cbt/${newTestId}`);
    } finally {
      setIsCreatingTest(false);
    }
  };

  const examDisplayNames: Record<ExamId, string> = {
    "jee-main": "JEE Main (NTA)",
    "jee-adv": "JEE Advanced (IIT)",
    "comedk": "COMEDK UGET",
    "mht-cet": "MHT-CET PCM",
    "gate": "GATE CS",
    "neet": "NEET UG (NTA)"
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              Examination Catalog & Test Builder
            </h1>
            <Badge variant="purple" className="text-[11px]">
              Official Papers & CBT Simulator
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Attempt complete official previous year question papers from NTA & examination authorities, or build targeted chapter drills.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <Link href="/pyqs?mode=generate">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Sparkles className="w-3.5 h-3.5 text-[#FFD47C]" />
              <span>Generate Chapter Drill</span>
            </Button>
          </Link>

          <Button
            size="sm"
            onClick={() => setIsBuilderOpen(true)}
            className="gap-1.5 text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Build Custom Test</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Navigation Tabs: Previous Year Official Papers vs Chapter Drills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(255,240,226,0.14)] pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveCatalogTab("PYQ_PAPERS")}
            className={`px-4 py-2 rounded-full text-xs font-medium transition-all flex items-center gap-2 ${
              activeCatalogTab === "PYQ_PAPERS"
                ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                : "text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.08)] hover:text-[#FFFAF5]"
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Full-Length CBTs & PYQ Papers</span>
            <span className="w-5 h-5 rounded-full bg-[rgba(37,25,19,0.15)] text-[11px] flex items-center justify-center tabular-nums">
              {currentExamPYQPapers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveCatalogTab("CHAPTER_CUSTOM")}
            className={`px-4 py-2 rounded-full text-xs font-medium transition-all flex items-center gap-2 ${
              activeCatalogTab === "CHAPTER_CUSTOM"
                ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                : "text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.08)] hover:text-[#FFFAF5]"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Chapter & Topic Drills ({chapterAndCustomTests.length})</span>
          </button>
        </div>

        <div className="text-xs text-muted-foreground">
          Target: <strong className="text-foreground">{examDisplayNames[selectedExamId]}</strong>
        </div>
      </div>

      {/* ======================================================== */}
      {/* SECTION 1: COMPLETE PREVIOUS YEAR OFFICIAL PAPERS */}
      {/* ======================================================== */}
      {activeCatalogTab === "PYQ_PAPERS" && (
        <div className="space-y-4 animate-in fade-in-50 duration-200">
          {/* Informational Banner */}
          <div className="p-3.5 bg-[rgba(200,232,158,0.12)] border border-[rgba(200,232,158,0.28)] rounded-[16px] flex items-center justify-between flex-wrap gap-2 text-xs text-[#FFFAF5]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C8E89E] shrink-0" />
              <span>
                Showing <strong>{currentExamPYQPapers.length} Full-Length CBT Paper(s)</strong> for{" "}
                <strong className="text-[#FFD47C]">{examDisplayNames[selectedExamId]}</strong>.
                Each paper preserves the official examination duration, marking rules, and question format.
              </span>
            </div>
            <span className="text-[11px] text-[#C8E89E] font-medium">
              Official CBT Engine Ready
            </span>
          </div>

          {/* 2 Full Previous Year Papers Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {currentExamPYQPapers.map((paper) => (
              <Card
                key={paper.id}
                className="p-5 flex flex-col justify-between coffee-interactive-lift space-y-4"
              >
                <div className="space-y-3.5">
                  {/* Top Authority & Shift Row */}
                  <div className="flex items-center justify-between pb-2.5 border-b border-[rgba(255,240,226,0.14)] gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[11px] text-[#FFD47C] font-semibold">
                        {paper.authority}
                      </Badge>
                      <Badge variant="secondary" className="text-[11px] font-semibold">
                        {paper.sessionOrShift}
                      </Badge>
                    </div>

                    <Badge variant="success" className="text-[11px] tabular-nums">
                      {paper.markingScheme}
                    </Badge>
                  </div>

                  {/* Paper Title & Description */}
                  <div>
                    <h3 className="text-[16px] font-semibold text-foreground leading-snug">
                      {paper.title}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {paper.description}
                    </p>
                  </div>

                  {/* Duration, Total Marks, Questions Bar */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] rounded-[14px] text-center text-xs tabular-nums">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Duration</span>
                      <span className="font-semibold text-foreground flex items-center justify-center gap-1">
                        <Clock className="w-3 h-3 text-[#FFD47C]" /> {paper.durationMinutes} Mins
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] text-muted-foreground block">Total Marks</span>
                      <span className="font-semibold text-foreground">{paper.totalMarks} Marks</span>
                    </div>

                    <div>
                      <span className="text-[11px] text-muted-foreground block">Questions</span>
                      <span className="font-semibold text-foreground">{paper.totalQuestions} Questions</span>
                    </div>
                  </div>

                  {/* Subjects Breakdown Pills */}
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase block tracking-wider">
                      Sectional Distribution
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {paper.subjects.map((sub, sIdx) => (
                        <div
                          key={sIdx}
                          className="px-2.5 py-1 rounded-full bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.14)] text-[11px] tabular-nums flex items-center gap-1.5"
                        >
                          <span className="font-semibold text-foreground">{sub.name}:</span>
                          <span className="text-muted-foreground">{sub.questionsCount}Q ({sub.marks}M)</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Instructions Preview */}
                  <div className="p-3 bg-[rgba(255,240,226,0.05)] border border-[rgba(255,240,226,0.12)] rounded-[14px] space-y-1 text-[11px] text-muted-foreground">
                    <span className="font-semibold text-[11px] uppercase text-[#E0D3C8] block">
                      Instructions Summary:
                    </span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {paper.instructions.map((inst, iIdx) => (
                        <li key={iIdx}>{inst}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="pt-3 border-t border-[rgba(255,240,226,0.14)] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    Includes KaTeX Math & Verified Solutions
                  </span>

                  <Link href={`/tests/cbt/${paper.id}`}>
                    <Button
                      size="sm"
                      className="gap-2 text-xs bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold px-4"
                    >
                      <Play className="w-3.5 h-3.5 fill-[#251913]" />
                      <span>Attempt CBT Paper</span>
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SECTION 2: CHAPTER & TOPIC DRILLS */}
      {/* ======================================================== */}
      {activeCatalogTab === "CHAPTER_CUSTOM" && (
        <div className="space-y-4 animate-in fade-in-50 duration-200">
          <div className="p-3.5 coffee-glass-card flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <BookOpen className="w-4 h-4 text-[#FFD47C]" />
              <span>
                Targeted chapter tests created to master specific high-weightage topics and formulas.
              </span>
            </div>
            <Link href="/pyqs?mode=generate">
              <Button size="sm" variant="outline" className="text-xs h-8 gap-1.5">
                <Sparkles className="w-3 h-3 text-[#FFD47C]" />
                <span>Create New Chapter Drill</span>
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {chapterAndCustomTests.map((test) => (
              <Card key={test.id} className="p-5 flex flex-col justify-between coffee-interactive-lift">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        test.testType === "FULL_LENGTH"
                          ? "default"
                          : test.testType === "CHAPTER_WISE"
                          ? "info"
                          : "secondary"
                      }
                      className="text-[11px]"
                    >
                      {test.testType.replace("_", " ")}
                    </Badge>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {test.durationMinutes} Mins
                      </span>
                      <span>•</span>
                      <span>{test.totalMarks} Marks</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-[15px] font-semibold text-foreground leading-snug">{test.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{test.description}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[rgba(255,240,226,0.12)] text-[11px] text-muted-foreground">
                    <span className="font-semibold text-foreground tabular-nums">
                      {test.questions.length} Questions
                    </span>
                    <span>•</span>
                    <span>Pattern: {test.examId.toUpperCase()}</span>
                    {test.isDefaultMock && (
                      <>
                        <span>•</span>
                        <span className="text-[#C8E89E] font-medium">All-India Benchmarked</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="pt-4 mt-2 flex items-center justify-between border-t border-[rgba(255,240,226,0.12)]">
                  <div className="text-[11px] text-muted-foreground">
                    Format: <strong className="text-foreground">CBT Engine</strong>
                  </div>

                  <Link href={`/tests/cbt/${test.id}`}>
                    <Button size="sm" className="gap-1.5 text-xs bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold">
                      <Play className="w-3.5 h-3.5 fill-[#251913]" />
                      <span>Start Drill</span>
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 3. Custom Test Builder Modal */}
      <Dialog open={isBuilderOpen} onOpenChange={setIsBuilderOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[17px] font-semibold flex items-center gap-2 pr-6">
              <Sliders className="w-5 h-5 text-[#FFD47C]" />
              <span>Custom Test Configuration</span>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateCustomTest} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Test Title</label>
              <input
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                className="w-full text-xs px-3 py-2 min-h-[40px]"
                required
              />
            </div>

            {/* Subject Selector */}
            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Target Subject</label>
              <select
                value={selectedSubjectId}
                onChange={(e) => {
                  const newSub = e.target.value;
                  setSelectedSubjectId(newSub);
                  const firstChap = CHAPTERS.find((c) => c.subjectId === newSub);
                  if (firstChap) setSelectedChapterIds([firstChap.id]);
                  setSelectedTopicId("ALL");
                }}
                className="w-full text-xs px-3 py-2 h-[40px]"
              >
                {availableSubjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            {/* Chapters Multiselect */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[12.5px] font-medium text-[#E0D3C8]">Select Chapter(s)</label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {selectedChapterIds.length} selected
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto p-2 border border-[rgba(255,240,226,0.18)] rounded-[14px] space-y-1 bg-[rgba(255,240,226,0.06)]">
                {availableChapters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleToggleChapter(c.id)}
                    className={`w-full text-left text-xs p-2 rounded-[10px] transition-colors flex items-center justify-between ${
                      selectedChapterIds.includes(c.id)
                        ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                        : "hover:bg-[rgba(255,240,226,0.1)] text-foreground"
                    }`}
                  >
                    <span>{c.name}</span>
                    {selectedChapterIds.includes(c.id) && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            {/* All Topics of Selected Subject */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="custom-topic-select" className="text-[12.5px] font-medium text-[#E0D3C8]">
                  Select Topic ({subjectTopics.length} in Subject)
                </label>
                {selectedTopic && (
                  <button
                    type="button"
                    onClick={() => setSelectedTopicId("ALL")}
                    className="text-[11px] text-[#FFD47C] hover:underline"
                  >
                    Reset to All Topics
                  </button>
                )}
              </div>
              <select
                id="custom-topic-select"
                value={selectedTopicId}
                onChange={(e) => handleSelectTopic(e.target.value)}
                className="w-full text-xs px-3 py-2 h-[40px]"
              >
                <option value="ALL">All Topics (Across Selected Chapters)</option>
                {subjectTopics.map((topic) => {
                  const chap = CHAPTERS.find((c) => c.id === topic.chapterId);
                  return (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}{chap ? ` — ${chap.name}` : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Duration & Dynamic Question Count Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="custom-duration-select" className="text-[12.5px] font-medium text-[#E0D3C8]">
                  Duration & Question Count
                </label>
                <span className="text-[11px] font-semibold text-[#C8E89E] tabular-nums">
                  {targetQuestionCount} Questions • {targetQuestionCount * markingScheme.positive} Marks
                </span>
              </div>
              <select
                id="custom-duration-select"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full text-xs px-3 py-2 h-[40px]"
              >
                <option value={15}>15 Minutes — 5 Questions (Rapid Drill)</option>
                <option value={30}>30 Minutes — 10 Questions (Standard Quiz)</option>
                <option value={45}>45 Minutes — 12 Questions (Chapter Test)</option>
                <option value={60}>60 Minutes — 20 Questions (Full Unit Practice)</option>
                <option value={180}>180 Minutes — 25 Questions (Full Length Session)</option>
              </select>
            </div>

            {/* Question Sources Checkboxes */}
            <div className="space-y-2 pt-2 border-t border-[rgba(255,240,226,0.14)]">
              <span className="text-[12.5px] font-medium text-[#E0D3C8] block">Question Source Pool</span>
              <div className="flex flex-wrap items-center gap-4 text-xs text-foreground">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePYQs}
                    onChange={(e) => setIncludePYQs(e.target.checked)}
                  />
                  <span>Include Official PYQs</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeGenerated}
                    onChange={(e) => setIncludeGenerated(e.target.checked)}
                  />
                  <span>Include AI Generated Variations</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-[rgba(255,240,226,0.14)] flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsBuilderOpen(false)}
                disabled={isCreatingTest}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreatingTest} className="text-xs gap-1.5">
                <Play className="w-3.5 h-3.5 fill-[#251913]" />
                <span>{isCreatingTest ? `Generating ${targetQuestionCount} Questions...` : `Launch CBT Exam (${targetQuestionCount}Q)`}</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
