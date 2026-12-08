"use client";

import React, { useState, useEffect, useMemo, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { SUBJECTS } from "@/mocks/subjects";
import { CHAPTERS } from "@/mocks/chapters";
import { QuestionItem, Test } from "@/types";
import { MathView } from "@/components/ui/math-view";
import { synthesizeChapterQuestions } from "@/utils/chapterQuestionSynthesizer";
import { getExamMarking } from "@/utils/scoringEngine";
import { questionService } from "@/services";
import {
  HelpCircle,
  Search,
  CheckCircle2,
  XCircle,
  Bookmark,
  Sparkles,
  BookOpen,
  RotateCcw,
  Eye,
  EyeOff,
  Sliders,
  Award,
  Zap,
  Cpu,
  Filter
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

type PageViewMode = "PYQ_BANK" | "GENERATE";

function formatCleanSourceLabel(q: QuestionItem): string {
  if (q.sourceReference && !q.sourceReference.startsWith("AI")) {
    return q.sourceReference;
  }
  const chap = CHAPTERS.find((c) => c.id === q.chapterId);
  return chap ? chap.name : q.examId.toUpperCase();
}

function deduplicateQuestions(list: QuestionItem[]): QuestionItem[] {
  const seen = new Set<string>();
  return list.filter((q) => {
    const key = (q.statement || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function MergedPYQStudioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    pyqs,
    generatedQuestions,
    bookmarks,
    toggleQuestionBookmark,
    recordWrongQuestion,
    selectedExamId,
    addGeneratedQuestion,
    addTest
  } = useAppStore();

  const urlMode = searchParams.get("mode");
  const urlChapter = searchParams.get("chapter");
  const urlSubject = searchParams.get("subject");
  const urlParentPyq = searchParams.get("parentPyq");
  const urlDoc = searchParams.get("doc");

  const initialMode: PageViewMode =
    urlMode === "generate" || urlParentPyq || urlDoc ? "GENERATE" : "PYQ_BANK";

  const [viewMode, setViewMode] = useState<PageViewMode>(initialMode);

  // ---------------- SUBJECTS & CHAPTERS ----------------
  const availableSubjects = useMemo(() => {
    const withChapters = SUBJECTS.filter(
      (s) => s.examId === selectedExamId && CHAPTERS.some((c) => c.subjectId === s.id)
    );
    if (withChapters.length > 0) return withChapters;
    return SUBJECTS.filter(
      (s) => s.examId === "jee-main" && CHAPTERS.some((c) => c.subjectId === s.id)
    );
  }, [selectedExamId]);

  const effectiveExamIdForStore = useMemo(() => {
    const hasNative = SUBJECTS.some(
      (s) => s.examId === selectedExamId && CHAPTERS.some((c) => c.subjectId === s.id)
    );
    return hasNative ? selectedExamId : "jee-main";
  }, [selectedExamId]);

  // ---------------- PYQ BANK STATE (ONLY SOURCE = "pyq") ----------------
  const [backendPyqs, setBackendPyqs] = useState<QuestionItem[] | null>(null);
  const [filterSubjectId, setFilterSubjectId] = useState<string>("ALL");
  const [filterChapterId, setFilterChapterId] = useState<string>(urlChapter || "ALL");
  const [filterDifficulty, setFilterDifficulty] = useState<string>("ALL");
  const [onlyBookmarked, setOnlyBookmarked] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [pyqRevealedSolutions, setPyqRevealedSolutions] = useState<Record<string, boolean>>({});
  const [pyqSelectedAnswers, setPyqSelectedAnswers] = useState<Record<string, number | string>>({});

  // ---------------- GENERATE PYQS STATE ----------------
  const [genSubjectId, setGenSubjectId] = useState<string>(
    urlSubject || availableSubjects[0]?.id || "sub-phy"
  );
  const [genChapterId, setGenChapterId] = useState<string>(urlChapter || "chap-lom");
  const [genDifficulty, setGenDifficulty] = useState<string>("MEDIUM");
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<number>(0);
  const [chapterQuestions, setChapterQuestions] = useState<QuestionItem[]>([]);
  const [isLoadingChapterQs, setIsLoadingChapterQs] = useState<boolean>(false);
  const loadedChapterRef = useRef<string>("");
  const lastTopUpKeyRef = useRef<string>("");

  const [genUserAnswers, setGenUserAnswers] = useState<Record<string, number>>({});
  const [genNumericalInputs, setGenNumericalInputs] = useState<Record<string, string>>({});
  const [genRevealedSolutions, setGenRevealedSolutions] = useState<Record<string, boolean>>({});

  // Sync URL mode/subject/chapter changes
  useEffect(() => {
    if (urlMode === "generate" || urlDoc || urlParentPyq) {
      setViewMode("GENERATE");
    } else if (urlChapter && !urlMode) {
      setFilterChapterId(urlChapter);
    }

    if (urlSubject && availableSubjects.some((s) => s.id === urlSubject)) {
      setGenSubjectId(urlSubject);
      const subjectChaps = CHAPTERS.filter((c) => c.subjectId === urlSubject);
      if (urlChapter && subjectChaps.some((c) => c.id === urlChapter)) {
        setGenChapterId(urlChapter);
      } else if (subjectChaps.length > 0) {
        setGenChapterId(subjectChaps[0].id);
      }
    } else if (urlChapter) {
      const chap = CHAPTERS.find((c) => c.id === urlChapter);
      if (chap) {
        setGenSubjectId(chap.subjectId);
        setGenChapterId(chap.id);
      }
    }
  }, [urlMode, urlChapter, urlSubject, urlDoc, urlParentPyq, availableSubjects]);

  // Ensure selected subject is valid for exam and auto-select its first chapter
  useEffect(() => {
    if (availableSubjects.length === 0) return;
    if (!availableSubjects.some((s) => s.id === genSubjectId)) {
      const firstSub = availableSubjects[0].id;
      setGenSubjectId(firstSub);
      const firstChap = CHAPTERS.find((c) => c.subjectId === firstSub);
      if (firstChap) setGenChapterId(firstChap.id);
    }
  }, [availableSubjects, genSubjectId]);

  const genAvailableChapters = useMemo(() => {
    return CHAPTERS.filter((c) => c.subjectId === genSubjectId);
  }, [genSubjectId]);

  // Auto-select first chapter whenever genChapterId does not belong to genSubjectId
  useEffect(() => {
    if (genAvailableChapters.length > 0 && !genAvailableChapters.some((c) => c.id === genChapterId)) {
      setGenChapterId(genAvailableChapters[0].id);
    }
  }, [genAvailableChapters, genChapterId]);

  const activeGenChapterObj = useMemo(() => {
    return genAvailableChapters.find((c) => c.id === genChapterId) || genAvailableChapters[0];
  }, [genAvailableChapters, genChapterId]);

  const activeGenChapterName = activeGenChapterObj?.name || "Target Chapter";

  // Load unified Question Bank (PYQs + AI questions merged) from backend store
  useEffect(() => {
    let active = true;
    questionService
      .getByExam(effectiveExamIdForStore)
      .then((res) => {
        if (active && Array.isArray(res)) {
          setBackendPyqs(deduplicateQuestions(res));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [effectiveExamIdForStore]);

  // Load questions for the selected chapter on Generate page
  useEffect(() => {
    if (!genChapterId) return;
    let active = true;
    setIsLoadingChapterQs(true);
    setGenUserAnswers({});
    setGenNumericalInputs({});
    setGenRevealedSolutions({});

    questionService
      .getByChapter(genChapterId)
      .then((res) => {
        if (active) {
          loadedChapterRef.current = genChapterId;
          setChapterQuestions(deduplicateQuestions(Array.isArray(res) ? res : []));
          setIsLoadingChapterQs(false);
        }
      })
      .catch(() => {
        if (active) {
          loadedChapterRef.current = genChapterId;
          const fallback = deduplicateQuestions(
            [...pyqs, ...generatedQuestions].filter((q) => q.chapterId === genChapterId)
          );
          setChapterQuestions(fallback);
          setIsLoadingChapterQs(false);
        }
      });

    return () => {
      active = false;
    };
  }, [genChapterId, pyqs, generatedQuestions]);

  // Ensure selected Quantity (e.g. 25 Questions = 100 Marks for JEE Main) is always met for the active chapter
  useEffect(() => {
    if (viewMode !== "GENERATE" || isLoadingChapterQs || isGenerating) return;
    if (loadedChapterRef.current !== genChapterId) return;
    if (chapterQuestions.length >= questionCount) return;

    const topUpKey = `${genChapterId}:${questionCount}`;
    if (lastTopUpKeyRef.current === topUpKey) return;
    lastTopUpKeyRef.current = topUpKey;

    const deficit = questionCount - chapterQuestions.length;
    let active = true;

    questionService
      .generateQuestions({
        examId: effectiveExamIdForStore,
        subjectId: genSubjectId,
        chapterId: genChapterId,
        chapterName: activeGenChapterName,
        difficulty: genDifficulty,
        count: deficit,
        generationMode: "SIMILAR_PYQ",
      })
      .then((res) => {
        if (!active) return;
        const freshList = Array.isArray(res) ? res : [];
        setChapterQuestions((prev) => deduplicateQuestions([...prev, ...freshList]));
      })
      .catch(() => {
        if (!active) return;
        const fallback = synthesizeChapterQuestions(
          genChapterId,
          activeGenChapterName,
          genSubjectId,
          effectiveExamIdForStore as any,
          deficit,
          genDifficulty as any,
          pyqs,
          generatedQuestions
        ).map((q) => ({ ...q, source: "ai" as const }));
        setChapterQuestions((prev) => deduplicateQuestions([...prev, ...fallback]));
      });

    return () => {
      active = false;
    };
  }, [
    viewMode,
    genChapterId,
    genSubjectId,
    activeGenChapterName,
    genDifficulty,
    questionCount,
    isLoadingChapterQs,
    isGenerating,
    chapterQuestions.length,
    effectiveExamIdForStore,
    pyqs,
    generatedQuestions,
  ]);

  // Available chapters for PYQ Explorer filter (decided by selected subject)
  const pyqFilterChapters = useMemo(() => {
    if (filterSubjectId === "ALL") {
      const subIds = new Set(availableSubjects.map((s) => s.id));
      return CHAPTERS.filter((c) => subIds.has(c.subjectId));
    }
    return CHAPTERS.filter((c) => c.subjectId === filterSubjectId);
  }, [availableSubjects, filterSubjectId]);

  // Unified Question Bank (all questions merged without PYQ/AI distinction)
  const archivePyqs = useMemo(() => {
    const sourcePool = backendPyqs && backendPyqs.length > 0
      ? backendPyqs
      : [...pyqs, ...generatedQuestions].filter((q) => q.examId === effectiveExamIdForStore);

    return sourcePool.filter((q) => {
      if (filterSubjectId !== "ALL" && q.subjectId !== filterSubjectId) return false;
      if (filterChapterId !== "ALL" && q.chapterId !== filterChapterId) return false;
      if (filterDifficulty !== "ALL" && q.difficulty !== filterDifficulty) return false;
      if (onlyBookmarked && !q.bookmarked) return false;
      if (searchQuery.trim()) {
        const text = (q.statement + " " + (q.sourceReference || "")).toLowerCase();
        if (!text.includes(searchQuery.toLowerCase())) return false;
      }
      return true;
    });
  }, [
    backendPyqs,
    pyqs,
    generatedQuestions,
    effectiveExamIdForStore,
    filterSubjectId,
    filterChapterId,
    filterDifficulty,
    onlyBookmarked,
    searchQuery
  ]);

  const markingScheme = getExamMarking(selectedExamId, genSubjectId);

  const handleGenSubjectChange = (newSubId: string) => {
    setGenSubjectId(newSubId);
    const relevantChaps = CHAPTERS.filter((c) => c.subjectId === newSubId);
    if (relevantChaps.length > 0) {
      setGenChapterId(relevantChaps[0].id);
    }
  };

  const handleSelectPyqForGeneration = (q: QuestionItem) => {
    setGenSubjectId(q.subjectId);
    setGenChapterId(q.chapterId);
    setGenDifficulty(q.difficulty);
    setViewMode("GENERATE");
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setGenerationProgress(25);

    const stepInterval = setInterval(() => {
      setGenerationProgress((p) => {
        if (p >= 90) {
          clearInterval(stepInterval);
          return 90;
        }
        return p + 25;
      });
    }, 200);

    questionService
      .generateQuestions({
        examId: effectiveExamIdForStore,
        subjectId: genSubjectId,
        chapterId: genChapterId,
        chapterName: activeGenChapterName,
        difficulty: genDifficulty,
        count: questionCount,
        generationMode: "SIMILAR_PYQ"
      })
      .then(async (res) => {
        clearInterval(stepInterval);
        setGenerationProgress(100);
        setIsGenerating(false);

        const freshList = Array.isArray(res) ? res : [];
        const freshIds = new Set(freshList.map((q) => q.id));
        const refreshed = await questionService.getByChapter(genChapterId).catch(() => null);
        if (refreshed && refreshed.length > 0) {
          setChapterQuestions(
            deduplicateQuestions([
              ...freshList,
              ...refreshed.filter((q) => !freshIds.has(q.id))
            ])
          );
        } else if (freshList.length > 0) {
          setChapterQuestions((prev) =>
            deduplicateQuestions([
              ...freshList,
              ...prev.filter((q) => !freshIds.has(q.id))
            ])
          );
        }

        // Keep Question Bank synchronized with newly saved questions
        questionService
          .getByExam(effectiveExamIdForStore)
          .then((allRes) => {
            if (Array.isArray(allRes)) setBackendPyqs(deduplicateQuestions(allRes));
          })
          .catch(() => {});
      })
      .catch(() => {
        setTimeout(() => {
          clearInterval(stepInterval);
          setGenerationProgress(100);
          setIsGenerating(false);

          const matched = synthesizeChapterQuestions(
            genChapterId,
            activeGenChapterName,
            genSubjectId,
            effectiveExamIdForStore as any,
            questionCount,
            genDifficulty as any,
            pyqs,
            generatedQuestions
          ).map((q) => ({ ...q, source: "ai" as const }));

          matched.forEach((q) => addGeneratedQuestion(q));
          setChapterQuestions((prev) => [...matched, ...prev]);
        }, 400);
      });
  };

  const displayedChapterQuestions = useMemo(
    () => chapterQuestions.slice(0, questionCount),
    [chapterQuestions, questionCount]
  );

  const practiceStats = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let incorrect = 0;
    let score = 0;

    displayedChapterQuestions.forEach((q) => {
      const userAns = genUserAnswers[q.id];
      if (userAns !== undefined) {
        attempted++;
        let isRight = false;
        if (q.questionType === "NUMERICAL") {
          const inputVal = Number(genNumericalInputs[q.id]);
          const expected = Number(q.numericalAnswer);
          isRight = !isNaN(inputVal) && !isNaN(expected) && Math.abs(inputVal - expected) <= 0.05;
        } else {
          isRight = userAns === q.correctOption;
        }

        if (isRight) {
          correct++;
          score += markingScheme.positive;
        } else {
          incorrect++;
          score -= markingScheme.negative;
        }
      }
    });

    return { attempted, correct, incorrect, score };
  }, [displayedChapterQuestions, genUserAnswers, genNumericalInputs, markingScheme]);

  const handleCreateTestFromChapter = () => {
    if (displayedChapterQuestions.length === 0) return;
    const testQs = displayedChapterQuestions.slice(0, Math.min(25, displayedChapterQuestions.length));
    const newTestId = `test-gen-${Date.now()}`;
    const newTest: Test = {
      id: newTestId,
      title: `${activeGenChapterName} — Practice Drill (${testQs.length}Q)`,
      examId: selectedExamId,
      testType: "CUSTOM_PRACTICE",
      durationMinutes: testQs.length * 3,
      totalMarks: testQs.length * markingScheme.positive,
      questions: testQs,
      subjectIds: [genSubjectId],
      description: `Practice drill on ${activeGenChapterName} under ${selectedExamId.toUpperCase()} marking rules (+${markingScheme.positive} / -${markingScheme.negative}).`,
      createdAt: new Date().toISOString()
    };

    addTest(newTest);
    router.push(`/tests/cbt/${newTestId}`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Unified Page Header */}
      <div className="coffee-glass-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="info" className="text-[11px]">
              {selectedExamId.toUpperCase()}
            </Badge>
            <Badge variant="success" className="text-[11px] tabular-nums">
              {markingScheme.label}
            </Badge>
          </div>
          <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
            Question Bank & Practice Studio
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Browse the unified question bank or practice and generate questions for any chapter.
          </p>
        </div>

        {/* Clean Segmented Mode Switcher (Question Bank vs Generate PYQs) */}
        <div className="flex items-center p-1 bg-[rgba(255,240,226,0.08)] rounded-full border border-[rgba(255,240,226,0.16)] self-start lg:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("PYQ_BANK")}
            className={`px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer tabular-nums ${
              viewMode === "PYQ_BANK"
                ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                : "text-[#E0D3C8] hover:text-[#FFFAF5]"
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Question Bank ({archivePyqs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("GENERATE")}
            className={`px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === "GENERATE"
                ? "bg-[#FFFAF5] text-[#251913] font-semibold"
                : "text-[#E0D3C8] hover:text-[#FFFAF5]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate PYQs</span>
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* VIEW 1: QUESTION BANK (UNIFIED MERGED BANK) */}
      {/* ================================================================== */}
      {viewMode === "PYQ_BANK" && (
        <div className="space-y-5 animate-in fade-in-50 duration-200">
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#FFD47C]" />
                <span>Filter Question Bank</span>
              </span>
              <span className="tabular-nums text-muted-foreground text-[11px]">
                {archivePyqs.length} {archivePyqs.length === 1 ? "Question" : "Questions"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-[12.5px] font-medium text-[#E0D3C8] block mb-1.5">Subject</label>
                <select
                  value={filterSubjectId}
                  onChange={(e) => {
                    setFilterSubjectId(e.target.value);
                    setFilterChapterId("ALL");
                  }}
                  className="w-full text-xs px-3 py-2 min-h-[40px]"
                >
                  <option value="ALL">All Subjects</option>
                  {availableSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-[#E0D3C8] block mb-1.5">Chapter</label>
                <select
                  value={filterChapterId}
                  onChange={(e) => setFilterChapterId(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px] truncate"
                >
                  <option value="ALL">All Chapters</option>
                  {pyqFilterChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-[#E0D3C8] block mb-1.5">Difficulty</label>
                <select
                  value={filterDifficulty}
                  onChange={(e) => setFilterDifficulty(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px]"
                >
                  <option value="ALL">All Levels</option>
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-[#E0D3C8] block mb-1.5">Search</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Keywords, concept..."
                    className="w-full pl-9 pr-3 py-2 text-xs min-h-[40px]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-[rgba(255,240,226,0.12)] text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-[#E0D3C8] hover:text-[#FFFAF5]">
                <input
                  type="checkbox"
                  checked={onlyBookmarked}
                  onChange={(e) => setOnlyBookmarked(e.target.checked)}
                />
                <span>Bookmarked Only</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setFilterSubjectId("ALL");
                  setFilterChapterId("ALL");
                  setFilterDifficulty("ALL");
                  setOnlyBookmarked(false);
                  setSearchQuery("");
                }}
                className="text-xs text-[#FFD47C] hover:underline font-medium cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          </Card>

          <div className="space-y-4">
            {archivePyqs.length === 0 ? (
              <Card className="p-10 text-center space-y-2.5">
                <HelpCircle className="w-8 h-8 text-muted-foreground mx-auto" />
                <h3 className="text-[15px] font-semibold text-foreground">No questions matching your filters</h3>
                <p className="text-xs text-muted-foreground">Try resetting chapter, difficulty, or search terms.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFilterSubjectId("ALL");
                    setFilterChapterId("ALL");
                    setFilterDifficulty("ALL");
                    setOnlyBookmarked(false);
                    setSearchQuery("");
                  }}
                  className="text-xs mt-1"
                >
                  Reset All Filters
                </Button>
              </Card>
            ) : (
              archivePyqs.map((q, index) => {
                const isRevealed = !!pyqRevealedSolutions[q.id];
                const studentChoice = pyqSelectedAnswers[q.id];
                const hasChosen = studentChoice !== undefined;

                return (
                  <Card key={q.id} className="p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(255,240,226,0.14)] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-[11px] tabular-nums">
                          Q.{index + 1}
                        </Badge>
                        <Badge variant="info" className="text-[11px] font-semibold">
                          {formatCleanSourceLabel(q)}
                        </Badge>
                        {q.year && (
                          <Badge variant="outline" className="text-[11px] tabular-nums">
                            {q.year}
                          </Badge>
                        )}
                        <Badge
                          variant={
                            q.difficulty === "EASY"
                              ? "success"
                              : q.difficulty === "HARD"
                              ? "destructive"
                              : "warning"
                          }
                          className="text-[11px]"
                        >
                          {q.difficulty}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {q.questionType.replace("_", " ")}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const isSaved = bookmarks.some((b) => b.questionId === q.id);
                          return (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleQuestionBookmark(q)}
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${isSaved ? "fill-[#FFD47C] text-[#FFD47C]" : ""}`}
                              />
                              <span>{isSaved ? "Saved" : "Save"}</span>
                            </Button>
                          );
                        })()}

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSelectPyqForGeneration(q)}
                          className="h-7 px-2.5 text-xs gap-1"
                        >
                          <Sparkles className="w-3 h-3 text-[#FFD47C]" />
                          <span>Generate Similar</span>
                        </Button>
                      </div>
                    </div>

                    <div className="text-sm text-foreground font-medium leading-relaxed">
                      <MathView content={q.statement} />
                    </div>

                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {q.options.map((opt) => {
                          const isSelected = studentChoice === opt.index;
                          const isCorrect = q.correctOption === opt.index;

                          let optClasses =
                            "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.05)] hover:bg-[rgba(255,240,226,0.1)] text-foreground";
                          if (hasChosen && isSelected) {
                            optClasses = isCorrect
                              ? "border-[#C8E89E] bg-[rgba(200,232,158,0.16)] text-[#FFFAF5] font-semibold"
                              : "border-[#FFADA0] bg-[rgba(255,173,160,0.16)] text-[#FFFAF5] font-semibold";
                          } else if (isRevealed && isCorrect) {
                            optClasses =
                              "border-[#C8E89E] bg-[rgba(200,232,158,0.16)] text-[#FFFAF5] font-semibold";
                          }

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setPyqSelectedAnswers((prev) => ({ ...prev, [q.id]: opt.index }));
                                if (q.correctOption !== undefined && opt.index !== q.correctOption) {
                                  const correctOpt = q.options?.find((o) => o.index === q.correctOption);
                                  recordWrongQuestion({
                                    questionId: q.id,
                                    question: q,
                                    studentAnswer: `${opt.label}: ${opt.text}`,
                                    correctAnswer: correctOpt ? `${correctOpt.label}: ${correctOpt.text}` : undefined,
                                    sourceTitle: "Question Bank Practice",
                                  });
                                }
                              }}
                              className={`p-3 rounded-[14px] border text-left text-xs transition-all flex items-start gap-2.5 cursor-pointer ${optClasses}`}
                            >
                              <span className="w-5 h-5 rounded-full bg-[rgba(255,240,226,0.12)] flex items-center justify-center font-semibold text-[11px] shrink-0 text-[#FFFAF5]">
                                {opt.label}
                              </span>
                              <div className="flex-1 min-w-0 pt-0.5">
                                <MathView content={opt.text} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.questionType === "NUMERICAL" && (
                      <div className="p-3 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] rounded-[14px] max-w-sm space-y-1.5">
                        <label className="text-[12px] font-medium text-[#E0D3C8] block">
                          Enter Numerical Value:
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="any"
                            placeholder="e.g. 18"
                            value={
                              typeof studentChoice === "number" || typeof studentChoice === "string"
                                ? studentChoice
                                : ""
                            }
                            onChange={(e) =>
                              setPyqSelectedAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            className="px-3 py-1.5 text-xs tabular-nums w-36 min-h-[40px]"
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setPyqRevealedSolutions((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                            }
                            className="text-xs h-9"
                          >
                            Check Answer
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-[rgba(255,240,226,0.12)] text-xs">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setPyqRevealedSolutions((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="text-xs h-7 px-2.5 gap-1.5 text-[#FFD47C] hover:text-[#FFFAF5]"
                      >
                        {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isRevealed ? "Hide Detailed Solution" : "Reveal Step-by-Step Solution"}</span>
                      </Button>

                      <span className="text-[11px] text-muted-foreground hidden sm:inline">
                        {q.verificationStatus}
                      </span>
                    </div>

                    {isRevealed && (
                      <div className="p-4 rounded-[16px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-3 animate-in fade-in-50 text-xs">
                        <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)]">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-[#C8E89E]" />
                            <span className="font-semibold text-foreground">Official Step-by-Step Explanation</span>
                          </div>
                          <Badge variant="success" className="text-[11px]">
                            Correct: {q.options ? `Option ${q.options[q.correctOption || 0]?.label}` : q.numericalAnswer}
                          </Badge>
                        </div>

                        <div className="space-y-2 text-[#E0D3C8] leading-relaxed">
                          {q.stepByStepSolution.map((step, sIdx) => (
                            <div key={sIdx} className="flex items-start gap-2">
                              <span className="text-[11px] tabular-nums text-[#FFD47C] mt-0.5">
                                {sIdx + 1}.
                              </span>
                              <div>
                                <MathView content={step} />
                              </div>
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
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: GENERATE PYQS */}
      {/* ================================================================== */}
      {viewMode === "GENERATE" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in-50 duration-200">
          {/* Left Panel: Clean Config (Subject, Chapter, Difficulty, Quantity) */}
          <Card className="lg:col-span-4 p-5 space-y-4 h-fit lg:sticky lg:top-20">
            <div className="flex items-center justify-between pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
              <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#FFD47C]" />
                <span>Generate PYQs</span>
              </h3>
            </div>

            <form onSubmit={handleGenerate} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-[12.5px] font-medium text-[#E0D3C8] block">Subject</label>
                <select
                  value={genSubjectId}
                  onChange={(e) => handleGenSubjectChange(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px]"
                >
                  {availableSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12.5px] font-medium text-[#E0D3C8]">
                    Chapter
                  </label>
                  <span className="text-[11px] text-[#FFD47C] flex items-center gap-1 tabular-nums font-medium">
                    <BookOpen className="w-3 h-3" />
                    {genAvailableChapters.length} Chapters
                  </span>
                </div>
                <select
                  value={genChapterId}
                  onChange={(e) => setGenChapterId(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px] truncate font-medium"
                >
                  {genAvailableChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-[#E0D3C8] block">Difficulty</label>
                  <select
                    value={genDifficulty}
                    onChange={(e) => setGenDifficulty(e.target.value)}
                    className="w-full text-xs px-3 py-2 min-h-[40px]"
                  >
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-[#E0D3C8] block">Quantity</label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2 min-h-[40px] font-medium"
                  >
                    <option value={5}>5 Questions</option>
                    <option value={10}>10 Questions</option>
                    <option value={15}>15 Questions</option>
                    <option value={20}>20 Questions</option>
                    <option value={25}>25 Questions</option>
                  </select>
                </div>
              </div>

              <Button type="submit" disabled={isGenerating} className="w-full text-xs gap-2 mt-1">
                <Zap className="w-4 h-4 text-[#251913]" />
                <span>
                  {isGenerating
                    ? `Generating ${questionCount} Questions...`
                    : `Generate ${questionCount} New Questions`}
                </span>
              </Button>
            </form>

            {isGenerating && (
              <div className="space-y-2 pt-2 animate-in fade-in-50">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Generating questions for {activeGenChapterName}...</span>
                  <span className="tabular-nums">{generationProgress}%</span>
                </div>
                <Progress value={generationProgress} className="h-1.5" />
              </div>
            )}
          </Card>

          {/* Right Panel: Selected Quantity of Chapter Questions */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FFD47C]" />
                  <span>
                    {activeGenChapterName} ({displayedChapterQuestions.length})
                  </span>
                </h3>
              </div>

              {displayedChapterQuestions.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const allShown = displayedChapterQuestions.every((q) => genRevealedSolutions[q.id]);
                      const next: Record<string, boolean> = {};
                      displayedChapterQuestions.forEach((q) => {
                        next[q.id] = !allShown;
                      });
                      setGenRevealedSolutions(next);
                    }}
                    className="text-xs h-8 gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>
                      {displayedChapterQuestions.every((q) => genRevealedSolutions[q.id])
                        ? "Hide All Answers"
                        : "Reveal All Answers"}
                    </span>
                  </Button>

                  <Button
                    size="sm"
                    onClick={handleCreateTestFromChapter}
                    className="text-xs h-8 gap-1.5 bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>
                      Start CBT Test ({Math.min(25, displayedChapterQuestions.length) * markingScheme.positive} Marks)
                    </span>
                  </Button>
                </div>
              )}
            </div>

            {displayedChapterQuestions.length > 0 && (
              <div className="p-3.5 coffee-glass-card flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="font-semibold text-foreground">
                    Practiced: <strong>{practiceStats.attempted}</strong> / {displayedChapterQuestions.length}
                  </span>
                  <span className="text-[#C8E89E] font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {practiceStats.correct} Correct
                  </span>
                  <span className="text-[#FFADA0] font-semibold flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> {practiceStats.incorrect} Incorrect
                  </span>
                </div>

                <div className="flex items-center gap-1.5 tabular-nums">
                  <span className="text-muted-foreground text-[11px] uppercase">Net Score:</span>
                  <Badge variant={practiceStats.score >= 0 ? "success" : "destructive"} className="font-semibold text-xs">
                    {practiceStats.score >= 0 ? `+${practiceStats.score}` : practiceStats.score} / {displayedChapterQuestions.length * markingScheme.positive} Marks
                  </Badge>
                </div>
              </div>
            )}

            {isLoadingChapterQs ? (
              <Card className="p-10 text-center text-xs text-muted-foreground">
                Loading chapter questions...
              </Card>
            ) : (
              <div className="space-y-4">
                {displayedChapterQuestions.map((q, idx) => {
                  const userSelectedOpt = genUserAnswers[q.id];
                  const isAttempted = userSelectedOpt !== undefined;
                  const isSolutionShown = !!genRevealedSolutions[q.id];
                  const isCorrect =
                    q.questionType === "NUMERICAL"
                      ? Math.abs(Number(genNumericalInputs[q.id]) - Number(q.numericalAnswer)) <= 0.05
                      : userSelectedOpt === q.correctOption;

                  return (
                    <Card key={q.id} className="p-5 space-y-3.5">
                      <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)] gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="text-[11px] tabular-nums font-semibold">
                            Question {idx + 1}
                          </Badge>
                          <Badge
                            variant="success"
                            className="text-[11px] tabular-nums"
                          >
                            +{markingScheme.positive} / -{markingScheme.negative} Marks
                          </Badge>
                          {q.year && (
                            <Badge variant="outline" className="text-[11px] tabular-nums">
                              {q.year}
                            </Badge>
                          )}
                          <Badge
                            variant={
                              q.difficulty === "EASY"
                                ? "success"
                                : q.difficulty === "HARD"
                                ? "destructive"
                                : "warning"
                            }
                            className="text-[11px]"
                          >
                            {q.difficulty}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                            {formatCleanSourceLabel(q)}
                          </span>
                          {(() => {
                            const isSaved = bookmarks.some((b) => b.questionId === q.id);
                            return (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleQuestionBookmark(q)}
                                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                              >
                                <Bookmark
                                  className={`w-3.5 h-3.5 ${isSaved ? "fill-[#FFD47C] text-[#FFD47C]" : ""}`}
                                />
                                <span>{isSaved ? "Saved" : "Save"}</span>
                              </Button>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="text-sm text-foreground font-medium leading-relaxed">
                        <MathView content={q.statement} />
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          {q.options.map((opt) => {
                            const isSelectedByStudent = userSelectedOpt === opt.index;
                            const isTheCorrectOption = opt.index === q.correctOption;

                            let styleClasses =
                              "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.05)] text-foreground hover:bg-[rgba(255,240,226,0.1)] cursor-pointer";
                            if (isAttempted) {
                              if (isSelectedByStudent && isTheCorrectOption) {
                                styleClasses =
                                  "border-[#C8E89E] bg-[rgba(200,232,158,0.16)] text-[#FFFAF5] font-semibold";
                              } else if (isSelectedByStudent && !isTheCorrectOption) {
                                styleClasses =
                                  "border-[#FFADA0] bg-[rgba(255,173,160,0.16)] text-[#FFFAF5] font-semibold";
                              } else if (!isSelectedByStudent && isTheCorrectOption) {
                                styleClasses =
                                  "border-[#C8E89E] bg-[rgba(200,232,158,0.12)] text-[#FFFAF5] font-medium";
                              } else {
                                styleClasses = "border-[rgba(255,240,226,0.1)] bg-[rgba(255,240,226,0.03)] text-muted-foreground opacity-65";
                              }
                            } else if (isSolutionShown) {
                              styleClasses = isTheCorrectOption
                                ? "border-[#C8E89E] bg-[rgba(200,232,158,0.16)] text-[#FFFAF5] font-semibold"
                                : "border-[rgba(255,240,226,0.1)] bg-[rgba(255,240,226,0.03)] text-muted-foreground opacity-65";
                            }

                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setGenUserAnswers((prev) => ({ ...prev, [q.id]: opt.index }));
                                  if (q.correctOption !== undefined && opt.index !== q.correctOption) {
                                    const correctOpt = q.options?.find((o) => o.index === q.correctOption);
                                    recordWrongQuestion({
                                      questionId: q.id,
                                      question: q,
                                      studentAnswer: `${opt.label}: ${opt.text}`,
                                      correctAnswer: correctOpt ? `${correctOpt.label}: ${correctOpt.text}` : undefined,
                                      sourceTitle: `${activeGenChapterName} Practice`,
                                    });
                                  }
                                }}
                                className={`p-3 rounded-[14px] border text-left text-xs flex items-center justify-between gap-2 transition-all ${styleClasses}`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-5 h-5 rounded-full flex items-center justify-center font-semibold text-[11px] shrink-0 ${
                                      isAttempted && isSelectedByStudent
                                        ? isTheCorrectOption
                                          ? "bg-[#C8E89E] text-[#251913]"
                                          : "bg-[#FFADA0] text-[#251913]"
                                        : "bg-[rgba(255,240,226,0.14)] text-[#E0D3C8]"
                                    }`}
                                  >
                                    {opt.label}
                                  </span>
                                  <MathView content={opt.text} />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.questionType === "NUMERICAL" && (
                        <div className="p-3 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] rounded-[14px] space-y-2 max-w-md">
                          <label className="text-[12px] font-medium text-[#E0D3C8] block">
                            Enter your numerical answer:
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              step="any"
                              placeholder="e.g. 15"
                              value={genNumericalInputs[q.id] || ""}
                              onChange={(e) =>
                                setGenNumericalInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              className="flex-1 px-3 py-1.5 text-xs tabular-nums min-h-[40px]"
                            />
                            <Button
                              size="sm"
                              type="button"
                              onClick={() =>
                                setGenUserAnswers((prev) => ({ ...prev, [q.id]: 1 }))
                              }
                              className="text-xs h-9"
                            >
                              Check
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(255,240,226,0.12)]">
                        <div>
                          {isAttempted ? (
                            isCorrect ? (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C8E89E] tabular-nums">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Correct! +{markingScheme.positive.toFixed(2)} Marks</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FFADA0] tabular-nums">
                                <XCircle className="w-4 h-4" />
                                <span>
                                  Incorrect (-{markingScheme.negative.toFixed(2)} Marks)
                                  {q.options &&
                                    ` • Correct: Option ${q.options.find((o) => o.index === q.correctOption)?.label}`}
                                </span>
                              </div>
                            )
                          ) : (
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Award className="w-3.5 h-3.5 text-[#FFD47C]" />
                              <span>Select an option to check against official marking</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isAttempted && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setGenUserAnswers((prev) => {
                                  const next = { ...prev };
                                  delete next[q.id];
                                  return next;
                                });
                                setGenNumericalInputs((prev) => {
                                  const next = { ...prev };
                                  delete next[q.id];
                                  return next;
                                });
                                setGenRevealedSolutions((prev) => {
                                  const next = { ...prev };
                                  delete next[q.id];
                                  return next;
                                });
                              }}
                              className="text-xs h-7 text-muted-foreground hover:text-foreground"
                            >
                              <RotateCcw className="w-3 h-3 mr-1" />
                              <span>Try Again</span>
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setGenRevealedSolutions((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                            }
                            className="text-xs h-7 gap-1.5 font-medium"
                          >
                            {isSolutionShown ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>Hide Solution</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-[#FFD47C]" />
                                <span>Show Solution</span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      {isSolutionShown && q.stepByStepSolution && q.stepByStepSolution.length > 0 && (
                        <div className="p-3.5 bg-[rgba(255,240,226,0.06)] rounded-[14px] space-y-2 text-xs border border-[rgba(255,240,226,0.14)] animate-in fade-in-50">
                          <div className="flex items-center justify-between pb-1.5 border-b border-[rgba(255,240,226,0.14)]">
                            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                              Verified Explanation
                            </span>
                            <span className="text-[11px] tabular-nums text-[#C8E89E] font-semibold">
                              Correct Option:{" "}
                              {q.options?.find((o) => o.index === q.correctOption)?.label || q.numericalAnswer}
                            </span>
                          </div>
                          <div className="space-y-1.5 text-[#E0D3C8] text-xs">
                            {q.stepByStepSolution.map((s, sIdx) => (
                              <div key={sIdx} className="flex items-start gap-1.5">
                                <span className="tabular-nums text-[#FFD47C] font-semibold">{sIdx + 1}.</span>
                                <MathView content={s} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PYQPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Loading PYQ Studio...</div>}>
      <MergedPYQStudioContent />
    </Suspense>
  );
}
