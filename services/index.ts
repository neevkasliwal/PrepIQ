import { apiFetch, mockFetch } from "./apiClient";
import {
  UserProfile,
  ExamConfiguration,
  QuestionItem,
  Test,
  TestAttempt,
  UploadedDocument,
  ExamReference,
  Notebook,
  BookmarkItem,
  ChatMessage,
  ExamId,
  LatestAttemptAnalysisResponse
} from "@/types";

import { DEFAULT_DEMO_USER } from "@/mocks/users";
import { EXAM_CONFIGURATIONS } from "@/mocks/examConfigurations";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { SUBJECTS } from "@/mocks/subjects";
import { CHAPTERS } from "@/mocks/chapters";
import { TOPICS } from "@/mocks/topics";
import { MOCK_PYQS } from "@/mocks/pyqs";
import { MOCK_GENERATED_QUESTIONS } from "@/mocks/questions";
import { MOCK_DOCUMENTS } from "@/mocks/documents";
import { MOCK_TESTS } from "@/mocks/tests";
import { MOCK_TEST_ATTEMPTS } from "@/mocks/testAttempts";
import { MOCK_REFERENCES } from "@/mocks/references";
import { MOCK_NOTEBOOKS, MOCK_BOOKMARKS } from "@/mocks/notebooks";
import { INITIAL_CHAT_MESSAGES } from "@/mocks/chatMessages";

// 1. Auth Service
export const authService = {
  getCurrentUser: async (): Promise<UserProfile> => {
    return apiFetch<UserProfile>("/auth/me");
  },
  login: async (email: string, password: string): Promise<{ user: UserProfile; token: string }> => {
    return apiFetch<{ user: UserProfile; token: string }>("/auth/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password }
    });
  },
  register: async (data: {
    name: string;
    email: string;
    password: string;
    targetExamId?: string;
    examYear?: number;
    targetScore?: number;
  }): Promise<{ user: UserProfile; token: string }> => {
    return apiFetch<{ user: UserProfile; token: string }>("/auth/register", {
      method: "POST",
      body: {
        ...data,
        email: data.email.trim().toLowerCase()
      }
    });
  },
  updateProfile: async (updates: Partial<UserProfile>): Promise<UserProfile> => {
    return apiFetch<UserProfile>("/users/me", {
      method: "PATCH",
      body: updates
    });
  },
  verifyPassword: async (email: string, password: string): Promise<{ verified: boolean }> => {
    return apiFetch<{ verified: boolean }>("/auth/verify-password", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password }
    });
  }
};

// 2. Exam Service
export const examService = {
  getExams: async () => {
    return apiFetch("/exams", {
      mockFallback: () => EXAMINATIONS_LIST
    });
  },
  getConfiguration: async (examId: ExamId): Promise<ExamConfiguration> => {
    return apiFetch<ExamConfiguration>(`/exams/${examId}/config`, {
      mockFallback: () => EXAM_CONFIGURATIONS[examId] || EXAM_CONFIGURATIONS["jee-main"]
    });
  },
  getSubjects: async (examId: ExamId) => {
    return apiFetch(`/exams/${examId}/subjects`, {
      mockFallback: () =>
        SUBJECTS.filter((s) => s.examId === examId || (examId === "jee-adv" && s.examId === "jee-main"))
    });
  },
  getChapters: async (subjectId?: string, examId?: ExamId | string) => {
    const params = new URLSearchParams();
    if (subjectId && subjectId !== "ALL") params.append("subjectId", subjectId);
    if (examId && examId !== "ALL") params.append("examId", examId as string);
    const queryString = params.toString() ? `?${params.toString()}` : "";

    return apiFetch(`/chapters${queryString}`, {
      mockFallback: () =>
        CHAPTERS.filter((c) => {
          if (subjectId && subjectId !== "ALL" && c.subjectId !== subjectId) return false;
          if (examId && examId !== "ALL" && c.examId !== examId && !(examId === "jee-adv" && c.examId === "jee-main"))
            return false;
          return true;
        })
    });
  },
  getTopics: async (chapterId?: string) => {
    const query = chapterId && chapterId !== "ALL" ? `?chapterId=${chapterId}` : "";
    return apiFetch(`/topics${query}`, {
      mockFallback: () => (chapterId ? TOPICS.filter((t) => t.chapterId === chapterId) : TOPICS)
    });
  }
};

// 3. PYQ Service
export const pyqService = {
  getQuestions: async (filters?: {
    examId?: ExamId | string;
    year?: number;
    subjectId?: string;
    chapterId?: string;
    difficulty?: string;
    search?: string;
  }): Promise<QuestionItem[]> => {
    const params = new URLSearchParams();
    if (filters?.examId && filters.examId !== "ALL") params.append("examId", filters.examId as string);
    if (filters?.subjectId && filters.subjectId !== "ALL") params.append("subjectId", filters.subjectId);
    if (filters?.chapterId && filters.chapterId !== "ALL") params.append("chapterId", filters.chapterId);
    if (filters?.year) params.append("year", filters.year.toString());
    if (filters?.difficulty && filters.difficulty !== "ALL") params.append("difficulty", filters.difficulty);
    if (filters?.search) params.append("search", filters.search);
    const query = params.toString() ? `?${params.toString()}` : "";

    return apiFetch<QuestionItem[]>(`/pyqs${query}`, {
      mockFallback: () => {
        let list = [...MOCK_PYQS];
        if (filters?.examId && filters.examId !== "ALL") list = list.filter((q) => q.examId === filters.examId);
        if (filters?.year) list = list.filter((q) => q.year === filters.year);
        if (filters?.subjectId && filters.subjectId !== "ALL") list = list.filter((q) => q.subjectId === filters.subjectId);
        if (filters?.chapterId && filters.chapterId !== "ALL") list = list.filter((q) => q.chapterId === filters.chapterId);
        if (filters?.difficulty && filters.difficulty !== "ALL") list = list.filter((q) => q.difficulty === filters.difficulty);
        if (filters?.search) {
          const s = filters.search.toLowerCase();
          list = list.filter((q) => (q.statement + " " + (q.sourceReference || "")).toLowerCase().includes(s));
        }
        return list;
      }
    });
  },
  getQuestionById: async (id: string): Promise<QuestionItem | undefined> => {
    return apiFetch<QuestionItem | undefined>(`/pyqs/${id}`, {
      mockFallback: () => MOCK_PYQS.find((q) => q.id === id)
    });
  }
};

// 4. Question Generation Service
export const questionService = {
  getByExam: async (examId?: string): Promise<QuestionItem[]> => {
    const params = new URLSearchParams();
    if (examId && examId !== "ALL") params.append("examId", examId);
    const query = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<QuestionItem[]>(`/questions${query}`, {
      mockFallback: () => {
        const combined = [...MOCK_PYQS, ...MOCK_GENERATED_QUESTIONS];
        if (!examId || examId === "ALL") return combined;
        return combined.filter((q) => q.examId === examId);
      }
    });
  },
  getByChapter: async (chapterId: string, source?: "pyq" | "ai"): Promise<QuestionItem[]> => {
    const params = new URLSearchParams({ chapterId });
    if (source) params.append("source", source);
    return apiFetch<QuestionItem[]>(`/questions?${params.toString()}`, {
      mockFallback: () => {
        const combined = [...MOCK_PYQS, ...MOCK_GENERATED_QUESTIONS].filter(
          (q) => q.chapterId === chapterId
        );
        if (!source) return combined;
        return combined.filter((q) => (q.source || (q.provenance === "ORIGINAL_PYQ" ? "pyq" : "ai")) === source);
      }
    });
  },
  getQuestions: async (filters?: {
    examId?: string;
    subjectId?: string;
    chapterId?: string;
    source?: "pyq" | "ai";
    sourceType?: string;
    documentId?: string;
  }): Promise<QuestionItem[]> => {
    const params = new URLSearchParams();
    if (filters?.examId && filters.examId !== "ALL") params.append("examId", filters.examId);
    if (filters?.subjectId && filters.subjectId !== "ALL") params.append("subjectId", filters.subjectId);
    if (filters?.chapterId && filters.chapterId !== "ALL") params.append("chapterId", filters.chapterId);
    if (filters?.source) params.append("source", filters.source);
    if (filters?.sourceType && filters.sourceType !== "ALL") params.append("sourceType", filters.sourceType);
    if (filters?.documentId) params.append("documentId", filters.documentId);
    const query = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<QuestionItem[]>(`/questions${query}`);
  },
  generateQuestions: async (config: {
    examId: ExamId;
    subjectId: string;
    chapterId?: string;
    chapterName?: string;
    topicId?: string;
    topicName?: string;
    sourceDocumentId?: string;
    parentPyqId?: string;
    count: number;
    difficulty: string;
    questionSource?: "MATERIAL_BASED" | "AI_GENERATED" | "BOTH";
    questionType?: "SINGLE_CORRECT" | "MULTIPLE_CORRECT";
    generationMode?: string;
  }): Promise<QuestionItem[]> => {
    return apiFetch<QuestionItem[]>("/questions/generate", {
      method: "POST",
      body: config,
    });
  },
  generateVariations: async (questionId: string, count: number = 3): Promise<QuestionItem[]> => {
    return apiFetch<QuestionItem[]>(`/questions/${questionId}/variations`, {
      method: "POST",
      body: { count, variationType: "NUMERICAL_PARAMETER_MUTATION" },
    });
  },
  submitAttempt: async (
    questionId: string,
    payload: { examId: ExamId; selectedOption?: number; selectedOptions?: number[] }
  ): Promise<{
    questionId: string;
    isCorrect: boolean;
    correctOption?: number;
    correctOptions: number[];
    explanation: string[];
  }> => {
    return apiFetch(`/questions/${questionId}/attempt`, {
      method: "POST",
      body: payload,
    });
  },
};

// 5. Document Service (Central Shared Backend Document Library)
export const documentService = {
  getAll: async (examId?: ExamId | string, subjectId?: string): Promise<UploadedDocument[]> => {
    const params = new URLSearchParams();
    if (examId && examId !== "ALL") params.append("examId", examId as string);
    if (subjectId && subjectId !== "ALL") params.append("subjectId", subjectId);
    const query = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<UploadedDocument[]>(`/documents${query}`);
  },
  getById: async (id: string): Promise<UploadedDocument> => {
    return apiFetch<UploadedDocument>(`/documents/${id}`);
  },
  searchChunks: async (docId: string, query: string, limit: number = 8): Promise<any[]> => {
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    return apiFetch<any[]>(`/documents/${docId}/chunks?${params.toString()}`);
  },
  upload: async (file: File, examId: ExamId, subjectId: string): Promise<UploadedDocument> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("examId", examId);
    formData.append("subjectId", subjectId);

    return apiFetch<UploadedDocument>("/documents/upload", {
      method: "POST",
      body: formData,
    });
  },
  delete: async (id: string): Promise<void> => {
    return apiFetch<void>(`/documents/${id}`, {
      method: "DELETE",
    });
  }
};

// 6. Test & CBT Engine Service
export const testService = {
  getTests: async (examId?: ExamId | string): Promise<Test[]> => {
    const query = examId && (examId as string) !== "ALL" ? `?examId=${examId}` : "";
    return apiFetch<Test[]>(`/tests${query}`, {
      mockFallback: () => (examId ? MOCK_TESTS.filter((t) => t.examId === examId) : MOCK_TESTS)
    });
  },
  getTestById: async (testId: string): Promise<Test | undefined> => {
    return apiFetch<Test | undefined>(`/tests/${testId}`, {
      mockFallback: () => MOCK_TESTS.find((t) => t.id === testId)
    });
  },
  createTest: async (data: any): Promise<Test> => {
    return apiFetch<Test>("/tests", {
      method: "POST",
      body: data,
      mockFallback: () => MOCK_TESTS[0]
    });
  }
};

export const attemptService = {
  startAttempt: async (
    testId: string,
    payload?: { isCbtMode?: boolean; testSnapshot?: any }
  ): Promise<{
    attemptId: string;
    testId: string;
    testTitle: string;
    testType: string;
    examId: string;
    isCbtMode: boolean;
    startedAt: string;
    durationMinutes: number;
    plannedDurationSeconds: number;
    totalQuestions: number;
    markingScheme: any;
  }> => {
    return apiFetch(`/tests/${testId}/start`, {
      method: "POST",
      body: payload || { isCbtMode: true },
    });
  },
  getState: async (attemptId: string): Promise<any> => {
    return apiFetch<any>(`/attempts/${attemptId}/state`);
  },
  getQuestions: async (attemptId: string): Promise<any[]> => {
    return apiFetch<any[]>(`/attempts/${attemptId}/questions`, {
      mockFallback: () => MOCK_TESTS[0].questions
    });
  },
  saveResponse: async (attemptId: string, questionId: string, data: any): Promise<void> => {
    return apiFetch<void>(`/attempts/${attemptId}/responses/${questionId}`, {
      method: "PUT",
      body: data,
    });
  },
  submitAttempt: async (attemptId: string, data?: any): Promise<TestAttempt> => {
    return apiFetch<TestAttempt>(`/attempts/${attemptId}/submit`, {
      method: "POST",
      body: data || { force: true, submissionType: "MANUAL" },
    });
  },
  getAttempts: async (): Promise<TestAttempt[]> => {
    return apiFetch<TestAttempt[]>("/attempts", {
      mockFallback: () => MOCK_TEST_ATTEMPTS
    });
  },
  getAttemptById: async (id: string): Promise<TestAttempt | undefined> => {
    return apiFetch<TestAttempt | undefined>(`/attempts/${id}/result`, {
      mockFallback: () => MOCK_TEST_ATTEMPTS.find((a) => a.id === id)
    });
  },
  getReview: async (id: string): Promise<any> => {
    return apiFetch<any>(`/attempts/${id}/review`, {
      mockFallback: () => ({
        attempt: MOCK_TEST_ATTEMPTS.find((a) => a.id === id) || MOCK_TEST_ATTEMPTS[0],
        questions: MOCK_TESTS[0].questions
      })
    });
  }
};

// 7. Analytics Service
export const analyticsService = {
  getLatestQualifyingAttempt: async (): Promise<LatestAttemptAnalysisResponse> => {
    return apiFetch<LatestAttemptAnalysisResponse>("/analytics/latest-attempt");
  },
  getOverview: async () => {
    return apiFetch("/analytics/overview", {
      mockFallback: () => ({
        testsAttemptedCount: 2,
        overallAccuracy: 66.7,
        totalScoreEarned: 194.0,
        totalMaxScore: 300.0,
        averagePercentage: 64.7
      })
    });
  },
  getWeakAreas: async () => {
    return apiFetch("/analytics/weak-areas", {
      mockFallback: () => [
        {
          id: "chap-lom",
          name: "Laws of Motion & Friction Dynamics",
          subject: "Physics",
          subjectColor: "text-blue-500",
          accuracy: 66.7,
          totalAttempts: 3,
          correctCount: 2,
          incorrectCount: 1,
          errorPattern: "Calculated normal force without verifying whether inclination angle exceeded the angle of repose.",
          targetSubjectId: "sub-phy",
          keyConcept: "Static friction threshold & Angle of Repose",
          suggestedActionText: "Practice 5 Curated Friction Drills"
        }
      ]
    });
  }
};

// 8. AI Mentor Service
export const mentorService = {
  getMessages: async (): Promise<ChatMessage[]> => {
    return apiFetch<ChatMessage[]>("/chat/messages", {
      mockFallback: () => INITIAL_CHAT_MESSAGES
    });
  },
  sendMessage: async (content: string): Promise<ChatMessage> => {
    return apiFetch<ChatMessage>("/chat/messages", {
      method: "POST",
      body: { content }
    });
  },
  clearChat: async (): Promise<void> => {
    return apiFetch<void>("/chat/messages", {
      method: "DELETE",
      mockFallback: () => {}
    });
  }
};

// 9. Bookmarks & Notebooks Service
export const bookmarkService = {
  getBookmarks: async (notebookId?: string): Promise<BookmarkItem[]> => {
    const query = notebookId && notebookId !== "ALL" ? `?notebookId=${notebookId}` : "";
    return apiFetch<BookmarkItem[]>(`/bookmarks${query}`, {
      mockFallback: () => MOCK_BOOKMARKS
    });
  },
  addBookmark: async (questionId: string, notebookId: string, notes?: string): Promise<BookmarkItem> => {
    return apiFetch<BookmarkItem>("/bookmarks", {
      method: "POST",
      body: { questionId, notebookId, notes },
      mockFallback: () => ({
        id: `bm-${Date.now()}`,
        questionId,
        question: MOCK_PYQS.find((q) => q.id === questionId) || MOCK_PYQS[0],
        notebookId,
        savedAt: new Date().toISOString(),
        notes
      })
    });
  },
  removeBookmark: async (id: string): Promise<void> => {
    return apiFetch<void>(`/bookmarks/${id}`, {
      method: "DELETE",
      mockFallback: () => {}
    });
  },
  getNotebooks: async (): Promise<Notebook[]> => {
    return apiFetch<Notebook[]>("/notebooks", {
      mockFallback: () => MOCK_NOTEBOOKS
    });
  },
  createNotebook: async (title: string, description: string, color: string): Promise<Notebook> => {
    return apiFetch<Notebook>("/notebooks", {
      method: "POST",
      body: { title, description, color },
      mockFallback: () => ({
        id: `nb-${Date.now()}`,
        title,
        description,
        color,
        itemCount: 0,
        createdAt: new Date().toISOString()
      })
    });
  }
};

// 10. References Service
export const referenceService = {
  getAll: async (examId?: ExamId | string): Promise<ExamReference[]> => {
    const query = examId && (examId as string) !== "ALL" ? `?examId=${examId}` : "";
    return apiFetch<ExamReference[]>(`/references${query}`, {
      mockFallback: () =>
        examId && (examId as string) !== "ALL" ? MOCK_REFERENCES.filter((r) => r.examId === examId) : MOCK_REFERENCES
    });
  }
};
