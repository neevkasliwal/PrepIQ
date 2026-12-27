"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { SUBJECTS } from "@/mocks/subjects";
import { CHAPTERS } from "@/mocks/chapters";
import { TOPICS } from "@/mocks/topics";
import { ExamId, QuestionItem, Subject, Test, UploadedDocument } from "@/types";
import { MathView } from "@/components/ui/math-view";
import { getExamMarking } from "@/utils/scoringEngine";
import { documentService, examService, questionService } from "@/services";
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
  Filter,
  FileText,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

type PageViewMode = "PYQ_BANK" | "GENERATE";
type QuestionSourceOption = "BOTH" | "MATERIAL_BASED" | "AI_GENERATED";

function formatCleanSourceLabel(q: QuestionItem): string {
  if (q.sourceType === "MATERIAL_EXTRACTED") return "Material · Extracted MCQ";
  if (q.sourceType === "MATERIAL_ADAPTED") return "Material · Adapted";
  if (q.sourceType === "AI_GENERATED") return "AI Generated · Qwen2.5 RAG";
  if (q.sourceReference && !q.sourceReference.startsWith("AI")) {
    return q.sourceReference;
  }
  const chap = CHAPTERS.find((c) => c.id === q.chapterId);
  return chap ? chap.name : q.examId.toUpperCase();
}

function sourceBadgeVariant(sourceType?: string): "purple" | "info" | "success" | "outline" {
  if (sourceType === "AI_GENERATED") return "purple";
  if (sourceType === "MATERIAL_EXTRACTED") return "success";
  if (sourceType === "MATERIAL_ADAPTED") return "info";
  return "outline";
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
    setSelectedExam,
    addGeneratedQuestion,
    addTest,
  } = useAppStore();

  const urlMode = searchParams.get("mode");
  const urlChapter = searchParams.get("chapter");
  const urlSubject = searchParams.get("subject");
  const urlParentPyq = searchParams.get("parentPyq");
  const urlDoc = searchParams.get("doc");
  const urlExam = searchParams.get("exam") as ExamId | null;

  const initialMode: PageViewMode =
    urlMode === "generate" || urlParentPyq || urlDoc ? "GENERATE" : "PYQ_BANK";

  const [viewMode, setViewMode] = useState<PageViewMode>(initialMode);

  // Sync URL exam parameter if provided
  useEffect(() => {
    if (urlExam && EXAMINATIONS_LIST.some((e) => e.id === urlExam) && urlExam !== selectedExamId) {
      setSelectedExam(urlExam);
    }
  }, [urlExam, selectedExamId, setSelectedExam]);

  // ---------------- SUBJECTS & DOCUMENTS FOR ACTIVE EXAM ----------------
  const [availableSubjects, setAvailableSubjects] = useState<Subject[]>(() =>
    SUBJECTS.filter(
      (s) => s.examId === selectedExamId || (selectedExamId === "jee-adv" && s.examId === "jee-main")
    )
  );
  const [compatibleDocs, setCompatibleDocs] = useState<UploadedDocument[]>([]);

  useEffect(() => {
    let active = true;
    examService
      .getSubjects(selectedExamId)
      .then((subs: Subject[]) => {
        if (!active) return;
        const list =
          Array.isArray(subs) && subs.length > 0
            ? subs
            : SUBJECTS.filter(
                (s) =>
                  s.examId === selectedExamId ||
                  (selectedExamId === "jee-adv" && s.examId === "jee-main")
              );
        setAvailableSubjects(list);
      })
      .catch(() => {
        if (!active) return;
        setAvailableSubjects(
          SUBJECTS.filter(
            (s) =>
              s.examId === selectedExamId ||
              (selectedExamId === "jee-adv" && s.examId === "jee-main")
          )
        );
      });
    return () => {
      active = false;
    };
  }, [selectedExamId]);

  // ---------------- PYQ BANK STATE ----------------
  const [backendPyqs, setBackendPyqs] = useState<QuestionItem[] | null>(null);
  const [filterSubjectId, setFilterSubjectId] = useState<string>("ALL");
  const [filterChapterId, setFilterChapterId] = useState<string>(urlChapter || "ALL");
  const [filterDifficulty, setFilterDifficulty] = useState<string>("ALL");
  const [onlyBookmarked, setOnlyBookmarked] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [pyqRevealedSolutions, setPyqRevealedSolutions] = useState<Record<string, boolean>>({});
  const [pyqSelectedAnswers, setPyqSelectedAnswers] = useState<Record<string, number | string>>({});

  // ---------------- AI MCQ GENERATION STUDIO STATE ----------------
  const [genSubjectId, setGenSubjectId] = useState<string>(
    urlSubject || availableSubjects[0]?.id || "sub-phy"
  );
  const [selectedDocId, setSelectedDocId] = useState<string>(urlDoc || "");
  const [genChapterId, setGenChapterId] = useState<string>(urlChapter || "");
  const [genTopicId, setGenTopicId] = useState<string>("ALL");
  const [genDifficulty, setGenDifficulty] = useState<string>("MEDIUM");
  const [questionSource, setQuestionSource] = useState<QuestionSourceOption>("BOTH");
  const [genQuestionType, setGenQuestionType] = useState<"SINGLE_CORRECT" | "MULTIPLE_CORRECT">("SINGLE_CORRECT");
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<number>(0);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [chapterQuestions, setChapterQuestions] = useState<QuestionItem[]>([]);
  const [isLoadingChapterQs, setIsLoadingChapterQs] = useState<boolean>(false);

  const [genUserAnswers, setGenUserAnswers] = useState<Record<string, number>>({});
  const [genMultiAnswers, setGenMultiAnswers] = useState<Record<string, number[]>>({});
  const [genMultiSubmitted, setGenMultiSubmitted] = useState<Record<string, boolean>>({});
  const [genNumericalInputs, setGenNumericalInputs] = useState<Record<string, string>>({});
  const [genRevealedSolutions, setGenRevealedSolutions] = useState<Record<string, boolean>>({});

  const supportsMultipleCorrect = selectedExamId === "jee-adv" || selectedExamId === "gate";

  // Reset MULTIPLE_CORRECT to SINGLE_CORRECT when switching to exams that only support single-correct MCQs
  useEffect(() => {
    if (!supportsMultipleCorrect && genQuestionType === "MULTIPLE_CORRECT") {
      setGenQuestionType("SINGLE_CORRECT");
    }
  }, [supportsMultipleCorrect, genQuestionType]);

  // Ensure selected subject is always compatible with selected exam
  useEffect(() => {
    if (availableSubjects.length === 0) return;
    if (urlSubject && availableSubjects.some((s) => s.id === urlSubject)) {
      setGenSubjectId(urlSubject);
      return;
    }
    // Preserve subject slug when switching across compatible exams (e.g. sub-phy -> sub-comedk-phy -> sub-neet-phy)
    const currentSlug = availableSubjects.find((s) => s.id === genSubjectId)?.slug ||
      SUBJECTS.find((s) => s.id === genSubjectId)?.slug;
    const matchedBySlug = currentSlug
      ? availableSubjects.find((s) => s.slug === currentSlug)
      : undefined;

    if (matchedBySlug) {
      if (matchedBySlug.id !== genSubjectId) setGenSubjectId(matchedBySlug.id);
    } else if (!availableSubjects.some((s) => s.id === genSubjectId)) {
      setGenSubjectId(availableSubjects[0].id);
    }
  }, [availableSubjects, genSubjectId, urlSubject]);

  // Sync URL mode/doc/chapter parameters
  useEffect(() => {
    if (urlMode === "generate" || urlDoc || urlParentPyq) {
      setViewMode("GENERATE");
    } else if (urlChapter && !urlMode) {
      setFilterChapterId(urlChapter);
    }
    if (urlDoc) {
      setSelectedDocId(urlDoc);
    }
  }, [urlMode, urlChapter, urlDoc, urlParentPyq]);

  // Fetch centrally shared compatible COMPLETED documents for active exam & subject
  useEffect(() => {
    let active = true;
    documentService
      .getAll(selectedExamId, genSubjectId)
      .then((docs) => {
        if (!active) return;
        const completed = (Array.isArray(docs) ? docs : []).filter((d) => d.status === "COMPLETED");
        setCompatibleDocs(completed);

        if (urlDoc && completed.some((d) => d.id === urlDoc)) {
          setSelectedDocId(urlDoc);
        } else if (selectedDocId && !completed.some((d) => d.id === selectedDocId)) {
          setSelectedDocId(completed[0]?.id || "");
        } else if (!selectedDocId && completed.length > 0) {
          setSelectedDocId(completed[0].id);
        }
      })
      .catch(() => {
        if (active) setCompatibleDocs([]);
      });
    return () => {
      active = false;
    };
  }, [selectedExamId, genSubjectId, urlDoc]);

  const activeSelectedDoc = useMemo(
    () => compatibleDocs.find((d) => d.id === selectedDocId) || null,
    [compatibleDocs, selectedDocId]
  );

  // Syllabus chapters for selected subject (mapped cleanly across compatible exams)
  const syllabusChapters = useMemo(() => {
    const activeSlug = availableSubjects.find((s) => s.id === genSubjectId)?.slug;
    const matchingSubjectIds = new Set(
      SUBJECTS.filter((s) => s.id === genSubjectId || (activeSlug && s.slug === activeSlug)).map((s) => s.id)
    );
    return CHAPTERS.filter((c) => matchingSubjectIds.has(c.subjectId));
  }, [availableSubjects, genSubjectId]);

  // Chapters displayed in Studio selector: PDF's extracted chapters when a PDF is chosen, else syllabus chapters
  const genAvailableChapters = useMemo(() => {
    if (activeSelectedDoc && activeSelectedDoc.extractedChapters.length > 0) {
      return activeSelectedDoc.extractedChapters.map((c) => ({
        id: c.id,
        name: c.name,
      }));
    }
    return syllabusChapters.map((c) => ({ id: c.id, name: c.name }));
  }, [activeSelectedDoc, syllabusChapters]);

  // Auto-select first chapter whenever chapter list changes cleanly
  useEffect(() => {
    if (genAvailableChapters.length > 0 && !genAvailableChapters.some((c) => c.id === genChapterId)) {
      setGenChapterId(genAvailableChapters[0].id);
      setGenTopicId("ALL");
    } else if (genAvailableChapters.length === 0) {
      setGenChapterId("");
      setGenTopicId("ALL");
    }
  }, [genAvailableChapters, genChapterId]);

  // Topics displayed in Studio selector: PDF's extracted topics or syllabus topics
  const genAvailableTopics = useMemo(() => {
    if (activeSelectedDoc && activeSelectedDoc.extractedTopics && activeSelectedDoc.extractedTopics.length > 0) {
      const chapTopics = activeSelectedDoc.extractedTopics.filter((t) => t.chapterId === genChapterId);
      return chapTopics.length > 0 ? chapTopics : activeSelectedDoc.extractedTopics;
    }
    const chap = activeSelectedDoc?.extractedChapters.find((c) => c.id === genChapterId);
    if (chap && chap.keyConcepts && chap.keyConcepts.length > 0) {
      return chap.keyConcepts.map((kc, idx) => ({
        id: `kc-${idx}`,
        chapterId: chap.id,
        name: kc,
      }));
    }
    return TOPICS.filter((t) => t.chapterId === genChapterId);
  }, [activeSelectedDoc, genChapterId]);

  const activeGenChapterName =
    genAvailableChapters.find((c) => c.id === genChapterId)?.name ||
    activeSelectedDoc?.title ||
    availableSubjects.find((s) => s.id === genSubjectId)?.name ||
    "Study Material";

  const activeGenTopicName =
    genTopicId === "ALL"
      ? undefined
      : genAvailableTopics.find((t) => t.id === genTopicId)?.name;

  // Load unified Question Bank from backend
  useEffect(() => {
    let active = true;
    questionService
      .getQuestions({ examId: selectedExamId })
      .then((res) => {
        if (active && Array.isArray(res)) {
          setBackendPyqs(deduplicateQuestions(res));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedExamId]);

  // Load existing generated questions for active document or chapter
  useEffect(() => {
    let active = true;
    setIsLoadingChapterQs(true);
    setGenUserAnswers({});
    setGenMultiAnswers({});
    setGenMultiSubmitted({});
    setGenNumericalInputs({});
    setGenRevealedSolutions({});

    const filters = selectedDocId
      ? { examId: selectedExamId, documentId: selectedDocId, source: "ai" as const }
      : { examId: selectedExamId, chapterId: genChapterId || undefined };

    questionService
      .getQuestions(filters)
      .then((res) => {
        if (active) {
          setChapterQuestions(deduplicateQuestions(Array.isArray(res) ? res : []));
          setIsLoadingChapterQs(false);
        }
      })
      .catch(() => {
        if (active) {
          setChapterQuestions([]);
          setIsLoadingChapterQs(false);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedExamId, selectedDocId, genChapterId]);

  // Available chapters for Question Bank filter
  const pyqFilterChapters = useMemo(() => {
    if (filterSubjectId === "ALL") {
      const subIds = new Set(availableSubjects.map((s) => s.id));
      return CHAPTERS.filter((c) => subIds.has(c.subjectId));
    }
    const slug = availableSubjects.find((s) => s.id === filterSubjectId)?.slug;
    const matchedIds = new Set(
      SUBJECTS.filter((s) => s.id === filterSubjectId || (slug && s.slug === slug)).map((s) => s.id)
    );
    return CHAPTERS.filter((c) => matchedIds.has(c.subjectId));
  }, [availableSubjects, filterSubjectId]);

  const archivePyqs = useMemo(() => {
    const sourcePool =
      backendPyqs && backendPyqs.length > 0
        ? backendPyqs
        : [...pyqs, ...generatedQuestions].filter((q) => q.examId === selectedExamId);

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
    selectedExamId,
    filterSubjectId,
    filterChapterId,
    filterDifficulty,
    onlyBookmarked,
    searchQuery,
  ]);

  const markingScheme = getExamMarking(selectedExamId, genSubjectId);

  const handleSelectPyqForGeneration = (q: QuestionItem) => {
    setGenSubjectId(q.subjectId);
    setGenChapterId(q.chapterId);
    setGenDifficulty(q.difficulty);
    setViewMode("GENERATE");
  };

  const runGeneration = async () => {
    setGenerationError(null);
    setIsGenerating(true);
    setGenerationProgress(20);

    const stepInterval = setInterval(() => {
      setGenerationProgress((p) => (p >= 90 ? 90 : p + 15));
    }, 350);

    try {
      const freshList = await questionService.generateQuestions({
        examId: selectedExamId,
        subjectId: genSubjectId,
        chapterId: genChapterId || undefined,
        chapterName: activeGenChapterName,
        topicId: genTopicId !== "ALL" ? genTopicId : undefined,
        topicName: activeGenTopicName,
        sourceDocumentId: selectedDocId || undefined,
        parentPyqId: urlParentPyq || undefined,
        count: questionCount,
        difficulty: genDifficulty,
        questionSource,
        questionType: genQuestionType,
        generationMode: selectedDocId ? "DOCUMENT_RAG" : "SYLLABUS_GROUNDED",
      });

      clearInterval(stepInterval);
      setGenerationProgress(100);
      setIsGenerating(false);

      const generated = Array.isArray(freshList) ? freshList : [];
      generated.forEach((q) => addGeneratedQuestion(q));
      // Replace the displayed list with exactly this fresh batch so the count
      // always matches what was requested. Reset any previous answers too.
      setChapterQuestions(deduplicateQuestions(generated));
      setGenUserAnswers({});
      setGenMultiAnswers({});
      setGenMultiSubmitted({});
      setGenNumericalInputs({});

      questionService
        .getQuestions({ examId: selectedExamId })
        .then((allRes) => {
          if (Array.isArray(allRes)) setBackendPyqs(deduplicateQuestions(allRes));
        })
        .catch(() => {});
    } catch (err: any) {
      clearInterval(stepInterval);
      setGenerationProgress(0);
      setIsGenerating(false);
      setGenerationError(
        err?.message ||
          "Question generation failed. Verify that a compatible PDF is processed and contains relevant content."
      );
    }
  };

  const handleGenerateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runGeneration();
  };

  const displayedChapterQuestions = chapterQuestions;

  const practiceStats = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let incorrect = 0;
    let score = 0;

    displayedChapterQuestions.forEach((q) => {
      if (q.questionType === "MULTIPLE_CORRECT") {
        if (!genMultiSubmitted[q.id]) return;
        attempted++;
        const chosen = [...(genMultiAnswers[q.id] || [])].sort();
        const expected = [...(q.correctOptions || [])].sort();
        const isRight =
          chosen.length > 0 &&
          chosen.length === expected.length &&
          chosen.every((val, i) => val === expected[i]);
        if (isRight) {
          correct++;
          score += markingScheme.positive;
        } else {
          incorrect++;
          score -= markingScheme.negative;
        }
        return;
      }

      const userAns = genUserAnswers[q.id];
      if (userAns !== undefined) {
        attempted++;
        const isRight = userAns === q.correctOption;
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
  }, [
    displayedChapterQuestions,
    genUserAnswers,
    genMultiAnswers,
    genMultiSubmitted,
    markingScheme,
  ]);

  const handleCreateTestFromChapter = () => {
    if (displayedChapterQuestions.length === 0) return;
    const testQs = displayedChapterQuestions.slice(0, Math.min(25, displayedChapterQuestions.length));
    const newTestId = `test-gen-${Date.now()}`;
    const newTest: Test = {
      id: newTestId,
      title: `${activeGenChapterName} — AI Practice Drill (${testQs.length}Q)`,
      examId: selectedExamId,
      testType: "CUSTOM_PRACTICE",
      durationMinutes: testQs.length * 3,
      totalMarks: testQs.length * markingScheme.positive,
      questions: testQs,
      subjectIds: [genSubjectId],
      description: `Practice drill grounded in ${activeSelectedDoc ? activeSelectedDoc.title : activeGenChapterName} under ${selectedExamId.toUpperCase()} marking (+${markingScheme.positive} / -${markingScheme.negative}).`,
      createdAt: new Date().toISOString(),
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
              {EXAMINATIONS_LIST.find((e) => e.id === selectedExamId)?.shortName || selectedExamId.toUpperCase()}
            </Badge>
            <Badge variant="success" className="text-[11px] tabular-nums">
              {markingScheme.label}
            </Badge>
            <Badge variant="purple" className="text-[11px]">
              RAG · Qwen2.5-1.5B + Material Extraction
            </Badge>
          </div>
          <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
            Question Bank &amp; AI MCQ Studio
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Browse verified questions or generate material-based &amp; original AI MCQs grounded in your centrally shared study PDFs.
          </p>
        </div>

        {/* Clean Segmented Mode Switcher */}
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
            <span>AI MCQ Studio</span>
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* VIEW 1: QUESTION BANK */}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="text-[12.5px] font-medium text-[#E0D3C8] block mb-1.5">Exam</label>
                <select
                  value={selectedExamId}
                  onChange={(e) => {
                    setSelectedExam(e.target.value as ExamId);
                    setFilterSubjectId("ALL");
                    setFilterChapterId("ALL");
                  }}
                  className="w-full text-xs px-3 py-2 min-h-[40px]"
                >
                  {EXAMINATIONS_LIST.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.shortName}
                    </option>
                  ))}
                </select>
              </div>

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
                <p className="text-xs text-muted-foreground">Try switching to AI MCQ Studio to generate exam-specific MCQs from your uploaded PDFs.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setViewMode("GENERATE")}
                  className="text-xs mt-1 gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FFD47C]" />
                  <span>Open AI MCQ Studio</span>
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
                        <Badge variant={sourceBadgeVariant(q.sourceType)} className="text-[11px] font-semibold">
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
                            <span className="font-semibold text-foreground">Verified Step-by-Step Explanation</span>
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
      {/* VIEW 2: AI & MATERIAL MCQ STUDIO */}
      {/* ================================================================== */}
      {viewMode === "GENERATE" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in-50 duration-200">
          {/* Left Panel: Complete Generation Configuration */}
          <Card className="lg:col-span-4 p-5 space-y-4 h-fit lg:sticky lg:top-20">
            <div className="flex items-center justify-between pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
              <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#FFD47C]" />
                <span>MCQ Studio Configuration</span>
              </h3>
            </div>

            <form onSubmit={handleGenerateSubmit} className="space-y-3.5">
              {/* 1. Examination Selector */}
              <div className="space-y-1.5">
                <label htmlFor="gen-exam-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                  Competitive Examination
                </label>
                <select
                  id="gen-exam-select"
                  value={selectedExamId}
                  onChange={(e) => setSelectedExam(e.target.value as ExamId)}
                  className="w-full text-xs px-3 py-2 min-h-[40px] font-medium"
                >
                  {EXAMINATIONS_LIST.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Subject Selector */}
              <div className="space-y-1.5">
                <label htmlFor="gen-subject-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                  Subject ({availableSubjects.length} Supported)
                </label>
                <select
                  id="gen-subject-select"
                  value={genSubjectId}
                  onChange={(e) => setGenSubjectId(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px]"
                >
                  {availableSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Shared Uploaded PDF Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="gen-doc-select" className="text-[12.5px] font-medium text-[#E0D3C8]">
                    Uploaded Study Material (PDF)
                  </label>
                  <Link href="/library" className="text-[11px] text-[#FFD47C] hover:underline flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    <span>{compatibleDocs.length} Shared PDFs</span>
                  </Link>
                </div>
                <select
                  id="gen-doc-select"
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px] truncate"
                >
                  {compatibleDocs.length === 0 ? (
                    <option value="">No uploaded PDF for this subject (Syllabus / PYQ context)</option>
                  ) : (
                    <>
                      {compatibleDocs.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.title} ({doc.extractedChapters.length} Ch)
                        </option>
                      ))}
                      <option value="">All Compatible Syllabus Context (No single PDF filter)</option>
                    </>
                  )}
                </select>
              </div>

              {/* 4. Chapter Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="gen-chapter-select" className="text-[12.5px] font-medium text-[#E0D3C8]">
                    Chapter
                  </label>
                  <span className="text-[11px] text-[#FFD47C] flex items-center gap-1 tabular-nums font-medium">
                    <BookOpen className="w-3 h-3" />
                    {genAvailableChapters.length} Chapters
                  </span>
                </div>
                <select
                  id="gen-chapter-select"
                  value={genChapterId}
                  onChange={(e) => {
                    setGenChapterId(e.target.value);
                    setGenTopicId("ALL");
                  }}
                  className="w-full text-xs px-3 py-2 min-h-[40px] truncate font-medium"
                >
                  {genAvailableChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 5. Topic Selector */}
              <div className="space-y-1.5">
                <label htmlFor="gen-topic-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                  Topic
                </label>
                <select
                  id="gen-topic-select"
                  value={genTopicId}
                  onChange={(e) => setGenTopicId(e.target.value)}
                  className="w-full text-xs px-3 py-2 min-h-[40px] truncate"
                >
                  <option value="ALL">All Topics in Chapter ({genAvailableTopics.length})</option>
                  {genAvailableTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 6. Question Source Selector (Material-Based vs AI-Generated vs Both) */}
              <div className="space-y-1.5">
                <label htmlFor="gen-source-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                  Question Source
                </label>
                <select
                  id="gen-source-select"
                  value={questionSource}
                  onChange={(e) => setQuestionSource(e.target.value as QuestionSourceOption)}
                  className="w-full text-xs px-3 py-2 min-h-[40px] font-medium"
                >
                  <option value="BOTH">Combination (Material-Based + AI-Generated)</option>
                  <option value="MATERIAL_BASED">Questions from Uploaded Material</option>
                  <option value="AI_GENERATED">Original AI-Generated (Qwen2.5 RAG)</option>
                </select>
              </div>

              {/* 7. Difficulty, MCQ Format, Quantity */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="gen-difficulty-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                    Difficulty
                  </label>
                  <select
                    id="gen-difficulty-select"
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
                  <label htmlFor="gen-qty-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                    Questions
                  </label>
                  <select
                    id="gen-qty-select"
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2 min-h-[40px] font-medium"
                  >
                    <option value={3}>3 MCQs</option>
                    <option value={5}>5 MCQs</option>
                    <option value={10}>10 MCQs</option>
                    <option value={15}>15 MCQs</option>
                    <option value={20}>20 MCQs</option>
                    <option value={25}>25 MCQs</option>
                  </select>
                </div>
              </div>

              {supportsMultipleCorrect && (
                <div className="space-y-1.5">
                  <label htmlFor="gen-format-select" className="text-[12.5px] font-medium text-[#E0D3C8] block">
                    MCQ Format ({selectedExamId === "gate" ? "GATE CSE" : "JEE Advanced"})
                  </label>
                  <select
                    id="gen-format-select"
                    value={genQuestionType}
                    onChange={(e) =>
                      setGenQuestionType(e.target.value as "SINGLE_CORRECT" | "MULTIPLE_CORRECT")
                    }
                    className="w-full text-xs px-3 py-2 min-h-[40px]"
                  >
                    <option value="SINGLE_CORRECT">Single-Correct MCQ (1 of 4)</option>
                    <option value="MULTIPLE_CORRECT">Multiple-Correct MSQ (1+ of 4)</option>
                  </select>
                </div>
              )}

              <Button type="submit" disabled={isGenerating} className="w-full text-xs gap-2 mt-1">
                <Zap className="w-4 h-4 text-[#251913]" />
                <span>
                  {isGenerating
                    ? `Running Qwen2.5 + RAG (${questionCount} MCQs)...`
                    : `Generate ${questionCount} MCQs`}
                </span>
              </Button>
            </form>

            {isGenerating && (
              <div className="space-y-2 pt-2 animate-in fade-in-50">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Retrieving PDF chunks &amp; running local AI inference...</span>
                  <span className="tabular-nums">{generationProgress}%</span>
                </div>
                <Progress value={generationProgress} className="h-1.5" />
              </div>
            )}

            {generationError && (
              <div className="p-3 rounded-[12px] bg-[rgba(255,173,160,0.14)] border border-[rgba(255,173,160,0.35)] text-xs text-[#FFADA0] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{generationError}</span>
              </div>
            )}
          </Card>

          {/* Right Panel: Generated Questions & Interactive Practice */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FFD47C]" />
                  <span>
                    {activeGenChapterName} ({displayedChapterQuestions.length})
                  </span>
                </h3>
                {activeSelectedDoc && (
                  <Badge variant="outline" className="text-[11px] text-[#ACC8DC]">
                    Grounded in {activeSelectedDoc.fileName}
                  </Badge>
                )}
              </div>

              {displayedChapterQuestions.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isGenerating}
                    onClick={runGeneration}
                    className="text-xs h-8 gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
                    <span>Regenerate</span>
                  </Button>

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
                Loading grounded MCQs...
              </Card>
            ) : displayedChapterQuestions.length === 0 ? (
              <Card className="p-10 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-[#FFD47C] mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-foreground">
                    Ready to Generate Grounded {EXAMINATIONS_LIST.find((e) => e.id === selectedExamId)?.shortName} MCQs
                  </h3>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Configure your exam, subject, uploaded PDF, chapter, topic, and source mode on the left, then click Generate MCQs.
                  </p>
                </div>
              </Card>
            ) : (
              <div className="space-y-4">
                {displayedChapterQuestions.map((q, idx) => {
                  const isMulti = q.questionType === "MULTIPLE_CORRECT";
                  const userSelectedOpt = genUserAnswers[q.id];
                  const multiSelected = genMultiAnswers[q.id] || [];
                  const isMultiSubmitted = !!genMultiSubmitted[q.id];
                  const isAttempted = isMulti ? isMultiSubmitted : userSelectedOpt !== undefined;
                  const isSolutionShown = !!genRevealedSolutions[q.id];

                  const expectedMulti = [...(q.correctOptions || [])].sort();
                  const chosenMultiSorted = [...multiSelected].sort();
                  const isCorrect = isMulti
                    ? chosenMultiSorted.length > 0 &&
                      chosenMultiSorted.length === expectedMulti.length &&
                      chosenMultiSorted.every((v, i) => v === expectedMulti[i])
                    : userSelectedOpt === q.correctOption;

                  return (
                    <Card key={q.id} className="p-5 space-y-3.5">
                      <div className="flex items-center justify-between pb-2 border-b border-[rgba(255,240,226,0.14)] gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="text-[11px] tabular-nums font-semibold">
                            Question {idx + 1}
                          </Badge>
                          <Badge variant={sourceBadgeVariant(q.sourceType)} className="text-[11px] font-semibold">
                            {formatCleanSourceLabel(q)}
                          </Badge>
                          {q.sourcePage && (
                            <Badge variant="outline" className="text-[11px] tabular-nums">
                              Page {q.sourcePage}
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
                          {isMulti && (
                            <Badge variant="info" className="text-[11px]">
                              Multiple Correct (MSQ)
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            +{markingScheme.positive} / -{markingScheme.negative}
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
                            const isSelectedByStudent = isMulti
                              ? multiSelected.includes(opt.index)
                              : userSelectedOpt === opt.index;
                            const isTheCorrectOption = isMulti
                              ? expectedMulti.includes(opt.index)
                              : opt.index === q.correctOption;

                            let styleClasses =
                              "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.05)] text-foreground hover:bg-[rgba(255,240,226,0.1)] cursor-pointer";
                            if (isMulti && !isAttempted && isSelectedByStudent) {
                              styleClasses =
                                "border-[#FFD47C] bg-[rgba(255,212,124,0.14)] text-[#FFFAF5] font-semibold";
                            } else if (isAttempted) {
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
                                styleClasses =
                                  "border-[rgba(255,240,226,0.1)] bg-[rgba(255,240,226,0.03)] text-muted-foreground opacity-65";
                              }
                            } else if (isSolutionShown && isTheCorrectOption) {
                              styleClasses =
                                "border-[#C8E89E] bg-[rgba(200,232,158,0.16)] text-[#FFFAF5] font-semibold";
                            }

                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  if (isMulti) {
                                    if (isMultiSubmitted) return;
                                    setGenMultiAnswers((prev) => {
                                      const cur = prev[q.id] || [];
                                      const next = cur.includes(opt.index)
                                        ? cur.filter((v) => v !== opt.index)
                                        : [...cur, opt.index];
                                      return { ...prev, [q.id]: next };
                                    });
                                    return;
                                  }

                                  setGenUserAnswers((prev) => ({ ...prev, [q.id]: opt.index }));
                                  questionService
                                    .submitAttempt(q.id, { examId: selectedExamId, selectedOption: opt.index })
                                    .catch(() => {});

                                  if (q.correctOption !== undefined && opt.index !== q.correctOption) {
                                    const correctOpt = q.options?.find((o) => o.index === q.correctOption);
                                    recordWrongQuestion({
                                      questionId: q.id,
                                      question: q,
                                      studentAnswer: `${opt.label}: ${opt.text}`,
                                      correctAnswer: correctOpt
                                        ? `${correctOpt.label}: ${correctOpt.text}`
                                        : undefined,
                                      sourceTitle: `${activeGenChapterName} Studio`,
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

                      {isMulti && !isMultiSubmitted && (
                        <div>
                          <Button
                            type="button"
                            size="sm"
                            disabled={multiSelected.length === 0}
                            onClick={() => {
                              setGenMultiSubmitted((prev) => ({ ...prev, [q.id]: true }));
                              questionService
                                .submitAttempt(q.id, { examId: selectedExamId, selectedOptions: multiSelected })
                                .catch(() => {});
                            }}
                            className="text-xs h-8"
                          >
                            Submit Multiple Choice Answer
                          </Button>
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
                                    ` • Correct: ${
                                      isMulti
                                        ? expectedMulti.map((i) => q.options?.[i]?.label).filter(Boolean).join(", ")
                                        : `Option ${q.options.find((o) => o.index === q.correctOption)?.label}`
                                    }`}
                                </span>
                              </div>
                            )
                          ) : (
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Award className="w-3.5 h-3.5 text-[#FFD47C]" />
                              <span>Select an option to check against verified key</span>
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
                                setGenMultiAnswers((prev) => {
                                  const next = { ...prev };
                                  delete next[q.id];
                                  return next;
                                });
                                setGenMultiSubmitted((prev) => {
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
                                <span>Hide Explanation</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-[#FFD47C]" />
                                <span>Show Explanation</span>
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
                              Correct:{" "}
                              {isMulti
                                ? expectedMulti.map((i) => q.options?.[i]?.label).filter(Boolean).join(", ")
                                : q.options?.find((o) => o.index === q.correctOption)?.label || q.numericalAnswer}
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
    <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Loading Question Studio...</div>}>
      <MergedPYQStudioContent />
    </Suspense>
  );
}
