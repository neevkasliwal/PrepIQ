"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import confetti from "canvas-confetti";
import { useAppStore } from "@/store/useAppStore";
import { EXAM_CONFIGURATIONS } from "@/mocks/examConfigurations";
import { OFFICIAL_PYQ_PAPERS } from "@/mocks/previousYearPapers";
import { SUBJECTS } from "@/mocks/subjects";
import {
  Test,
  QuestionItem,
  QuestionResponse,
  SubjectMovementEntry,
  TestAttempt,
} from "@/types";
import { MathView } from "@/components/ui/math-view";
import { getExamMarking } from "@/utils/scoringEngine";
import { attemptService, testService } from "@/services";
import { BASE_URL } from "@/services/apiClient";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Send,
  ArrowRight,
  BarChart3,
  Trophy,
  ShieldAlert,
  Maximize2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type ViolationType = "TAB_SWITCH" | "FOCUS_LOSS" | "FULLSCREEN_EXIT";

interface ViolationEntry {
  type: ViolationType;
  label: string;
  timestamp: string;
}

const MAX_VIOLATIONS = 3;
const VIOLATION_COOLDOWN_MS = 1500;

interface PersistedCBTSession {
  attemptId: string;
  testId: string;
  startedAt: string;
  plannedDurationSeconds: number;
  currentIndex: number;
  activeTimeSeconds: number;
  hiddenTimeSeconds: number;
  responses: Record<string, QuestionResponse>;
  lastNonEmptyAnswerKeys: Record<string, string>;
  subjectMovement: SubjectMovementEntry[];
  visitedSubjects: string[];
  currentBlockAnsweredQIds: string[];
  violationCount?: number;
  violationLog?: ViolationEntry[];
  savedAtMs: number;
}

function getSubjectDisplay(subjectId: string): { name: string; color: string } {
  const found = SUBJECTS.find((s) => s.id === subjectId);
  const low = (subjectId || "").toLowerCase();
  if (low.includes("phy")) return { name: found?.name || "Physics", color: "#C8E89E" };
  if (low.includes("chem")) return { name: found?.name || "Chemistry", color: "#FFD47C" };
  if (low.includes("math")) return { name: found?.name || "Mathematics", color: "#ACC8DC" };
  if (low.includes("bio")) return { name: found?.name || "Biology", color: "#C8E89E" };
  return { name: found?.name || subjectId || "General", color: "#E6B8D4" };
}

function serializeAnswerKey(qType: string, resp?: QuestionResponse): string {
  if (!resp) return "";
  const qt = (qType || "SINGLE_CORRECT").toUpperCase();
  if (qt === "NUMERICAL" || qt === "INTEGER") {
    return (resp.numericalInput || "").trim();
  }
  if (qt === "MULTIPLE_CORRECT") {
    if (!resp.selectedOptions || resp.selectedOptions.length === 0) return "";
    return Array.from(new Set(resp.selectedOptions)).sort((a, b) => a - b).join(",");
  }
  return resp.selectedOption !== undefined && resp.selectedOption !== null
    ? String(resp.selectedOption)
    : "";
}

function hasCurrentAnswer(qType: string, resp?: QuestionResponse): boolean {
  return serializeAnswerKey(qType, resp) !== "";
}

export default function CBTExamPage() {
  const params = useParams();
  const testId = params.testId as string;

  const { tests, selectedExamId, saveTestAttempt, currentUser } = useAppStore();

  const [remoteTest, setRemoteTest] = useState<Test | null>(null);
  const [isLoadingTest, setIsLoadingTest] = useState<boolean>(true);

  // Always prefer fresh backend test definition (avoids stale short mock tests cached in localStorage)
  useEffect(() => {
    let active = true;
    setIsLoadingTest(true);
    testService
      .getTestById(testId)
      .then((fetched) => {
        if (active && fetched && Array.isArray(fetched.questions) && fetched.questions.length > 0) {
          setRemoteTest(fetched);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingTest(false);
      });
    return () => {
      active = false;
    };
  }, [testId]);

  const test: Test | undefined = useMemo(() => {
    if (remoteTest && remoteTest.id === testId) return remoteTest;
    const fromStore = tests.find((t) => t.id === testId);
    if (fromStore) return fromStore;

    for (const papers of Object.values(OFFICIAL_PYQ_PAPERS)) {
      const match = papers.find((p) => p.id === testId);
      if (match) {
        return {
          id: match.id,
          title: match.title,
          examId: match.examId,
          testType: "PYQ_PAPER",
          durationMinutes: match.durationMinutes,
          totalMarks: match.totalMarks,
          questions: match.questions,
          subjectIds: Array.from(new Set(match.questions.map((q) => q.subjectId))),
          description: match.description,
          createdAt: new Date().toISOString(),
        };
      }
    }
    return undefined;
  }, [remoteTest, tests, testId]);

  const examConfig =
    EXAM_CONFIGURATIONS[test?.examId || selectedExamId] || EXAM_CONFIGURATIONS["jee-main"];

  const storageKey = useMemo(
    () => `prepiq_cbt_session_${currentUser?.id || "demo"}_${testId}`,
    [currentUser?.id, testId]
  );

  const isFullLength = useMemo(
    () => Boolean(test && (test.testType === "FULL_LENGTH" || test.testType === "PYQ_PAPER")),
    [test]
  );

  // Core UI state
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>((test?.durationMinutes || 60) * 60);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [completedAttempt, setCompletedAttempt] = useState<TestAttempt | null>(null);
  const [responses, setResponses] = useState<Record<string, QuestionResponse>>({});

  // Full-length exam proctoring & fullscreen state
  const [hasStartedExam, setHasStartedExam] = useState<boolean>(false);
  const [hasSavedSession, setHasSavedSession] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [violationCount, setViolationCount] = useState<number>(0);
  const [violationWarning, setViolationWarning] = useState<{
    count: number;
    label: string;
  } | null>(null);

  // Authoritative refs (prevent stale closures, timer drift, and double counting)
  const initStartedRef = useRef<boolean>(false);
  const attemptIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<string>("");
  const startedAtMsRef = useRef<number>(0);
  const plannedSecRef = useRef<number>(0);
  const currentIndexRef = useRef<number>(0);
  const responsesRef = useRef<Record<string, QuestionResponse>>({});
  const lastAnswerKeysRef = useRef<Record<string, string>>({});
  const activeTimeRef = useRef<number>(0);
  const hiddenTimeRef = useRef<number>(0);
  const subjectMovementRef = useRef<SubjectMovementEntry[]>([]);
  const visitedSubjectsRef = useRef<Set<string>>(new Set());
  const currentBlockAnsweredQIdsRef = useRef<Set<string>>(new Set());
  const violationCountRef = useRef<number>(0);
  const violationLogRef = useRef<ViolationEntry[]>([]);
  const lastViolationAtRef = useRef<number>(0);
  const hasEnteredFullscreenOnceRef = useRef<boolean>(false);
  const isFinishedRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const lastSyncMsRef = useRef<number>(0);
  const tickRef = useRef<{ activeQId: string | null; segmentStartMs: number; isHidden: boolean }>({
    activeQId: null,
    segmentStartMs: 0,
    isHidden: false,
  });

  // Detect existing resumable session for full-length gate button label
  useEffect(() => {
    if (isLoadingTest || !test) return;
    if (!isFullLength) {
      setHasStartedExam(true);
      return;
    }
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as PersistedCBTSession;
          if (parsed && parsed.attemptId && parsed.testId === test.id) {
            setHasSavedSession(true);
            setViolationCount(Number(parsed.violationCount || 0));
          }
        }
      } catch {
        setHasSavedSession(false);
      }
    }
  }, [isFullLength, isLoadingTest, storageKey, test]);

  const requestExamFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        hasEnteredFullscreenOnceRef.current = true;
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        hasEnteredFullscreenOnceRef.current = true;
        setIsFullscreen(true);
      }
    } catch {
      // Browser denied fullscreen (e.g. headless/unsupported); continue with tab/focus monitoring
    }
  }, []);

  const exitExamFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore exit errors
    } finally {
      setIsFullscreen(false);
    }
  }, []);

  const handleEnterExam = useCallback(async () => {
    await requestExamFullscreen();
    setHasStartedExam(true);
  }, [requestExamFullscreen]);

  const buildInitialResponses = useCallback((t: Test): Record<string, QuestionResponse> => {
    const initial: Record<string, QuestionResponse> = {};
    t.questions.forEach((q) => {
      initial[q.id] = {
        questionId: q.id,
        state: "NOT_VISITED",
        timeSpentSeconds: 0,
        hiddenTimeSeconds: 0,
        visitCount: 0,
        answerChanges: 0,
        wasMarkedForReview: false,
      };
    });
    return initial;
  }, []);

  const persistLocalSession = useCallback(() => {
    if (typeof window === "undefined" || !attemptIdRef.current || !test || isFinishedRef.current) return;
    const payload: PersistedCBTSession = {
      attemptId: attemptIdRef.current,
      testId: test.id,
      startedAt: startedAtRef.current,
      plannedDurationSeconds: plannedSecRef.current,
      currentIndex: currentIndexRef.current,
      activeTimeSeconds: Number(activeTimeRef.current.toFixed(2)),
      hiddenTimeSeconds: Number(hiddenTimeRef.current.toFixed(2)),
      responses: responsesRef.current,
      lastNonEmptyAnswerKeys: lastAnswerKeysRef.current,
      subjectMovement: subjectMovementRef.current,
      visitedSubjects: Array.from(visitedSubjectsRef.current),
      currentBlockAnsweredQIds: Array.from(currentBlockAnsweredQIdsRef.current),
      violationCount: violationCountRef.current,
      violationLog: violationLogRef.current,
      savedAtMs: Date.now(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Storage full or unavailable
    }
  }, [storageKey, test]);

  const flushActiveSegment = useCallback((nowMs: number = Date.now()) => {
    if (isFinishedRef.current) return;
    const { activeQId, segmentStartMs, isHidden } = tickRef.current;
    if (!segmentStartMs) {
      tickRef.current.segmentStartMs = nowMs;
      return;
    }
    const rawDelta = Math.max(0, (nowMs - segmentStartMs) / 1000);
    // Advance immediately so concurrent/rapid flushes can NEVER double-count
    tickRef.current.segmentStartMs = nowMs;

    if (!activeQId || rawDelta <= 0) return;
    // Clamp absurd jumps (e.g., laptop sleeping past the exam deadline)
    const maxBudget = plannedSecRef.current > 0 ? plannedSecRef.current : 60 * 60 * 6;
    const delta = Math.min(rawDelta, maxBudget);

    const prev = responsesRef.current[activeQId] || {
      questionId: activeQId,
      state: "NOT_ANSWERED" as const,
      timeSpentSeconds: 0,
      hiddenTimeSeconds: 0,
      visitCount: 1,
      answerChanges: 0,
    };

    if (isHidden) {
      hiddenTimeRef.current = Number((hiddenTimeRef.current + delta).toFixed(2));
      responsesRef.current = {
        ...responsesRef.current,
        [activeQId]: {
          ...prev,
          hiddenTimeSeconds: Number(((prev.hiddenTimeSeconds || 0) + delta).toFixed(2)),
        },
      };
    } else {
      activeTimeRef.current = Number((activeTimeRef.current + delta).toFixed(2));
      responsesRef.current = {
        ...responsesRef.current,
        [activeQId]: {
          ...prev,
          timeSpentSeconds: Number(((prev.timeSpentSeconds || 0) + delta).toFixed(2)),
        },
      };
      const mov = subjectMovementRef.current;
      if (mov.length > 0) {
        const lastIdx = mov.length - 1;
        const offsetSec = startedAtMsRef.current
          ? Math.max(0, (nowMs - startedAtMsRef.current) / 1000)
          : mov[lastIdx].exitedAtSec + delta;
        mov[lastIdx] = {
          ...mov[lastIdx],
          timeSpentSeconds: Number((mov[lastIdx].timeSpentSeconds + delta).toFixed(2)),
          exitedAtSec: Number(offsetSec.toFixed(1)),
        };
      }
    }
  }, []);

  const syncQuestionToBackend = useCallback(
    (qId: string, useKeepalive = false) => {
      const aId = attemptIdRef.current;
      const resp = responsesRef.current[qId];
      if (!aId || !resp || isFinishedRef.current) return;

      const body = {
        state: resp.state,
        selectedOption: resp.selectedOption ?? null,
        selectedOptions: resp.selectedOptions ?? null,
        numericalInput: resp.numericalInput ?? null,
        timeSpentSeconds: Number((resp.timeSpentSeconds || 0).toFixed(2)),
        hiddenTimeSeconds: Number((resp.hiddenTimeSeconds || 0).toFixed(2)),
        visitCount: resp.visitCount || 0,
        answerChanges: resp.answerChanges || 0,
        firstAnsweredOffsetSec: resp.firstAnsweredOffsetSec ?? null,
        lastAnsweredOffsetSec: resp.lastAnsweredOffsetSec ?? null,
        wasMarkedForReview: Boolean(resp.wasMarkedForReview),
        activeTimeSeconds: Number(activeTimeRef.current.toFixed(2)),
        attemptHiddenTimeSeconds: Number(hiddenTimeRef.current.toFixed(2)),
        subjectMovement: subjectMovementRef.current,
      };

      if (useKeepalive && typeof window !== "undefined") {
        let token: string | null = null;
        try {
          token =
            localStorage.getItem("prepiq_auth_token") ||
            sessionStorage.getItem("prepiq_auth_token");
        } catch {
          token = null;
        }
        fetch(`${BASE_URL.replace(/\/$/, "")}/attempts/${aId}/responses/${qId}`, {
          method: "PUT",
          keepalive: true,
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(body),
        }).catch(() => {});
        return;
      }

      attemptService.saveResponse(aId, qId, body).catch(() => {});
    },
    []
  );

  const handleSubmitTest = useCallback(
    async (
      force = false,
      submissionType: "MANUAL" | "TIMER_EXPIRY" | "VIOLATION_AUTO_SUBMIT" = "MANUAL"
    ) => {
      if (!test || isFinishedRef.current || isSubmittingRef.current) return;
      const aId = attemptIdRef.current;
      if (!aId) return;

      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      setViolationWarning(null);

      // Flush final active/hidden segment once
      flushActiveSegment(Date.now());
      persistLocalSession();

      try {
        const finalAttempt = await attemptService.submitAttempt(aId, {
          force,
          submissionType,
          activeTimeSeconds: Number(activeTimeRef.current.toFixed(2)),
          hiddenTimeSeconds: Number(hiddenTimeRef.current.toFixed(2)),
          subjectMovement: subjectMovementRef.current,
          responses: responsesRef.current,
        });

        isFinishedRef.current = true;
        setIsFinished(true);
        setCompletedAttempt(finalAttempt);
        setIsSubmitModalOpen(false);
        saveTestAttempt(finalAttempt);

        if (typeof window !== "undefined") {
          localStorage.removeItem(storageKey);
        }

        await exitExamFullscreen();

        try {
          confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });
        } catch {
          // ignore animation failure
        }
      } catch (err: any) {
        isSubmittingRef.current = false;
        setSubmitError(
          err?.message || "Could not submit your attempt. Check that the backend server is running and try again."
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [exitExamFullscreen, flushActiveSegment, persistLocalSession, saveTestAttempt, storageKey, test]
  );

  const recordViolation = useCallback(
    (type: ViolationType, label: string) => {
      if (
        !isFullLength ||
        !hasStartedExam ||
        isFinishedRef.current ||
        isSubmittingRef.current ||
        !attemptIdRef.current
      ) {
        return;
      }
      const nowMs = Date.now();
      // Debounce simultaneous blur + visibilitychange + fullscreenchange fired by a single switch
      if (nowMs - lastViolationAtRef.current < VIOLATION_COOLDOWN_MS) return;
      lastViolationAtRef.current = nowMs;

      const nextCount = violationCountRef.current + 1;
      violationCountRef.current = nextCount;
      violationLogRef.current = [
        ...violationLogRef.current,
        { type, label, timestamp: new Date(nowMs).toISOString() },
      ];
      setViolationCount(nextCount);
      persistLocalSession();

      if (nextCount >= MAX_VIOLATIONS) {
        setViolationWarning(null);
        handleSubmitTest(true, "VIOLATION_AUTO_SUBMIT");
      } else {
        setViolationWarning({ count: nextCount, label });
      }
    },
    [handleSubmitTest, hasStartedExam, isFullLength, persistLocalSession]
  );

  // Initialize or resume attempt from server + localStorage (no reset / no double counting on refresh)
  useEffect(() => {
    if (isLoadingTest || !test || !hasStartedExam || initStartedRef.current) return;
    initStartedRef.current = true;

    const init = async () => {
      setIsInitializing(true);
      setInitError(null);

      let savedLocal: PersistedCBTSession | null = null;
      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as PersistedCBTSession;
            if (parsed && parsed.attemptId && parsed.testId === test.id) {
              savedLocal = parsed;
            }
          }
        } catch {
          savedLocal = null;
        }
      }

      // Attempt to resume an existing in-progress attempt
      if (savedLocal) {
        try {
          const serverState = await attemptService.getState(savedLocal.attemptId);
          if (serverState && serverState.isSubmitted) {
            // Already submitted previously; clear stale session and start fresh
            localStorage.removeItem(storageKey);
            savedLocal = null;
          } else if (serverState) {
            const mergedResponses = buildInitialResponses(test);
            test.questions.forEach((q) => {
              const localR = savedLocal!.responses?.[q.id];
              const srvR = serverState.responses?.[q.id];
              const chosen = localR || srvR;
              mergedResponses[q.id] = {
                questionId: q.id,
                state: (localR?.state || srvR?.status || "NOT_VISITED") as QuestionResponse["state"],
                selectedOption: chosen?.selectedOption ?? undefined,
                selectedOptions: chosen?.selectedOptions ?? undefined,
                numericalInput: chosen?.numericalInput ?? undefined,
                timeSpentSeconds: Math.max(
                  Number(localR?.timeSpentSeconds || 0),
                  Number(srvR?.totalTimeSeconds || 0)
                ),
                hiddenTimeSeconds: Math.max(
                  Number(localR?.hiddenTimeSeconds || 0),
                  Number(srvR?.hiddenTimeSeconds || 0)
                ),
                visitCount: Math.max(
                  Number(localR?.visitCount || 0),
                  Number(srvR?.visitCount || 0)
                ),
                answerChanges: Math.max(
                  Number(localR?.answerChanges || 0),
                  Number(srvR?.answerChanges || 0)
                ),
                firstAnsweredOffsetSec:
                  localR?.firstAnsweredOffsetSec ?? srvR?.firstAnsweredOffsetSec ?? undefined,
                lastAnsweredOffsetSec:
                  localR?.lastAnsweredOffsetSec ?? srvR?.lastAnsweredOffsetSec ?? undefined,
                wasMarkedForReview: Boolean(
                  localR?.wasMarkedForReview || srvR?.wasMarkedForReview
                ),
              };
            });

            const resumeIdx = Math.min(
              Math.max(0, savedLocal.currentIndex || 0),
              Math.max(0, test.questions.length - 1)
            );
            const startedMs = new Date(serverState.startedAt).getTime();
            const plannedSec =
              Number(serverState.plannedDurationSeconds) || test.durationMinutes * 60;

            attemptIdRef.current = serverState.attemptId;
            startedAtRef.current = serverState.startedAt;
            startedAtMsRef.current = startedMs;
            plannedSecRef.current = plannedSec;
            currentIndexRef.current = resumeIdx;
            responsesRef.current = mergedResponses;
            lastAnswerKeysRef.current = savedLocal.lastNonEmptyAnswerKeys || {};
            activeTimeRef.current = Math.max(
              Number(savedLocal.activeTimeSeconds || 0),
              Number(serverState.activeTimeSeconds || 0)
            );
            hiddenTimeRef.current = Math.max(
              Number(savedLocal.hiddenTimeSeconds || 0),
              Number(serverState.hiddenTimeSeconds || 0)
            );
            subjectMovementRef.current =
              (savedLocal.subjectMovement?.length || 0) >= (serverState.subjectMovement?.length || 0)
                ? savedLocal.subjectMovement || []
                : serverState.subjectMovement || [];
            visitedSubjectsRef.current = new Set(savedLocal.visitedSubjects || []);
            currentBlockAnsweredQIdsRef.current = new Set(
              savedLocal.currentBlockAnsweredQIds || []
            );
            violationCountRef.current = Number(savedLocal.violationCount || 0);
            violationLogRef.current = savedLocal.violationLog || [];
            setViolationCount(violationCountRef.current);

            const resumedQ = test.questions[resumeIdx];
            if (resumedQ) {
              const r = mergedResponses[resumedQ.id];
              if (r && r.state === "NOT_VISITED") {
                mergedResponses[resumedQ.id] = {
                  ...r,
                  state: "NOT_ANSWERED",
                  visitCount: Math.max(1, r.visitCount || 0),
                };
              }
              tickRef.current = {
                activeQId: resumedQ.id,
                segmentStartMs: Date.now(),
                isHidden: typeof document !== "undefined" ? document.hidden : false,
              };
            }

            const remaining = Math.max(
              0,
              Math.floor((startedMs + plannedSec * 1000 - Date.now()) / 1000)
            );
            setAttemptId(serverState.attemptId);
            setCurrentIndex(resumeIdx);
            setResponses({ ...mergedResponses });
            setTimeLeftSeconds(remaining);
            setIsInitializing(false);

            if (remaining <= 0) {
              handleSubmitTest(true, "TIMER_EXPIRY");
            }
            return;
          }
        } catch {
          // If server state lookup fails (e.g. deleted DB row), start fresh
          localStorage.removeItem(storageKey);
        }
      }

      // Start brand new real backend attempt
      try {
        const started = await attemptService.startAttempt(test.id, {
          isCbtMode: true,
          testSnapshot: {
            title: test.title,
            examId: test.examId,
            testType: test.testType,
            durationMinutes: test.durationMinutes,
            totalMarks: test.totalMarks,
            questions: test.questions,
            subjectIds: test.subjectIds,
            chapterIds: test.chapterIds,
            description: test.description,
            createdAt: test.createdAt,
            isDefaultMock: test.isDefaultMock,
          },
        });

        const initial = buildInitialResponses(test);
        const firstQ = test.questions[0];
        const startMs = new Date(started.startedAt).getTime();
        const plannedSec = Number(started.plannedDurationSeconds) || test.durationMinutes * 60;

        if (firstQ) {
          initial[firstQ.id] = {
            ...initial[firstQ.id],
            state: "NOT_ANSWERED",
            visitCount: 1,
          };
          const subMeta = getSubjectDisplay(firstQ.subjectId);
          subjectMovementRef.current = [
            {
              subjectId: firstQ.subjectId,
              subjectName: subMeta.name,
              color: subMeta.color,
              enteredAtSec: 0,
              exitedAtSec: 0,
              timeSpentSeconds: 0,
              questionsAnsweredCount: 0,
              isRevisit: false,
            },
          ];
          visitedSubjectsRef.current = new Set([firstQ.subjectId]);
        }

        attemptIdRef.current = started.attemptId;
        startedAtRef.current = started.startedAt;
        startedAtMsRef.current = startMs;
        plannedSecRef.current = plannedSec;
        currentIndexRef.current = 0;
        responsesRef.current = initial;
        lastAnswerKeysRef.current = {};
        activeTimeRef.current = 0;
        hiddenTimeRef.current = 0;
        currentBlockAnsweredQIdsRef.current = new Set();

        tickRef.current = {
          activeQId: firstQ?.id || null,
          segmentStartMs: Date.now(),
          isHidden: typeof document !== "undefined" ? document.hidden : false,
        };

        const remaining = Math.max(
          0,
          Math.floor((startMs + plannedSec * 1000 - Date.now()) / 1000)
        );
        setAttemptId(started.attemptId);
        setCurrentIndex(0);
        setResponses({ ...initial });
        setTimeLeftSeconds(remaining);
        persistLocalSession();
        if (firstQ) {
          syncQuestionToBackend(firstQ.id);
        }
      } catch (err: any) {
        setInitError(
          err?.message || "Unable to start the CBT attempt on the backend server. Ensure the API server is running."
        );
      } finally {
        setIsInitializing(false);
      }
    };

    init();
  }, [buildInitialResponses, handleSubmitTest, hasStartedExam, isLoadingTest, persistLocalSession, storageKey, syncQuestionToBackend, test]);

  // Main wall-clock timer + visibilitychange + blur + fullscreenchange + pagehide persistence
  useEffect(() => {
    if (isInitializing || isFinished || !hasStartedExam || !attemptId || !test) return;

    const onVisibilityChange = () => {
      const nowMs = Date.now();
      // Flush using previous hidden state BEFORE flipping it
      flushActiveSegment(nowMs);
      const nowHidden = document.hidden;
      tickRef.current.isHidden = nowHidden;
      setResponses({ ...responsesRef.current });
      persistLocalSession();
      if (tickRef.current.activeQId) {
        syncQuestionToBackend(tickRef.current.activeQId);
      }
      if (nowHidden && isFullLength) {
        recordViolation("TAB_SWITCH", "Tab switch or window minimized detected");
      }
    };

    const onWindowBlur = () => {
      if (!isFullLength) return;
      // Short deferral ensures we don't misfire if focus stays inside document
      window.setTimeout(() => {
        if (!document.hasFocus() && !isFinishedRef.current) {
          recordViolation("FOCUS_LOSS", "Browser window lost focus");
        }
      }, 120);
    };

    const onFullscreenChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (fsActive) {
        hasEnteredFullscreenOnceRef.current = true;
      } else if (isFullLength && hasEnteredFullscreenOnceRef.current && !isFinishedRef.current) {
        recordViolation("FULLSCREEN_EXIT", "Exited fullscreen exam mode");
      }
    };

    const onPageHide = () => {
      flushActiveSegment(Date.now());
      persistLocalSession();
      if (tickRef.current.activeQId) {
        syncQuestionToBackend(tickRef.current.activeQId, true);
      }
    };

    setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);

    const interval = window.setInterval(() => {
      if (isFinishedRef.current) return;
      const nowMs = Date.now();
      flushActiveSegment(nowMs);
      setResponses({ ...responsesRef.current });

      const remaining = Math.max(
        0,
        Math.floor((startedAtMsRef.current + plannedSecRef.current * 1000 - nowMs) / 1000)
      );
      setTimeLeftSeconds(remaining);

      if (remaining <= 0) {
        window.clearInterval(interval);
        handleSubmitTest(true, "TIMER_EXPIRY");
        return;
      }

      if (nowMs - lastSyncMsRef.current >= 5000) {
        lastSyncMsRef.current = nowMs;
        persistLocalSession();
        if (tickRef.current.activeQId) {
          syncQuestionToBackend(tickRef.current.activeQId);
        }
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
    };
  }, [attemptId, flushActiveSegment, handleSubmitTest, hasStartedExam, isFinished, isFullLength, isInitializing, persistLocalSession, recordViolation, syncQuestionToBackend, test]);

  // Question navigation helper (stops previous question's clock before starting target's clock)
  const goToQuestion = useCallback(
    (idx: number) => {
      if (!test || idx < 0 || idx >= test.questions.length || isFinishedRef.current) return;
      if (idx === currentIndexRef.current) return;

      const nowMs = Date.now();
      flushActiveSegment(nowMs);

      const prevQ = test.questions[currentIndexRef.current];
      const targetQ = test.questions[idx];
      if (!targetQ) return;

      // Sync the question we are leaving
      if (prevQ) {
        syncQuestionToBackend(prevQ.id);
      }

      // Subject transition tracking
      if (prevQ && prevQ.subjectId !== targetQ.subjectId) {
        const offsetSec = startedAtMsRef.current
          ? Math.max(0, (nowMs - startedAtMsRef.current) / 1000)
          : 0;
        const mov = subjectMovementRef.current;
        if (mov.length > 0) {
          mov[mov.length - 1] = {
            ...mov[mov.length - 1],
            exitedAtSec: Number(offsetSec.toFixed(1)),
          };
        }
        const isRevisit = visitedSubjectsRef.current.has(targetQ.subjectId);
        const subMeta = getSubjectDisplay(targetQ.subjectId);
        mov.push({
          subjectId: targetQ.subjectId,
          subjectName: subMeta.name,
          color: subMeta.color,
          enteredAtSec: Number(offsetSec.toFixed(1)),
          exitedAtSec: Number(offsetSec.toFixed(1)),
          timeSpentSeconds: 0,
          questionsAnsweredCount: 0,
          isRevisit,
        });
        visitedSubjectsRef.current.add(targetQ.subjectId);
        currentBlockAnsweredQIdsRef.current = new Set();
      }

      // Increment visit count and transition NOT_VISITED -> NOT_ANSWERED
      const prevResp = responsesRef.current[targetQ.id] || {
        questionId: targetQ.id,
        state: "NOT_VISITED" as const,
        timeSpentSeconds: 0,
        hiddenTimeSeconds: 0,
        visitCount: 0,
        answerChanges: 0,
      };
      responsesRef.current = {
        ...responsesRef.current,
        [targetQ.id]: {
          ...prevResp,
          state: prevResp.state === "NOT_VISITED" ? "NOT_ANSWERED" : prevResp.state,
          visitCount: (prevResp.visitCount || 0) + 1,
        },
      };

      // Switch active stopwatch pointer
      currentIndexRef.current = idx;
      tickRef.current.activeQId = targetQ.id;
      tickRef.current.segmentStartMs = nowMs;

      setCurrentIndex(idx);
      setResponses({ ...responsesRef.current });
      persistLocalSession();
      syncQuestionToBackend(targetQ.id);
    },
    [flushActiveSegment, persistLocalSession, syncQuestionToBackend, test]
  );

  const applyAnswerUpdate = useCallback(
    (q: QuestionItem, patch: Partial<QuestionResponse>, forcedState?: QuestionResponse["state"]) => {
      const nowMs = Date.now();
      flushActiveSegment(nowMs);
      const prev = responsesRef.current[q.id] || {
        questionId: q.id,
        state: "NOT_ANSWERED" as const,
        timeSpentSeconds: 0,
        hiddenTimeSeconds: 0,
        visitCount: 1,
        answerChanges: 0,
      };

      const next: QuestionResponse = { ...prev, ...patch };
      const newKey = serializeAnswerKey(q.questionType, next);
      const prevNonEmptyKey = lastAnswerKeysRef.current[q.id] || "";
      const offsetSec = startedAtMsRef.current
        ? Math.max(0, Math.floor((nowMs - startedAtMsRef.current) / 1000))
        : 0;

      if (newKey !== "") {
        if (prevNonEmptyKey !== "" && prevNonEmptyKey !== newKey) {
          next.answerChanges = (prev.answerChanges || 0) + 1;
        }
        lastAnswerKeysRef.current[q.id] = newKey;
        if (next.firstAnsweredOffsetSec === undefined) {
          next.firstAnsweredOffsetSec = offsetSec;
        }
        next.lastAnsweredOffsetSec = offsetSec;

        if (!currentBlockAnsweredQIdsRef.current.has(q.id)) {
          currentBlockAnsweredQIdsRef.current.add(q.id);
          const mov = subjectMovementRef.current;
          if (mov.length > 0) {
            mov[mov.length - 1] = {
              ...mov[mov.length - 1],
              questionsAnsweredCount: (mov[mov.length - 1].questionsAnsweredCount || 0) + 1,
            };
          }
        }
      }

      if (forcedState) {
        next.state = forcedState;
      } else if (newKey !== "") {
        next.state =
          prev.state === "MARKED_FOR_REVIEW" || prev.state === "ANSWERED_AND_MARKED"
            ? "ANSWERED_AND_MARKED"
            : "ANSWERED";
      } else {
        next.state =
          prev.state === "ANSWERED_AND_MARKED" || prev.state === "MARKED_FOR_REVIEW"
            ? "MARKED_FOR_REVIEW"
            : "NOT_ANSWERED";
      }

      if (next.state === "MARKED_FOR_REVIEW" || next.state === "ANSWERED_AND_MARKED") {
        next.wasMarkedForReview = true;
      }

      responsesRef.current = { ...responsesRef.current, [q.id]: next };
      setResponses({ ...responsesRef.current });
      persistLocalSession();
      syncQuestionToBackend(q.id);
    },
    [flushActiveSegment, persistLocalSession, syncQuestionToBackend]
  );

  const currentQuestion: QuestionItem | undefined = test?.questions[currentIndex];
  const currentResponse: QuestionResponse | undefined = currentQuestion
    ? responses[currentQuestion.id]
    : undefined;

  const handleSelectOption = (optIndex: number) => {
    if (!currentQuestion) return;
    if (currentQuestion.questionType === "MULTIPLE_CORRECT") {
      const existing = new Set(currentResponse?.selectedOptions || []);
      if (existing.has(optIndex)) existing.delete(optIndex);
      else existing.add(optIndex);
      applyAnswerUpdate(currentQuestion, {
        selectedOptions: Array.from(existing).sort((a, b) => a - b),
      });
      return;
    }
    applyAnswerUpdate(currentQuestion, { selectedOption: optIndex });
  };

  const handleNumericalInput = (val: string) => {
    if (!currentQuestion) return;
    applyAnswerUpdate(currentQuestion, { numericalInput: val });
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    applyAnswerUpdate(
      currentQuestion,
      { selectedOption: undefined, selectedOptions: undefined, numericalInput: undefined },
      "NOT_ANSWERED"
    );
  };

  const handleMarkForReviewAndNext = () => {
    if (!currentQuestion) return;
    const answered = hasCurrentAnswer(currentQuestion.questionType, responsesRef.current[currentQuestion.id]);
    applyAnswerUpdate(
      currentQuestion,
      { wasMarkedForReview: true },
      answered ? "ANSWERED_AND_MARKED" : "MARKED_FOR_REVIEW"
    );
    if (test && currentIndex < test.questions.length - 1) {
      goToQuestion(currentIndex + 1);
    }
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    const answered = hasCurrentAnswer(currentQuestion.questionType, responsesRef.current[currentQuestion.id]);
    applyAnswerUpdate(currentQuestion, {}, answered ? "ANSWERED" : "NOT_ANSWERED");
    if (test && currentIndex < test.questions.length - 1) {
      goToQuestion(currentIndex + 1);
    }
  };

  // Palette counts
  const paletteSummary = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let notVisited = 0;
    let marked = 0;
    let markedAnswered = 0;

    Object.values(responses).forEach((r) => {
      if (r.state === "ANSWERED") answered++;
      else if (r.state === "NOT_ANSWERED") notAnswered++;
      else if (r.state === "NOT_VISITED") notVisited++;
      else if (r.state === "MARKED_FOR_REVIEW") marked++;
      else if (r.state === "ANSWERED_AND_MARKED") markedAnswered++;
    });

    return { answered, notAnswered, notVisited, marked, markedAnswered };
  }, [responses]);

  const formatTimer = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (isLoadingTest) {
    return (
      <div className="min-h-screen bg-[#251913] text-[#FFFAF5] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-sm font-semibold">Loading examination paper…</p>
        </div>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="min-h-screen bg-[#7D6354] p-8 text-center text-[#FFFAF5]">
        <p>Test not found.</p>
        <Link href="/tests">
          <Button size="sm" className="mt-4">Back to Tests</Button>
        </Link>
      </div>
    );
  }

  // Pre-exam Fullscreen Instructions Gate (required user gesture for browser Fullscreen API)
  if (isFullLength && !hasStartedExam) {
    const scheme = getExamMarking(test.examId);
    return (
      <div className="min-h-screen bg-[#251913] text-[#FFFAF5] p-4 md:p-8 flex items-center justify-center">
        <div className="max-w-xl w-full coffee-shell-panel p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="inline-flex w-12 h-12 rounded-full bg-[rgba(255,212,124,0.14)] border border-[rgba(255,212,124,0.3)] items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-[#FFD47C]" />
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-[#FFFAF5]">
              {hasSavedSession ? "Resume Full-Length CBT" : "Proctored CBT Instructions"}
            </h1>
            <p className="text-xs text-[#E0D3C8]">{test.title}</p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center text-xs tabular-nums">
            <div className="p-3 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
              <span className="text-[11px] text-[#E0D3C8] block">Duration</span>
              <span className="font-semibold text-[#FFFAF5]">{test.durationMinutes} Mins</span>
            </div>
            <div className="p-3 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
              <span className="text-[11px] text-[#E0D3C8] block">Questions</span>
              <span className="font-semibold text-[#FFFAF5]">{test.questions.length} Qs</span>
            </div>
            <div className="p-3 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
              <span className="text-[11px] text-[#E0D3C8] block">Marking</span>
              <span className="font-semibold text-[#C8E89E]">+{scheme.positive} / -{scheme.negative}</span>
            </div>
          </div>

          <div className="p-4 rounded-[16px] bg-[rgba(255,173,160,0.1)] border border-[rgba(255,173,160,0.28)] space-y-2 text-xs text-[#E0D3C8]">
            <div className="flex items-center gap-2 text-[#FFADA0] font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Exam Integrity Rules</span>
            </div>
            <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
              <li>The exam will open in <strong>fullscreen mode</strong> when you begin.</li>
              <li>Switching browser tabs, minimizing, losing window focus, or exiting fullscreen triggers a warning.</li>
              <li>
                Upon the <strong>3rd warning</strong>, your test will be{" "}
                <strong className="text-[#FFADA0]">automatically submitted</strong> immediately.
              </li>
              {hasSavedSession && violationCount > 0 && (
                <li className="text-[#FFD47C] font-medium">
                  Current recorded warnings for this attempt: {violationCount} / {MAX_VIOLATIONS}.
                </li>
              )}
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link href="/tests" className="sm:w-1/3">
              <Button variant="outline" className="w-full text-xs">
                Cancel
              </Button>
            </Link>
            <Button
              onClick={handleEnterExam}
              className="flex-1 text-xs gap-2 bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold"
            >
              <Maximize2 className="w-4 h-4" />
              <span>
                {hasSavedSession
                  ? "Resume Exam in Fullscreen"
                  : "Enter Fullscreen & Start Exam"}
              </span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-[#251913] text-[#FFFAF5] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-sm font-semibold">Preparing CBT examination session…</p>
          <p className="text-xs text-[#E0D3C8]">Syncing attempt state and timer with server.</p>
        </div>
      </div>
    );
  }

  if (initError) {
    return (
      <div className="min-h-screen bg-[#251913] text-[#FFFAF5] flex items-center justify-center p-6">
        <div className="max-w-md w-full coffee-shell-panel p-6 text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-[#FFADA0] mx-auto" />
          <h1 className="text-lg font-semibold">Could Not Start CBT Session</h1>
          <p className="text-xs text-[#E0D3C8]">{initError}</p>
          <div className="flex justify-center gap-2">
            <Button size="sm" onClick={() => window.location.reload()}>Retry</Button>
            <Link href="/tests">
              <Button size="sm" variant="outline">Back to Tests</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // If Test is completed, show Result Summary Screen (no fake rank data)
  if (isFinished && completedAttempt) {
    let positiveEarned = 0;
    let negativeLost = 0;
    Object.values(completedAttempt.responses).forEach((r) => {
      if (r.isCorrect) {
        positiveEarned += r.scoreAwarded || 0;
      } else if (r.scoreAwarded && r.scoreAwarded < 0) {
        negativeLost += Math.abs(r.scoreAwarded);
      }
    });

    return (
      <div className="min-h-screen bg-[#7D6354] text-[#FFFAF5] p-4 md:p-8 flex items-center justify-center">
        <div className="max-w-2xl w-full coffee-shell-panel p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex w-14 h-14 rounded-full coffee-grad-olive text-[#FFFAF5] items-center justify-center mb-1 border border-[rgba(255,240,226,0.22)]">
              <Trophy className="w-7 h-7" />
            </div>
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-[#FFFAF5]">
              CBT Examination Completed!
            </h1>
            <p className="text-xs text-[#E0D3C8]">{test.title}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-[16px] bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] text-center space-y-0.5">
              <span className="text-[11px] text-[#E0D3C8] font-medium">Total Score</span>
              <div className="text-2xl font-semibold text-[#FFD47C] tabular-nums">
                {completedAttempt.totalScore} <span className="text-xs text-[#E0D3C8] font-normal">/ {completedAttempt.maxScore}</span>
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] text-center space-y-0.5">
              <span className="text-[11px] text-[#E0D3C8] font-medium">Submission</span>
              <div className="text-sm font-semibold text-[#ACC8DC] pt-1">
                {completedAttempt.submissionType === "TIMER_EXPIRY"
                  ? "Timer Expired"
                  : completedAttempt.submissionType === "VIOLATION_AUTO_SUBMIT"
                  ? "Auto (3 Warnings)"
                  : "Manual"}
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] text-center space-y-0.5">
              <span className="text-[11px] text-[#E0D3C8] font-medium">Accuracy</span>
              <div className="text-2xl font-semibold text-[#C8E89E] tabular-nums">
                {completedAttempt.accuracyPercentage}%
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] text-center space-y-0.5">
              <span className="text-[11px] text-[#E0D3C8] font-medium">Correct</span>
              <div className="text-2xl font-semibold text-[#FFFAF5] tabular-nums">
                {completedAttempt.correctCount} / {completedAttempt.totalQuestions}
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] text-center space-y-0.5 col-span-2 sm:col-span-1">
              <span className="text-[11px] text-[#E0D3C8] font-medium">Time Taken</span>
              <div className="text-2xl font-semibold text-[#ACC8DC] tabular-nums">
                {Math.max(1, Math.round(completedAttempt.durationSeconds / 60))}m
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-around gap-3 p-3.5 bg-[rgba(255,240,226,0.06)] rounded-[16px] border border-[rgba(255,240,226,0.14)] text-xs tabular-nums">
            <div className="flex items-center gap-1.5 text-[#C8E89E] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{completedAttempt.correctCount} Correct (+{positiveEarned})</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#FFADA0] font-medium">
              <AlertCircle className="w-4 h-4" />
              <span>{completedAttempt.incorrectCount} Incorrect (-{negativeLost})</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#E0D3C8] font-medium">
              <RotateCcw className="w-4 h-4" />
              <span>{completedAttempt.unattemptedCount} Unattempted (0)</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link href={`/history/${completedAttempt.id}`} className="flex-1">
              <Button size="lg" className="w-full text-xs gap-2">
                <span>Review Step-by-Step Solutions</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>

            <Link href="/analytics" className="flex-1">
              <Button size="lg" variant="outline" className="w-full text-xs gap-2">
                <BarChart3 className="w-4 h-4 text-[#FFD47C]" />
                <span>Open Performance Analysis</span>
              </Button>
            </Link>
          </div>

          <div className="text-center">
            <Link href="/tests" className="text-xs text-[#E0D3C8] hover:text-[#FFFAF5] underline">
              Return to Examination Catalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#251913] text-[#FFFAF5] select-none overflow-hidden">
      {/* 1. CBT Header Bar */}
      <header className="h-12 border-b border-[rgba(255,240,226,0.14)] bg-[#1B120E] px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3 truncate">
          <span className="text-xs font-semibold text-[#FFD47C] bg-[rgba(255,212,124,0.14)] px-2.5 py-0.5 rounded-full border border-[rgba(255,212,124,0.28)]">
            {examConfig.abbreviation} CBT
          </span>
          <span className="font-semibold text-xs text-[#E0D3C8] truncate hidden sm:inline">
            {test.title}
          </span>
        </div>

        <div className="flex items-center space-x-2.5">
          {isFullLength && (
            <>
              <div
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold tabular-nums ${
                  violationCount >= 2
                    ? "bg-[rgba(255,173,160,0.2)] border-[rgba(255,173,160,0.5)] text-[#FFADA0] animate-pulse"
                    : violationCount === 1
                    ? "bg-[rgba(255,212,124,0.18)] border-[rgba(255,212,124,0.4)] text-[#FFD47C]"
                    : "bg-[rgba(255,240,226,0.08)] border-[rgba(255,240,226,0.16)] text-[#E0D3C8]"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Warnings: {violationCount}/{MAX_VIOLATIONS}</span>
              </div>

              {!isFullscreen && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={requestExamFullscreen}
                  className="h-7 px-2.5 text-[11px] gap-1"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span className="hidden md:inline">Fullscreen</span>
                </Button>
              )}
            </>
          )}

          <div className="flex items-center space-x-2 bg-[rgba(255,240,226,0.08)] px-3 py-1 rounded-full border border-[rgba(255,240,226,0.18)] tabular-nums">
            <Clock className={`w-4 h-4 ${timeLeftSeconds < 300 ? "text-[#FFADA0] animate-pulse" : "text-[#FFD47C]"}`} />
            <span className={`text-xs font-semibold ${timeLeftSeconds < 300 ? "text-[#FFADA0]" : "text-[#FFD47C]"}`}>
              {formatTimer(timeLeftSeconds)}
            </span>
          </div>

          <Button
            size="sm"
            variant="destructive"
            onClick={() => setIsSubmitModalOpen(true)}
            disabled={isSubmitting}
            className="h-7 px-3 text-xs"
          >
            Submit Test
          </Button>
        </div>
      </header>

      {submitError && (
        <div className="bg-[rgba(255,173,160,0.16)] border-b border-[rgba(255,173,160,0.35)] px-4 py-2 text-xs text-[#FFADA0] flex items-center justify-between">
          <span>{submitError}</span>
          <Button size="sm" variant="outline" className="h-6 text-[11px]" onClick={() => setSubmitError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* 2. Main CBT Workplace */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 flex flex-col justify-between overflow-y-auto p-4 md:p-6 bg-[#251913]">
          <div className="space-y-4 max-w-4xl">
            <div className="flex items-center justify-between pb-3 border-b border-[rgba(255,240,226,0.14)]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#FFFAF5] bg-[rgba(255,240,226,0.1)] px-3 py-1 rounded-full border border-[rgba(255,240,226,0.18)] tabular-nums">
                  Question {currentIndex + 1}
                </span>
                <span className="text-xs text-[#E0D3C8]">
                  {currentQuestion?.questionType.replace("_", " ")}
                </span>
                {currentQuestion?.subjectId && (
                  <span className="text-[11px] bg-[rgba(255,240,226,0.08)] text-[#E0D3C8] border border-[rgba(255,240,226,0.14)] px-2 py-0.5 rounded-full">
                    {getSubjectDisplay(currentQuestion.subjectId).name}
                  </span>
                )}
                {currentQuestion?.year && (
                  <span className="text-[11px] tabular-nums bg-[rgba(255,240,226,0.08)] text-[#E0D3C8] border border-[rgba(255,240,226,0.14)] px-2 py-0.5 rounded-full">
                    {currentQuestion.year}
                  </span>
                )}
              </div>

              {(() => {
                const qMarking = getExamMarking(test?.examId || selectedExamId, currentQuestion?.subjectId);
                return (
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="text-[#C8E89E] font-semibold bg-[rgba(200,232,158,0.14)] px-2.5 py-0.5 rounded-full border border-[rgba(200,232,158,0.3)]">
                      +{qMarking.positive.toFixed(2)}
                    </span>
                    <span className="text-[#FFADA0] font-semibold bg-[rgba(255,173,160,0.14)] px-2.5 py-0.5 rounded-full border border-[rgba(255,173,160,0.3)]">
                      -{qMarking.negative.toFixed(2)}
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="text-sm sm:text-base text-[#FFFAF5] font-medium leading-relaxed py-2">
              {currentQuestion && <MathView content={currentQuestion.statement} />}
            </div>

            {currentQuestion?.options && currentQuestion.options.length > 0 && (
              <div className="space-y-2.5 pt-2">
                {currentQuestion.options.map((opt) => {
                  const isSelected =
                    currentQuestion.questionType === "MULTIPLE_CORRECT"
                      ? Boolean(currentResponse?.selectedOptions?.includes(opt.index))
                      : currentResponse?.selectedOption === opt.index;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(opt.index)}
                      className={`w-full p-3.5 rounded-[16px] border text-left text-xs sm:text-sm transition-all flex items-start gap-3 cursor-pointer ${
                        isSelected
                          ? "border-[#FFD47C] bg-[rgba(255,212,124,0.16)] text-[#FFFAF5] font-medium"
                          : "border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.05)] text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.1)]"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 transition-colors ${
                          isSelected
                            ? "bg-[#FFFAF5] text-[#251913]"
                            : "bg-[rgba(255,240,226,0.12)] text-[#E0D3C8]"
                        }`}
                      >
                        {opt.label}
                      </span>
                      <div className="pt-0.5 min-w-0">
                        <MathView content={opt.text} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {currentQuestion?.questionType === "NUMERICAL" && (
              <div className="p-4 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.16)] rounded-[16px] space-y-2 max-w-sm">
                <label className="text-xs font-medium text-[#E0D3C8] block">
                  Numerical Entry (Section B):
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="Enter numerical answer..."
                  value={currentResponse?.numericalInput || ""}
                  onChange={(e) => handleNumericalInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums min-h-[40px]"
                />
                <span className="text-[11px] text-[#E0D3C8]/80 block">
                  Round to nearest integer or 2 decimal places as per examination instructions.
                </span>
              </div>
            )}
          </div>

          <div className="pt-4 mt-6 border-t border-[rgba(255,240,226,0.14)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={handleMarkForReviewAndNext}
                className="text-xs bg-[rgba(150,45,107,0.22)] hover:bg-[rgba(150,45,107,0.34)] text-[#FFFAF5] border-[rgba(255,240,226,0.2)]"
              >
                Mark for Review & Next
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearResponse}
                className="text-xs text-[#E0D3C8] hover:text-[#FFFAF5]"
              >
                Clear Response
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentIndex === 0}
                onClick={() => goToQuestion(currentIndex - 1)}
                className="text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                <span>Previous</span>
              </Button>

              <Button
                size="sm"
                onClick={handleSaveAndNext}
                className="text-xs bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold"
              >
                <span>Save & Next</span>
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Question Palette Sidebar */}
        <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-[rgba(255,240,226,0.14)] bg-[#1B120E] p-4 flex flex-col justify-between shrink-0 select-none overflow-y-auto max-h-64 lg:max-h-none">
          <div className="space-y-4">
            <div className="flex items-center space-x-2.5 pb-3 border-b border-[rgba(255,240,226,0.14)]">
              <div className="w-8 h-8 rounded-full coffee-grad-amber flex items-center justify-center font-semibold text-xs text-[#FFFAF5] border border-[rgba(255,240,226,0.22)]">
                {(currentUser?.name || "S").slice(0, 2).toUpperCase()}
              </div>
              <div>
                <p className="text-xs font-semibold text-[#FFFAF5] leading-none">{currentUser.name}</p>
                <p className="text-[11px] text-[#E0D3C8] mt-0.5 tabular-nums">Attempt: {attemptId || "—"}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-[#E0D3C8]">
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-[#C8E89E] text-[#251913] flex items-center justify-center font-bold text-[10px] tabular-nums">
                  {paletteSummary.answered}
                </span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-[#FFADA0] text-[#251913] flex items-center justify-center font-bold text-[10px] tabular-nums">
                  {paletteSummary.notAnswered}
                </span>
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded coffee-grad-plum text-[#FFFAF5] flex items-center justify-center font-bold text-[10px] tabular-nums">
                  {paletteSummary.marked}
                </span>
                <span>Marked for Review</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-[rgba(255,240,226,0.12)] text-[#E0D3C8] flex items-center justify-center font-bold text-[10px] tabular-nums">
                  {paletteSummary.notVisited}
                </span>
                <span>Not Visited</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[rgba(255,240,226,0.14)]">
              <span className="text-[11px] font-semibold text-[#E0D3C8] uppercase tracking-wider block">
                Question Palette ({test.questions.length})
              </span>

              <div className="grid grid-cols-5 gap-2 max-h-60 overflow-y-auto pr-1">
                {test.questions.map((q, qIdx) => {
                  const state = responses[q.id]?.state || "NOT_VISITED";
                  const isCurrent = currentIndex === qIdx;

                  let colorClass = "bg-[rgba(255,240,226,0.1)] text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.18)]";
                  if (state === "ANSWERED") {
                    colorClass = "bg-[#C8E89E] text-[#251913] hover:bg-[#b5d98a] font-semibold";
                  } else if (state === "NOT_ANSWERED") {
                    colorClass = "bg-[#FFADA0] text-[#251913] hover:bg-[#f29b8e] font-semibold";
                  } else if (state === "MARKED_FOR_REVIEW") {
                    colorClass = "coffee-grad-plum text-[#FFFAF5] font-semibold";
                  } else if (state === "ANSWERED_AND_MARKED") {
                    colorClass = "coffee-grad-plum text-[#FFFAF5] border-2 border-[#C8E89E] font-semibold";
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToQuestion(qIdx)}
                      className={`h-9 rounded-[10px] text-xs tabular-nums transition-all flex items-center justify-center relative cursor-pointer ${colorClass} ${
                        isCurrent ? "ring-2 ring-[#FFFAF5] ring-offset-2 ring-offset-[#1B120E]" : ""
                      }`}
                    >
                      {qIdx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[rgba(255,240,226,0.14)] mt-3">
            <Button
              variant="destructive"
              onClick={() => setIsSubmitModalOpen(true)}
              disabled={isSubmitting}
              className="w-full text-xs"
            >
              Submit CBT Examination
            </Button>
          </div>
        </aside>
      </div>

      {/* Submission Confirmation Modal */}
      <Dialog open={isSubmitModalOpen} onOpenChange={setIsSubmitModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[17px] font-semibold flex items-center gap-2 pr-6">
              <Send className="w-5 h-5 text-[#FFADA0]" />
              <span>Confirm Test Submission</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <p className="text-[#E0D3C8]">
              Are you sure you want to conclude this computer-based examination? You will not be able to modify your responses after submitting.
            </p>

            <div className="p-3.5 bg-[rgba(255,240,226,0.06)] rounded-[14px] border border-[rgba(255,240,226,0.16)] space-y-2 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#E0D3C8]">Total Questions:</span>
                <span className="text-[#FFFAF5] font-semibold">{test.questions.length}</span>
              </div>
              <div className="flex justify-between text-[#C8E89E]">
                <span>Answered:</span>
                <span className="font-semibold">{paletteSummary.answered + paletteSummary.markedAnswered}</span>
              </div>
              <div className="flex justify-between text-[#FFADA0]">
                <span>Not Answered:</span>
                <span className="font-semibold">{paletteSummary.notAnswered}</span>
              </div>
              <div className="flex justify-between text-[#FFD47C]">
                <span>Marked for Review:</span>
                <span className="font-semibold">{paletteSummary.marked}</span>
              </div>
              <div className="flex justify-between text-[#E0D3C8]">
                <span>Not Visited:</span>
                <span className="font-semibold">{paletteSummary.notVisited}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[rgba(255,240,226,0.14)]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsSubmitModalOpen(false)}
                disabled={isSubmitting}
                className="text-xs"
              >
                Return to Exam
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={isSubmitting}
                onClick={() => handleSubmitTest(false, "MANUAL")}
                className="text-xs"
              >
                {isSubmitting ? "Submitting..." : "Yes, Submit Final Responses"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Proctoring Violation Warning Modal (Strikes 1 & 2) */}
      <Dialog
        open={Boolean(violationWarning)}
        onOpenChange={() => {
          // Intentionally ignore backdrop/Esc dismiss; student must click return button
        }}
      >
        <DialogContent className="max-w-md border-[rgba(255,173,160,0.45)]">
          <DialogHeader>
            <DialogTitle className="text-[17px] font-semibold flex items-center gap-2 text-[#FFADA0] pr-6">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>
                {violationWarning && violationWarning.count >= MAX_VIOLATIONS - 1
                  ? `Final Warning (${violationWarning.count} of ${MAX_VIOLATIONS})`
                  : `Warning ${violationWarning?.count || 1} of ${MAX_VIOLATIONS}`}
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3.5 rounded-[14px] bg-[rgba(255,173,160,0.12)] border border-[rgba(255,173,160,0.3)] text-[#FFFAF5] space-y-1.5">
              <p className="font-semibold">{violationWarning?.label}</p>
              <p className="text-[#E0D3C8] leading-relaxed">
                Leaving fullscreen, switching tabs, or losing window focus is prohibited during a
                full-length CBT examination.
              </p>
            </div>

            <p className="text-[#FFD47C] font-medium">
              {violationWarning && violationWarning.count >= MAX_VIOLATIONS - 1
                ? "One more violation will immediately auto-submit your test."
                : `${MAX_VIOLATIONS - (violationWarning?.count || 1)} violation(s) remaining before automatic submission.`}
            </p>

            <div className="flex justify-end pt-2 border-t border-[rgba(255,240,226,0.14)]">
              <Button
                size="sm"
                onClick={async () => {
                  await requestExamFullscreen();
                  setViolationWarning(null);
                }}
                className="text-xs gap-1.5 bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Return to Fullscreen & Continue</span>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
