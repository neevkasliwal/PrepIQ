"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  UserProfile,
  ExamId,
  UploadedDocument,
  QuestionItem,
  Test,
  TestAttempt,
  Notebook,
  BookmarkItem,
  ChatMessage,
  QuestionResponse,
  ExamConfiguration
} from "@/types";

import { DEFAULT_DEMO_USER } from "@/mocks/users";
import { EXAM_CONFIGURATIONS } from "@/mocks/examConfigurations";
import { MOCK_DOCUMENTS } from "@/mocks/documents";
import { MOCK_PYQS } from "@/mocks/pyqs";
import { MOCK_GENERATED_QUESTIONS } from "@/mocks/questions";
import { MOCK_TESTS } from "@/mocks/tests";
import { MOCK_TEST_ATTEMPTS } from "@/mocks/testAttempts";
import { MOCK_NOTEBOOKS, MOCK_BOOKMARKS } from "@/mocks/notebooks";
import { INITIAL_CHAT_MESSAGES, CONTEXTUAL_RESPONSES } from "@/mocks/chatMessages";
import { mentorService } from "@/services";

export interface WeakAreaQuestion {
  id: string;
  questionId: string;
  question: QuestionItem;
  studentAnswer?: string;
  correctAnswer?: string;
  sourceTitle?: string;
  attemptId?: string;
  recordedAt: string;
}

interface AppState {
  // Demo Mode
  isDemoMode: boolean;
  theme: "light" | "dark";
  setTheme: (theme: "light" | "dark") => void;

  // Auth & User Context
  isAuthenticated: boolean;
  currentUser: UserProfile;
  selectedExamId: ExamId;
  setUser: (user: Partial<UserProfile>) => void;
  setAuthenticated: (authenticated: boolean) => void;
  loginSuccess: (user: UserProfile, token: string, persistToken?: boolean) => void;
  logout: () => void;
  setSelectedExam: (examId: ExamId) => void;

  // Documents
  documents: UploadedDocument[];
  addDocument: (doc: UploadedDocument) => void;
  setDocuments: (docs: UploadedDocument[]) => void;
  updateDocumentStatus: (id: string, status: UploadedDocument["status"], progress?: number) => void;
  deleteDocument: (id: string) => void;

  // Questions & PYQs
  pyqs: QuestionItem[];
  generatedQuestions: QuestionItem[];
  toggleQuestionBookmark: (questionOrId: string | QuestionItem, notebookId?: string, notes?: string) => void;
  addGeneratedQuestion: (question: QuestionItem) => void;

  // Weak Areas (Incorrect Questions Tracking)
  wrongQuestions: WeakAreaQuestion[];
  resolvedWrongIds: string[];
  recordWrongQuestion: (entry: Omit<WeakAreaQuestion, "id" | "recordedAt">) => void;
  removeWrongQuestion: (questionId: string) => void;

  // Tests & Attempts
  tests: Test[];
  testAttempts: TestAttempt[];
  addTest: (test: Test) => void;
  saveTestAttempt: (attempt: TestAttempt) => void;

  // Bookmarks & Notebooks
  notebooks: Notebook[];
  bookmarks: BookmarkItem[];
  addBookmark: (question: QuestionItem, notebookId: string, notes?: string) => void;
  removeBookmark: (bookmarkId: string) => void;
  createNotebook: (title: string, description: string, color: string) => void;

  // AI Mentor
  chatMessages: ChatMessage[];
  isChatTyping: boolean;
  sendChatMessage: (content: string) => void;
  clearChat: () => void;

  // System Demo Reset
  resetDemoData: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      isDemoMode: true,
      theme: "light",
      setTheme: (theme) => set({ theme }),

      isAuthenticated: false,
      currentUser: DEFAULT_DEMO_USER,
      selectedExamId: "jee-main",

      setUser: (updates) =>
        set((state) => ({
          currentUser: { ...state.currentUser, ...updates },
        })),

      setAuthenticated: (authenticated) => set({ isAuthenticated: authenticated }),

      loginSuccess: (user, token, persistToken = true) => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("prepiq_auth_token");
          sessionStorage.removeItem("prepiq_auth_token");
          if (token) {
            if (persistToken) {
              localStorage.setItem("prepiq_auth_token", token);
            } else {
              sessionStorage.setItem("prepiq_auth_token", token);
            }
          }
        }
        set({
          isAuthenticated: true,
          currentUser: user,
          selectedExamId: (user.targetExamId as ExamId) || "jee-main",
        });
      },

      logout: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("prepiq_auth_token");
          sessionStorage.removeItem("prepiq_auth_token");
        }
        set({
          isAuthenticated: false,
          currentUser: DEFAULT_DEMO_USER,
        });
      },

      setSelectedExam: (examId) =>
        set((state) => ({
          selectedExamId: examId,
          currentUser: { ...state.currentUser, targetExamId: examId },
        })),

      documents: MOCK_DOCUMENTS,
      addDocument: (doc) =>
        set((state) => ({
          documents: [doc, ...state.documents.filter((d) => d.id !== doc.id)],
        })),
      setDocuments: (docs) => set({ documents: docs }),

      updateDocumentStatus: (id, status, progress = 100) =>
        set((state) => ({
          documents: state.documents.map((d) =>
            d.id === id ? { ...d, status, processingProgress: progress } : d
          ),
        })),

      deleteDocument: (id) =>
        set((state) => ({
          documents: state.documents.filter((d) => d.id !== id),
        })),

      pyqs: MOCK_PYQS,
      generatedQuestions: MOCK_GENERATED_QUESTIONS,
      wrongQuestions: [],
      resolvedWrongIds: [],

      toggleQuestionBookmark: (questionOrId, notebookId, notes) => {
        const state = get();
        const targetId = typeof questionOrId === "string" ? questionOrId : questionOrId.id;
        const existing = state.bookmarks.find((b) => b.questionId === targetId);
        if (existing) {
          state.removeBookmark(existing.id);
        } else {
          const resolvedQuestion =
            (typeof questionOrId !== "string" ? questionOrId : undefined) ||
            state.pyqs.find((item) => item.id === targetId) ||
            state.generatedQuestions.find((item) => item.id === targetId) ||
            state.tests.flatMap((t) => t.questions).find((item) => item.id === targetId) ||
            state.wrongQuestions.find((w) => w.questionId === targetId)?.question;

          if (resolvedQuestion) {
            let targetNotebookId = notebookId;
            if (!targetNotebookId) {
              const sub = (resolvedQuestion.subjectId || "").toLowerCase();
              if (sub.includes("chem")) {
                targetNotebookId = state.notebooks.find((n) => n.id === "nb-chem-organic")?.id;
              } else if (sub.includes("math")) {
                targetNotebookId = state.notebooks.find((n) => n.id === "nb-math-hard")?.id;
              } else if (sub.includes("phy")) {
                targetNotebookId = state.notebooks.find((n) => n.id === "nb-phy-pyqs")?.id;
              }
              targetNotebookId = targetNotebookId || state.notebooks[0]?.id || "nb-phy-pyqs";
            }
            state.addBookmark(resolvedQuestion, targetNotebookId, notes);
          }
        }
      },

      addGeneratedQuestion: (question) =>
        set((state) => ({
          generatedQuestions: [question, ...state.generatedQuestions],
        })),

      recordWrongQuestion: (entry) =>
        set((state) => {
          const item: WeakAreaQuestion = {
            ...entry,
            id: `wrong-${entry.questionId}`,
            recordedAt: new Date().toISOString(),
          };
          return {
            wrongQuestions: [
              item,
              ...state.wrongQuestions.filter((w) => w.questionId !== entry.questionId),
            ],
            resolvedWrongIds: state.resolvedWrongIds.filter((id) => id !== entry.questionId),
          };
        }),

      removeWrongQuestion: (questionId) =>
        set((state) => ({
          wrongQuestions: state.wrongQuestions.filter((w) => w.questionId !== questionId),
          resolvedWrongIds: state.resolvedWrongIds.includes(questionId)
            ? state.resolvedWrongIds
            : [...state.resolvedWrongIds, questionId],
        })),

      tests: MOCK_TESTS,
      testAttempts: MOCK_TEST_ATTEMPTS,

      addTest: (test) =>
        set((state) => ({
          tests: [test, ...state.tests],
        })),

      saveTestAttempt: (attempt) =>
        set((state) => {
          const relatedTest = state.tests.find((t) => t.id === attempt.testId);
          const questionPool = [
            ...(relatedTest?.questions || []),
            ...state.pyqs,
            ...state.generatedQuestions,
          ];
          const newlyWrong: WeakAreaQuestion[] = [];
          const newWrongIds = new Set<string>();

          Object.entries(attempt.responses || {}).forEach(([qId, resp]) => {
            if (resp.isCorrect === false) {
              const q = questionPool.find((item) => item.id === qId);
              if (q) {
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

                newWrongIds.add(q.id);
                newlyWrong.push({
                  id: `wrong-${q.id}`,
                  questionId: q.id,
                  question: q,
                  studentAnswer,
                  correctAnswer,
                  sourceTitle: attempt.testTitle,
                  attemptId: attempt.id,
                  recordedAt: attempt.submittedAt || new Date().toISOString(),
                });
              }
            }
          });

          return {
            testAttempts: [attempt, ...state.testAttempts],
            wrongQuestions: [
              ...newlyWrong,
              ...state.wrongQuestions.filter((w) => !newWrongIds.has(w.questionId)),
            ],
            resolvedWrongIds: state.resolvedWrongIds.filter((id) => !newWrongIds.has(id)),
            currentUser: {
              ...state.currentUser,
              dailyCompletedQuestions:
                state.currentUser.dailyCompletedQuestions + attempt.attemptedCount,
            },
          };
        }),

      notebooks: MOCK_NOTEBOOKS,
      bookmarks: MOCK_BOOKMARKS,

      addBookmark: (question, notebookId, notes) =>
        set((state) => {
          if (state.bookmarks.some((b) => b.questionId === question.id)) {
            return state;
          }
          const newBookmark: BookmarkItem = {
            id: `bm-${Date.now()}`,
            questionId: question.id,
            question: { ...question, bookmarked: true },
            notebookId,
            savedAt: new Date().toISOString(),
            notes,
          };
          const updatedNotebooks = state.notebooks.map((nb) =>
            nb.id === notebookId ? { ...nb, itemCount: nb.itemCount + 1 } : nb
          );
          const updatedPyqs = state.pyqs.map((q) =>
            q.id === question.id ? { ...q, bookmarked: true } : q
          );
          return {
            bookmarks: [newBookmark, ...state.bookmarks],
            notebooks: updatedNotebooks,
            pyqs: updatedPyqs,
          };
        }),

      removeBookmark: (bookmarkId) =>
        set((state) => {
          const target = state.bookmarks.find((b) => b.id === bookmarkId);
          if (!target) return state;

          const updatedNotebooks = state.notebooks.map((nb) =>
            nb.id === target.notebookId ? { ...nb, itemCount: Math.max(0, nb.itemCount - 1) } : nb
          );
          const updatedPyqs = state.pyqs.map((q) =>
            q.id === target.questionId ? { ...q, bookmarked: false } : q
          );

          return {
            bookmarks: state.bookmarks.filter((b) => b.id !== bookmarkId),
            notebooks: updatedNotebooks,
            pyqs: updatedPyqs,
          };
        }),

      createNotebook: (title, description, color) =>
        set((state) => ({
          notebooks: [
            ...state.notebooks,
            {
              id: `nb-${Date.now()}`,
              title,
              description,
              color,
              itemCount: 0,
              createdAt: new Date().toISOString(),
            },
          ],
        })),

      chatMessages: INITIAL_CHAT_MESSAGES,
      isChatTyping: false,

      sendChatMessage: async (content) => {
        const userMsg: ChatMessage = {
          id: `msg-${Date.now()}`,
          sender: "user",
          content,
          timestamp: "Just now",
        };

        set((state) => ({
          chatMessages: [...state.chatMessages, userMsg],
          isChatTyping: true,
        }));

        try {
          const reply = await mentorService.sendMessage(content);
          set((state) => ({
            chatMessages: [...state.chatMessages, reply],
            isChatTyping: false,
          }));
        } catch {
          // Resilient fallback simulation if offline
          setTimeout(() => {
            const lower = content.toLowerCase();
            let matchKey = Object.keys(CONTEXTUAL_RESPONSES).find((key) =>
              lower.includes(key.toLowerCase())
            );

            let replyContent = "";
            let actions: { label: string; route: string }[] | undefined = undefined;

            if (matchKey && CONTEXTUAL_RESPONSES[matchKey]) {
              replyContent = CONTEXTUAL_RESPONSES[matchKey].content;
              actions = CONTEXTUAL_RESPONSES[matchKey].actions;
            } else if (/^(hi|his|hii|hello|hey|namaste)\b/i.test(content.trim())) {
              replyContent = `Hi ${get().currentUser.name.split(" ")[0]}! Tell me which topic, formula, or test analysis you'd like help with today.`;
              actions = [
                { label: "Practice Studio", route: "/pyqs?mode=generate" },
                { label: "Mock Tests", route: "/tests" }
              ];
            } else if (lower.includes("weak") || lower.includes("improve") || lower.includes("mistake")) {
              replyContent = CONTEXTUAL_RESPONSES["find my weakest chapters"].content;
              actions = CONTEXTUAL_RESPONSES["find my weakest chapters"].actions;
            } else if (lower.includes("test") || lower.includes("score") || lower.includes("result")) {
              replyContent = CONTEXTUAL_RESPONSES["analyse my last three tests"].content;
              actions = CONTEXTUAL_RESPONSES["analyse my last three tests"].actions;
            } else {
              replyContent = `I couldn't reach the mentor backend right now, ${get().currentUser.name.split(" ")[0]}. Make sure the API server is running, or share which subject/chapter ("Physics", "Matrices", "Friction", "Study plan") you want to work on!`;
              actions = [
                { label: "Explore PYQs", route: "/pyqs" },
                { label: "Attempt CBT Mock", route: "/tests" }
              ];
            }

            const botMsg: ChatMessage = {
              id: `msg-${Date.now() + 1}`,
              sender: "assistant",
              content: replyContent,
              timestamp: "Just now",
              suggestedActions: actions,
            };

            set((state) => ({
              chatMessages: [...state.chatMessages, botMsg],
              isChatTyping: false,
            }));
          }, 400);
        }
      },

      clearChat: () => {
        mentorService.clearChat().catch(() => {});
        set({
          chatMessages: INITIAL_CHAT_MESSAGES,
        });
      },

      resetDemoData: () => {
        set({
          currentUser: DEFAULT_DEMO_USER,
          selectedExamId: "jee-main",
          documents: MOCK_DOCUMENTS,
          pyqs: MOCK_PYQS,
          generatedQuestions: MOCK_GENERATED_QUESTIONS,
          tests: MOCK_TESTS,
          testAttempts: MOCK_TEST_ATTEMPTS,
          notebooks: MOCK_NOTEBOOKS,
          bookmarks: MOCK_BOOKMARKS,
          wrongQuestions: [],
          resolvedWrongIds: [],
          chatMessages: INITIAL_CHAT_MESSAGES,
          isChatTyping: false,
        });
      },
    }),
    {
      name: "prepiq_storage_v1",
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        currentUser: state.currentUser,
        selectedExamId: state.selectedExamId,
        documents: state.documents,
        testAttempts: state.testAttempts,
        tests: state.tests,
        bookmarks: state.bookmarks,
        notebooks: state.notebooks,
        wrongQuestions: state.wrongQuestions,
        resolvedWrongIds: state.resolvedWrongIds,
        theme: state.theme,
      }),
    }
  )
);

