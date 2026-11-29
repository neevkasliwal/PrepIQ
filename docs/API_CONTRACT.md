# PrepIQ — Unified REST API Contract & Specification

## 1. Overview & Architecture

PrepIQ is an AI-powered Computer-Based Testing (CBT) and examination intelligence platform supporting national competitive examinations (JEE Main, JEE Advanced, COMEDK, MHT-CET, GATE, NEET UG). 

This document defines the formal shared API contracts between the FastAPI backend and Next.js 14 frontend.

### Standard Configuration
- **Backend Base URL**: `http://localhost:8000/api` (configurable via `NEXT_PUBLIC_API_BASE_URL`)
- **API Spec**: OpenAPI 3.1 / FastAPI Swagger at `/docs`
- **Protocol**: HTTP/1.1 & HTTP/2, RESTful JSON
- **Authentication**: Bearer JWT (`Authorization: Bearer <token>`)
- **Timestamps**: ISO 8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`)
- **IDs**: UUIDv4 strings or deterministic slugs (e.g., `jee-main`, `sub-phy`, `chap-lom`)

---

## 2. Global Error & Response Envelopes

### Success Response Envelope (Optional Wrapping)
```json
{
  "data": { ... },
  "message": "Operation completed successfully"
}
```

### Standard Error Response (HTTP 4xx / 5xx)
```json
{
  "error": {
    "code": "VALIDATION_ERROR | UNAUTHORIZED | NOT_FOUND | FORBIDDEN | ATTEMPT_FINALIZED",
    "message": "Human-readable explanation of what went wrong.",
    "details": {}
  }
}
```

---

## 3. Frontend Integration Inventory & Route Mappings

| Feature | Frontend File / Hook | Backend Endpoint | Method |
|---|---|---|---|
| **Health Check** | System monitor | `/health`, `/api/health` | GET |
| **User Register** | `app/register/page.tsx` | `/api/auth/register` | POST |
| **User Login** | `app/login/page.tsx` | `/api/auth/login` | POST |
| **User Profile** | `store/useAppStore.ts` | `/api/users/me` | GET, PATCH |
| **Dashboard Overview** | `app/dashboard/page.tsx` | `/api/dashboard/overview` | GET |
| **Exam Configurations** | `mocks/examConfigurations.ts` | `/api/exams`, `/api/exams/{id}/config` | GET |
| **Subjects & Chapters** | `app/pyqs/page.tsx`, `app/tests/page.tsx` | `/api/exams/{id}/subjects`, `/api/chapters` | GET |
| **Document Upload** | `app/library/page.tsx` | `/api/documents/upload` | POST (multipart) |
| **Document List & Status**| `app/library/page.tsx` | `/api/documents`, `/api/documents/{id}/status` | GET |
| **Document Deletion** | `app/library/page.tsx` | `/api/documents/{id}` | DELETE |
| **PYQ Retrieval & Search**| `app/pyqs/page.tsx` | `/api/pyqs`, `/api/pyqs/{id}` | GET |
| **PYQ Papers** | `app/tests/page.tsx` | `/api/pyqs/papers` | GET |
| **Question Generation** | `app/generate/page.tsx` | `/api/questions/generate` | POST |
| **PYQ Variations** | `app/pyqs/page.tsx` | `/api/questions/{id}/variations` | POST |
| **Custom Tests** | `app/tests/page.tsx` | `/api/tests` | GET, POST |
| **CBT Attempt Start** | `app/tests/cbt/[testId]` | `/api/tests/{test_id}/start` | POST |
| **CBT Questions (Protected)**| `app/tests/cbt/[testId]` | `/api/attempts/{attempt_id}/questions` | GET |
| **Save Answer Response** | `app/tests/cbt/[testId]` | `/api/attempts/{attempt_id}/responses/{q_id}` | PUT |
| **Submit CBT Attempt** | `app/tests/cbt/[testId]` | `/api/attempts/{attempt_id}/submit` | POST |
| **Attempt Review & Result**| `app/history/[attemptId]` | `/api/attempts/{attempt_id}/result`, `/review` | GET |
| **Analytics (Quizrr 8-Tab)**| `app/analytics/page.tsx` | `/api/analytics/overview`, `/api/analytics/breakdown` | GET |
| **Weak Area Diagnostics** | `app/weak-areas/page.tsx` | `/api/analytics/weak-areas` | GET |
| **Bookmarks & Notebooks** | `app/bookmarks/page.tsx` | `/api/bookmarks`, `/api/notebooks` | GET, POST, DELETE |
| **Formula Cards** | `app/formulas/page.tsx` | `/api/formulas` | GET |
| **AI Mentor Chat** | `app/mentor/page.tsx` | `/api/chat/sessions`, `/api/chat/messages` | GET, POST |
| **References & Syllabi** | `app/references/page.tsx` | `/api/references` | GET |

---

## 4. Detailed Endpoint Contracts

### 4.1 Authentication & Profile

#### `POST /api/auth/register`
- **Request Body**:
```json
{
  "name": "Aarav Sharma",
  "email": "aarav.sharma@prepiq.edu",
  "password": "SecurePassword123!",
  "targetExamId": "jee-main",
  "examYear": 2025,
  "targetScore": 260
}
```
- **Response (201 Created)**:
```json
{
  "user": {
    "id": "usr-12345",
    "name": "Aarav Sharma",
    "email": "aarav.sharma@prepiq.edu",
    "avatarUrl": "",
    "targetExamId": "jee-main",
    "examYear": 2025,
    "targetScore": 260,
    "preparationStage": "Advanced",
    "selectedSubjects": ["sub-phy", "sub-chem", "sub-math"],
    "joinedDate": "2024-01-15",
    "dailyGoalQuestions": 25,
    "dailyCompletedQuestions": 14
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

#### `POST /api/auth/login`
- **Request Body**:
```json
{
  "email": "aarav.sharma@prepiq.edu",
  "password": "SecurePassword123!"
}
```
- **Response (200 OK)**:
```json
{
  "user": { ... },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

#### `GET /api/users/me`
- **Headers**: `Authorization: Bearer <token>`
- **Response (200 OK)**: `UserProfile`

---

### 4.2 Examination System

#### `GET /api/exams`
- **Response (200 OK)**: Array of supported exam configurations.
```json
[
  {
    "id": "jee-main",
    "name": "JEE (Main) — Joint Entrance Examination",
    "abbreviation": "JEE Main",
    "currentYear": 2025,
    "conductingAuthority": "National Testing Agency (NTA)",
    "durationMinutes": 180,
    "totalMarks": 300,
    "totalQuestions": 90
  }
]
```

#### `GET /api/exams/{exam_id}/config`
- **Response (200 OK)**: Detailed `ExamConfiguration` with subjects, section structures, marking schemes (+4/-1, decimal places), instructions, and numerical tolerances.

#### `GET /api/chapters`
- **Query Parameters**:
  - `subjectId` (optional string)
  - `examId` (optional string)
- **Response (200 OK)**: Array of `Chapter` objects.

---

### 4.3 Previous Year Questions (PYQs) & Papers

#### `GET /api/pyqs`
- **Query Parameters**:
  - `examId` (string, required)
  - `subjectId` (string, optional)
  - `chapterId` (string, optional)
  - `year` (int, optional)
  - `difficulty` (`EASY` | `MEDIUM` | `HARD`, optional)
  - `search` (string, optional)
- **Response (200 OK)**:
```json
[
  {
    "id": "pyq-jee-2024-phy-01",
    "examId": "jee-main",
    "subjectId": "sub-phy",
    "chapterId": "chap-lom",
    "topicId": "top-friction",
    "questionType": "SINGLE_CORRECT",
    "difficulty": "MEDIUM",
    "statement": "A block of mass m = 5 kg rests on a rough inclined plane...",
    "statementLatex": "A block of mass $m = 5\\text{ kg}$ rests on a rough plane inclined at $\\theta = 30^\\circ$...",
    "options": [
      { "id": "opt-1", "index": 0, "label": "A", "text": "15 m/s", "isCorrect": false },
      { "id": "opt-2", "index": 1, "label": "B", "text": "24.5 N", "isCorrect": true }
    ],
    "correctOption": 1,
    "stepByStepSolution": [
      "Identify the resolved forces along and perpendicular to the incline.",
      "Calculate maximum static friction: $f_{s,\\max} = \\mu_s N = \\mu_s mg\\cos 30^\\circ$."
    ],
    "year": 2024,
    "sessionOrShift": "27 Jan Shift 1",
    "sourceReference": "NTA JEE Main 2024 (27 Jan Shift 1, Q.04)",
    "verificationStatus": "VERIFIED",
    "provenance": "ORIGINAL_PYQ"
  }
]
```

#### `GET /api/pyqs/papers`
- **Query Parameters**: `examId` (optional string)
- **Response (200 OK)**: Official question papers list with shift, question count, duration, and test ID.

---

### 4.4 Document Processing Pipeline

#### `POST /api/documents/upload`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `file`: PDF binary (validated size <= 50MB, MIME `application/pdf`)
  - `examId`: target examination
  - `subjectId`: target subject
- **Response (201 Created)**:
```json
{
  "id": "doc-uuid-123",
  "title": "Rotational_Mechanics_Notes",
  "fileName": "Rotational_Mechanics_Notes.pdf",
  "fileSize": "4.2 MB",
  "fileSizeBytes": 4404019,
  "uploadedAt": "2024-11-29T10:00:00.000Z",
  "status": "PROCESSING",
  "processingProgress": 10,
  "examId": "jee-main",
  "subjectId": "sub-phy",
  "extractedChapters": []
}
```

#### `GET /api/documents/{document_id}/status`
- **Response (200 OK)**:
```json
{
  "id": "doc-uuid-123",
  "status": "COMPLETED",
  "processingProgress": 100,
  "extractedChapters": [
    {
      "id": "chap-rot-01",
      "name": "Rotational Dynamics & Moment of Inertia",
      "topicCount": 5,
      "keyConcepts": ["Parallel Axis Theorem", "Rolling Without Slipping"],
      "estimatedQuestions": 28
    }
  ]
}
```

---

### 4.5 AI Question Generation & Variations

#### `POST /api/questions/generate`
- **Request Body**:
```json
{
  "examId": "jee-main",
  "subjectId": "sub-phy",
  "chapterId": "chap-lom",
  "topicId": "top-friction",
  "difficulty": "MEDIUM",
  "count": 5,
  "sourceDocumentId": null,
  "parentPyqId": null,
  "generationMode": "TOPIC_WISE"
}
```
- **Response (200 OK)**: Array of generated, schema-validated, mathematical-consistency checked `QuestionItem`s.

#### `POST /api/questions/{question_id}/variations`
- **Request Body**:
```json
{
  "count": 3,
  "variationType": "NUMERICAL_PARAMETER_MUTATION | CONCEPTUAL_EXPANSION"
}
```
- **Response (200 OK)**: Generated variations maintaining parent provenance link `parentPyqId`.

---

### 4.6 CBT Engine & Scoring Security

#### `POST /api/tests/{test_id}/start`
- **Request Body**: `{}`
- **Response (201 Created)**:
```json
{
  "attemptId": "att-uuid-456",
  "testId": "test-jee-2024-01",
  "startedAt": "2024-11-29T10:30:00.000Z",
  "durationMinutes": 180,
  "totalQuestions": 75
}
```

#### `GET /api/attempts/{attempt_id}/questions`
> **CRITICAL SECURITY RULE**: The test-taking endpoint explicitly strips `correctOption`, `correctOptions`, `numericalAnswer`, `stepByStepSolution`, and `explanationLatex` to prevent client-side answer inspection!
- **Response (200 OK)**:
```json
[
  {
    "id": "q-1",
    "questionType": "SINGLE_CORRECT",
    "statement": "A particle of mass m...",
    "statementLatex": "A particle of mass $m$...",
    "options": [
      { "id": "opt-1", "index": 0, "label": "A", "text": "10 m/s" },
      { "id": "opt-2", "index": 1, "label": "B", "text": "20 m/s" }
    ],
    "subjectId": "sub-phy",
    "chapterId": "chap-kinematics"
  }
]
```

#### `PUT /api/attempts/{attempt_id}/responses/{question_id}`
- **Request Body**:
```json
{
  "state": "ANSWERED",
  "selectedOption": 1,
  "selectedOptions": null,
  "numericalInput": null,
  "timeSpentSeconds": 45
}
```
- **Response (200 OK)**: `{ "status": "saved" }`

#### `POST /api/attempts/{attempt_id}/submit`
> Backend evaluates answers against official marking rules (+4/-1, Section B optional quotas, numerical float tolerance +/- 0.05).
- **Request Body**: `{ "force": false }`
- **Response (200 OK)**: Complete `TestAttempt` object with final calculated score, accuracy, sectional scores, and response records.

#### `GET /api/attempts/{attempt_id}/review`
- **Response (200 OK)**: Full post-submission review containing complete explanations, step-by-step solutions, student selected answers, correctness flags, and time metrics.

---

### 4.7 Analytics & MathonGo Quizrr Benchmark

#### `GET /api/analytics/overview`
- **Response (200 OK)**: High-level metrics (tests attempted, average score, percentile projection, accuracy, daily activity).

#### `GET /api/analytics/quizrr-demo`
- **Response (200 OK)**: Full 8-tab dataset (Overview, Performance, Time, Attempt, Difficulty, Movement, Journey, Questions, Mistakes).

#### `GET /api/analytics/weak-areas`
- **Response (200 OK)**: Identified weak chapters, repeated mistake patterns, and targeted remedial action plans.

---

### 4.8 Bookmarks, Formulas, Chat & References

- `GET /api/bookmarks`, `POST /api/bookmarks`, `DELETE /api/bookmarks/{id}`
- `GET /api/notebooks`, `POST /api/notebooks`, `PATCH /api/notebooks/{id}`
- `GET /api/formulas` (search and filter by subject, chapter, topic)
- `POST /api/chat/messages` (Contextual AI Mentor RAG assistant returning response, citations, suggested follow-up prompts)
- `GET /api/references` (Official syllabi, NTA bulletins, verified portals)
