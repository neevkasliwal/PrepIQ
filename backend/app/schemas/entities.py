from typing import List, Optional, Dict, Any, Union, Literal
from pydantic import BaseModel, Field

# ----------------- User & Auth -----------------

class UserProfileSchema(BaseModel):
    id: str
    name: str
    email: str
    avatarUrl: str = ""
    targetExamId: str = "jee-main"
    examYear: int = 2025
    targetScore: int = 260
    preparationStage: str = "Advanced"
    selectedSubjects: List[str] = Field(default_factory=lambda: ["sub-phy", "sub-chem", "sub-math"])
    joinedDate: str = "2025-01-15"
    dailyGoalQuestions: int = 25
    dailyCompletedQuestions: int = 0

class UserRegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    targetExamId: str = "jee-main"
    examYear: int = 2025
    targetScore: int = 260

class UserLoginRequest(BaseModel):
    email: str
    password: str

class VerifyPasswordRequest(BaseModel):
    email: str
    password: str

class VerifyPasswordResponse(BaseModel):
    verified: bool

class AuthResponse(BaseModel):
    user: UserProfileSchema
    token: str

class AuthActivitySchema(BaseModel):
    id: str
    eventType: str
    status: str
    userId: Optional[str] = None
    name: str = ""
    email: str
    targetExamId: str = ""
    timestamp: str

class UserUpdateRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    targetExamId: Optional[str] = None
    examYear: Optional[int] = None
    targetScore: Optional[int] = None
    preparationStage: Optional[str] = None
    dailyGoalQuestions: Optional[int] = None
    dailyCompletedQuestions: Optional[int] = None

# ----------------- Exam & Structure -----------------

class MarkingRuleSchema(BaseModel):
    positive: float
    negative: float
    partial: Optional[bool] = False
    decimalPlaces: Optional[int] = None

class SectionConfigSchema(BaseModel):
    id: str
    name: str
    questionType: str
    totalQuestions: int
    requiredQuestions: Optional[int] = None
    marking: MarkingRuleSchema

class SubjectConfigSchema(BaseModel):
    id: str
    name: str
    code: str
    color: str
    sections: List[SectionConfigSchema]

class ExamConfigurationSchema(BaseModel):
    id: str
    name: str
    abbreviation: str
    currentYear: int
    conductingAuthority: str
    durationMinutes: int
    totalMarks: int
    totalQuestions: int
    subjects: List[SubjectConfigSchema]
    instructions: List[str]
    allowsSectionSwitching: bool = True
    numericalTolerance: Optional[float] = 0.05
    isVerifiedPattern: bool = True
    availableYears: List[int] = Field(default_factory=list)

class SubjectSchema(BaseModel):
    id: str
    examId: str
    name: str
    slug: str
    color: str
    iconName: str

class ChapterSchema(BaseModel):
    id: str
    subjectId: str
    examId: str
    name: str
    order: int
    totalPYQs: int
    averageWeightagePercent: float

class TopicSchema(BaseModel):
    id: str
    chapterId: str
    name: str
    importance: str = "HIGH"

# ----------------- Questions & PYQ -----------------

class QuestionOptionSchema(BaseModel):
    id: str
    index: int
    label: str
    text: str
    textLatex: Optional[str] = None
    isCorrect: Optional[bool] = None

class QuestionItemSchema(BaseModel):
    id: str
    examId: str
    subjectId: str
    chapterId: str
    topicId: Optional[str] = None
    questionType: str = "SINGLE_CORRECT"
    difficulty: str = "MEDIUM"
    statement: str
    statementLatex: Optional[str] = None
    options: Optional[List[QuestionOptionSchema]] = None
    correctOption: Optional[int] = None
    correctOptions: Optional[List[int]] = None
    numericalAnswer: Optional[Union[float, str]] = None
    numericalRange: Optional[List[float]] = None
    stepByStepSolution: List[str] = Field(default_factory=list)
    explanationLatex: Optional[str] = None
    provenance: str = "ORIGINAL_PYQ"
    source: Literal["pyq", "ai"] = "pyq"
    sourceUrl: Optional[str] = None
    parentPyqId: Optional[str] = None
    sourceDocumentId: Optional[str] = None
    sourcePage: Optional[int] = None
    year: Optional[int] = None
    sessionOrShift: Optional[str] = None
    sourcePaperName: Optional[str] = None
    sourceReference: Optional[str] = None
    answerKeyReference: Optional[str] = None
    verificationStatus: str = "VERIFIED"
    sourceType: Optional[str] = None  # MATERIAL_EXTRACTED | MATERIAL_ADAPTED | AI_GENERATED | OFFICIAL_PYQ
    canonicalSubjectId: Optional[str] = None
    chapterName: Optional[str] = None
    topicName: Optional[str] = None
    sourceChunkId: Optional[str] = None
    bookmarked: Optional[bool] = False
    isDemonstrationSample: Optional[bool] = False

# Protected question model for active exam taking (without answer keys)
class ProtectedQuestionSchema(BaseModel):
    id: str
    examId: str
    subjectId: str
    chapterId: str
    topicId: Optional[str] = None
    questionType: str
    difficulty: str
    statement: str
    statementLatex: Optional[str] = None
    options: Optional[List[QuestionOptionSchema]] = None

class QuestionGenerateRequest(BaseModel):
    examId: str = "jee-main"
    subjectId: str = "sub-phy"
    chapterId: Optional[str] = None
    chapterName: Optional[str] = None
    topicId: Optional[str] = None
    topicName: Optional[str] = None
    difficulty: str = "MEDIUM"
    questionSource: str = "BOTH"  # "MATERIAL_BASED" | "AI_GENERATED" | "BOTH"
    questionType: str = "SINGLE_CORRECT"  # "SINGLE_CORRECT" | "MULTIPLE_CORRECT"
    count: int = 5
    sourceDocumentId: Optional[str] = None
    parentPyqId: Optional[str] = None
    generationMode: str = "DOCUMENT_RAG"

class QuestionAttemptSubmitRequest(BaseModel):
    examId: str
    selectedOption: Optional[int] = None
    selectedOptions: Optional[List[int]] = None

class QuestionAttemptResultSchema(BaseModel):
    questionId: str
    isCorrect: bool
    correctOption: Optional[int] = None
    correctOptions: List[int] = Field(default_factory=list)
    explanation: List[str] = Field(default_factory=list)

class QuestionVariationRequest(BaseModel):
    count: int = 3
    variationType: str = "NUMERICAL_PARAMETER_MUTATION"

# ----------------- Tests & CBT -----------------

class TestSchema(BaseModel):
    id: str
    title: str
    examId: str
    testType: str = "FULL_LENGTH"
    durationMinutes: int
    totalMarks: int
    questions: List[QuestionItemSchema]
    subjectIds: List[str]
    chapterIds: Optional[List[str]] = None
    description: str = ""
    createdAt: str
    isDefaultMock: Optional[bool] = False

class TestCreateRequest(BaseModel):
    title: str
    examId: str
    testType: str = "CUSTOM_PRACTICE"
    durationMinutes: int = 60
    totalMarks: int = 100
    subjectIds: List[str] = Field(default_factory=list)
    chapterIds: List[str] = Field(default_factory=list)
    questionCount: int = 25
    difficulty: str = "MEDIUM"
    includePYQs: bool = True
    includeGenerated: bool = True

class QuestionResponseSchema(BaseModel):
    questionId: str
    state: str = "NOT_VISITED"
    selectedOption: Optional[int] = None
    selectedOptions: Optional[List[int]] = None
    numericalInput: Optional[str] = None
    timeSpentSeconds: float = 0
    hiddenTimeSeconds: Optional[float] = None
    visitCount: Optional[int] = None
    answerChanges: Optional[int] = None
    firstAnsweredOffsetSec: Optional[int] = None
    lastAnsweredOffsetSec: Optional[int] = None
    wasMarkedForReview: Optional[bool] = None
    isCorrect: Optional[bool] = None
    scoreAwarded: Optional[float] = None

class SubjectMovementEntrySchema(BaseModel):
    subjectId: str
    subjectName: str
    color: Optional[str] = None
    enteredAtSec: float = 0
    exitedAtSec: float = 0
    timeSpentSeconds: float = 0
    questionsAnsweredCount: int = 0
    isRevisit: bool = False

class StartAttemptRequest(BaseModel):
    isCbtMode: bool = True
    testSnapshot: Optional[Dict[str, Any]] = None

class SaveResponseRequest(BaseModel):
    state: str
    selectedOption: Optional[int] = None
    selectedOptions: Optional[List[int]] = None
    numericalInput: Optional[str] = None
    timeSpentSeconds: float = 0
    hiddenTimeSeconds: Optional[float] = None
    visitCount: Optional[int] = None
    answerChanges: Optional[int] = None
    firstAnsweredOffsetSec: Optional[int] = None
    lastAnsweredOffsetSec: Optional[int] = None
    wasMarkedForReview: Optional[bool] = None
    activeTimeSeconds: Optional[float] = None
    attemptHiddenTimeSeconds: Optional[float] = None
    subjectMovement: Optional[List[SubjectMovementEntrySchema]] = None

class SubjectScoreSchema(BaseModel):
    subjectName: str
    attempted: int
    correct: int
    incorrect: int
    score: float
    maxScore: float
    accuracy: float

class TestAttemptSchema(BaseModel):
    id: str
    testId: str
    testTitle: str
    testType: Optional[str] = None
    examId: str
    isCbtMode: Optional[bool] = True
    submissionType: Optional[str] = None
    isQualifying: Optional[bool] = False
    markingScheme: Optional[Dict[str, Any]] = None
    startedAt: str
    submittedAt: str
    plannedDurationSeconds: Optional[int] = 0
    durationSeconds: int
    activeTimeSeconds: Optional[float] = 0.0
    hiddenTimeSeconds: Optional[float] = 0.0
    totalQuestions: int
    attemptedCount: int
    correctCount: int
    incorrectCount: int
    unattemptedCount: int
    markedForReviewCount: int
    totalScore: float
    maxScore: float
    accuracyPercentage: float
    responses: Dict[str, QuestionResponseSchema]
    subjectWiseScore: Dict[str, SubjectScoreSchema]

class SubmitAttemptRequest(BaseModel):
    force: bool = False
    submissionType: Literal["MANUAL", "TIMER_EXPIRY", "VIOLATION_AUTO_SUBMIT"] = "MANUAL"
    activeTimeSeconds: Optional[float] = None
    hiddenTimeSeconds: Optional[float] = None
    subjectMovement: Optional[List[SubjectMovementEntrySchema]] = None
    responses: Optional[Dict[str, QuestionResponseSchema]] = None

# ----------------- Documents -----------------

class ExtractedChapterSchema(BaseModel):
    id: str
    name: str
    topicCount: int
    keyConcepts: List[str]
    estimatedQuestions: int

class ExtractedTopicSchema(BaseModel):
    id: str
    chapterId: str
    name: str
    pageNumber: int = 1

class DocumentChunkSchema(BaseModel):
    id: str
    documentId: str
    chapterTitle: str = ""
    topicName: str = ""
    pageNumber: int = 1
    chunkIndex: int = 0
    text: str
    isMcqBlock: bool = False

class UploadedDocumentSchema(BaseModel):
    id: str
    title: str
    fileName: str
    fileSize: str
    fileSizeBytes: int
    uploadedAt: str
    status: str
    processingProgress: int
    examId: str
    subjectId: str
    canonicalSubjectId: str = "physics"
    subjectName: str = "Physics"
    compatibleExamIds: List[str] = Field(default_factory=list)
    sha256Hash: Optional[str] = None
    pageCount: int = 0
    ocrUsed: bool = False
    errorMessage: Optional[str] = None
    chunkCount: int = 0
    extractedChapters: List[ExtractedChapterSchema]
    extractedTopics: List[ExtractedTopicSchema] = Field(default_factory=list)
    sourceNotes: Optional[str] = None
    isDemoSample: Optional[bool] = False

# ----------------- Bookmarks, Notebooks & Formulas -----------------

class NotebookSchema(BaseModel):
    id: str
    title: str
    description: str
    color: str
    itemCount: int
    createdAt: str

class NotebookCreateRequest(BaseModel):
    title: str
    description: str = ""
    color: str = "#3b82f6"

class BookmarkItemSchema(BaseModel):
    id: str
    questionId: str
    question: Optional[QuestionItemSchema] = None
    notebookId: str
    savedAt: str
    notes: Optional[str] = None

class BookmarkCreateRequest(BaseModel):
    questionId: str
    notebookId: str
    notes: Optional[str] = None

class FormulaCardSchema(BaseModel):
    id: str
    name: str
    formulaLatex: str
    explanation: str
    variableDefinitions: List[Dict[str, str]]
    subjectId: str
    chapterId: str
    topicId: str
    relatedQuestionIds: List[str]
    isBookmarked: Optional[bool] = False

# ----------------- AI Mentor & References -----------------

class ChatMessageSchema(BaseModel):
    id: str
    sender: str
    content: str
    timestamp: str
    suggestedPrompts: Optional[List[str]] = None
    suggestedActions: Optional[List[Dict[str, str]]] = None

class SendMessageRequest(BaseModel):
    content: str

class ExamReferenceSchema(BaseModel):
    id: str
    title: str
    examId: str
    year: int
    sourceOrganization: str
    sourceType: str
    officialUrl: str
    verifiedDate: str
    subjectId: Optional[str] = None
    chapterId: Optional[str] = None
    description: str
    isOfficial: bool

# ----------------- Analytics -----------------

class DashboardOverviewSchema(BaseModel):
    testsAttemptedCount: int
    totalScoreEarned: float
    totalMaxScore: float
    overallAccuracy: float
    averagePercentage: float
    totalAttempted: int
    totalCorrect: int
    dailyGoalQuestions: int
    dailyCompletedQuestions: int
    preparationStage: str
    recentAttempts: List[TestAttemptSchema]
