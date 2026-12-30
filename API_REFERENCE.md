# API_REFERENCE

Complete HTTP API contract for the ShikshaSetu AI backend (FastAPI, version 0.1.0).

- Base URL (local development): `http://127.0.0.1:8000`
- All JSON endpoints accept/return `application/json`.
- CORS is enabled (see `ENVIRONMENT_SETUP.md` and the deployment notes in `BACKEND_INTEGRATION_GUIDE.md`).
- The full machine-readable schema is available at `GET /openapi.json` (served by FastAPI when the app is running).

## Conventions

- Path and query parameters are listed per endpoint.
- `null` in query lists means the parameter is absent.
- Common HTTP errors: `422` (request validation, body `{"detail": [...]}`), `404` (`{"detail": "..."}`), `400`/`409` (domain errors, `{"detail": "..."}`), `413` (upload larger than 20 MB).
- Endpoints are synchronous unless documented otherwise (upload returns immediately; the AI ingestion of an uploaded PDF runs as a background task).

## Authentication and session requirements

- There is no authentication layer in this version. All endpoints are
  accessible without a token; sessions and learning data are separated by
  `learner_id` (defaults to `"default"`).
- Session-scoped endpoints require a `session_id` (path or body/query).
- Document-scoped AI endpoints require both `session_id` and
  `document_id` (the canonical document id returned by the AI responses,
  e.g. `QuizPublicOut.document_id`, `WeakConceptsResponse.document_id`).
- Use `POST /api/sessions` with an optional `pdf_id` to bind a new chat
  session to an uploaded PDF.

## Endpoint summary

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/pdfs/upload` | Upload a PDF (multipart) |
| GET | `/api/pdfs` | List PDFs for a learner |
| GET | `/api/pdfs/{pdf_id}` | Get one PDF detail |
| DELETE | `/api/pdfs/{pdf_id}` | Delete a PDF (cascades to derived records) |
| GET | `/api/pdfs/{pdf_id}/file` | Download the PDF file |
| GET | `/api/pdfs/{pdf_id}/pages/{page_num}` | Read one PDF page |
| GET | `/api/pdfs/{pdf_id}/search` | Search PDF chunk text |
| POST | `/api/pdfs/{pdf_id}/explain` | Explain a selected text on a page |
| POST | `/api/lessons` | Generate a lesson for a document |
| POST | `/api/sessions` | Create a session |
| GET | `/api/sessions` | List sessions (optional filters) |
| GET | `/api/sessions/{session_id}` | Get session detail (includes memory summary + messages) |
| PATCH | `/api/sessions/{session_id}` | Rename a session |
| DELETE | `/api/sessions/{session_id}` | Delete a session |
| POST | `/api/sessions/{session_id}/messages` | Send a message to the tutor (memory/stateless mode) |
| POST | `/api/tutor/questions` | Ask the RAG tutor a question about a document |
| POST | `/api/quizzes` | Generate a quiz for a document |
| POST | `/api/quizzes/{quiz_id}/submit` | Submit quiz answers and get deterministic evaluation |
| GET | `/api/adaptive/weak-concepts` | Identify weak concepts for a session/document |
| POST | `/api/adaptive/relearn` | Generate relearning material for a concept |
| POST | `/api/adaptive/targeted-quiz` | Generate a targeted quiz for given concept ids |
| GET | `/api/adaptive/improvement` | Track improvement for a concept |
| GET | `/api/adaptive/analyze` | Concept performance analysis for a session/document |
| GET | `/api/progress` | Learner progress overview |
| GET | `/api/health` | Health check |

---

## PDF Library (`/api/pdfs`)

### POST /api/pdfs/upload

- **Method:** POST
- **Path:** `/api/pdfs/upload`
- **Purpose:** Upload a PDF file. The PDF row is created immediately
  (`processing_status` starts as e.g. `queued`); AI ingestion (text
  extraction, chunking, embeddings, vector storage) runs in a background
  task and flips the status to `completed` or `failed`.
- **Form fields (multipart/form-data):**
  - `file` (required, max 20 MB) — the PDF binary.
  - `source_lang` (optional, default `"en"`)
  - `learner_id` (optional, default `"default"`)
  - `session_id` (optional, string)
- **Query parameters:** none.
- **Example request (multipart):**

```bash
curl -X POST http://127.0.0.1:8000/api/pdfs/upload \
  -F "file=@my-doc.pdf" \
  -F "source_lang=en" \
  -F "learner_id=default"
```

- **Example response (201):** the created PDF record, e.g.

```json
{
  "id": "71d0946927b2460690882d852da51536",
  "learner_id": "default",
  "title": "simple_machines_synthetic",
  "filename": "simple_machines_synthetic.pdf",
  "file_path": "/var/lib/shikshasetu/...",
  "page_count": 4,
  "source_lang": "en",
  "summary": "Simple Machines: Levers ...",
  "processing_status": "completed",
  "created_at": "2026-12-30T04:38:17.360908Z",
  "lesson_steps": []
}
```

- **Errors:** `422` (validation), `413` (file > 20 MB).
- **Async:** the response returns before ingestion finishes; poll
  `GET /api/pdfs/{pdf_id}` for `processing_status`.

### GET /api/pdfs

- **Query:** `learner_id` (optional, default `"default"`).
- **Response:** `{"pdfs": [ <pdf record> ]}`.

### GET /api/pdfs/{pdf_id}

- **Path params:** `pdf_id` (required, string).
- **Response:** single PDF record (`id`, `learner_id`, `title`, `filename`, `file_path`, `page_count`, `source_lang`, `summary`, `processing_status`, `created_at`, `lesson_steps`, `document_id` when ingested).

### DELETE /api/pdfs/{pdf_id}

- **Path params:** `pdf_id` (required).
- **Deletes the PDF row and cascades to derived records (session, messages, document, chunks, quizzes, etc.).

### GET /api/pdfs/{pdf_id}/file

- **Path params:** `pdf_id` (required).
- **Returns:** the stored PDF binary (`application/pdf`).

### GET /api/pdfs/{pdf_id}/pages/{page_num}

- **Path params:** `pdf_id` (required), `page_num` (required, integer).
- **Response:** `{"pdf_id": "...", "page_num": 1, "text": "..."}` (extracted text of that page).

### GET /api/pdfs/{pdf_id}/search

- **Path params:** `pdf_id` (required).
- **Query:** `q` (required, max length 200), `limit` (optional, default 5, min 1, max 20).
- **Response:** `{"pdf_id": "...", "query": "...", "results": [ {chunk_id, pdf_id, page_num, text, similarity?} ]}`.

### POST /api/pdfs/{pdf_id}/explain

- **Path params:** `pdf_id` (required).
- **Body (JSON):** `ExplainRequest` — `selected_text` (required), `page_num` (optional), `lang` (default `"hinglish"`), `reading_level` (default `"simple"`).
- **Response:** the explanation result produced by the explanation service (see `app/services/study_service.py::explain_selection` for the exact response shape).

## Lessons

### POST /api/lessons

- **Body (JSON):** `LessonRequest` — `document_id` (required), `language` (default `"en"`), `level` (default `"beginner"`), `learning_preference` (default `"text"`), `topic` (optional).
- **Response:** `LessonResponseOut`:
  - `lesson_id`, `document_id`, `language`, `level`, `learning_preference`, `title`, `introduction`, `sections` (`[{heading, explanation, page_numbers}]`), `examples` (list of strings), `key_points` (list of strings), `glossary` (`[{term, meaning, original_term?}]`), `summary`, `source_references` (`[{chunk_id, page_number}]`).

## Sessions

### POST /api/sessions

- **Body (JSON):** `SessionCreate` — `title` (default `"New Chat"`), `pdf_id` (optional), `learner_id` (default `"default"`).
- **Response (201):** `SessionOut` — `id`, `learner_id`, `title`, `pdf_id?`, `message_count`, `created_at`, `updated_at`.

### GET /api/sessions

- **Query:** `learner_id` (default `"default"`), `pdf_id` (optional filter).

### GET /api/sessions/{session_id}

- **Path params:** `session_id` (required).
- **Response:** `SessionDetailOut` — `id`, `learner_id`, `title`, `pdf_id?`, `message_count`, `created_at`, `updated_at`, `summary_json` (object with `topics_discussed`, `concepts_struggled`, `explanations_attempted`, `what_helped`, `recommended_next_step`, etc.), `pace?` (`{topic_id, score, pace, attempts, misconceptions[]}`), `messages[]` (`MessageOut`).

### PATCH /api/sessions/{session_id}

- **Path params:** `session_id` (required).
- **Body (JSON):** `SessionUpdate` — `title` (required).
- **Response:** `SessionOut` (renamed session).

### DELETE /api/sessions/{session_id}

- **Deletes the session and its messages (and, if the session was bound to a PDF, the derived document/quiz records).

### POST /api/sessions/{session_id}/messages

- **Path params:** `session_id` (required).
- **Body (JSON):** `MessageCreate` — `content` (required), `mode` (enum `memory` | `stateless`, default `"memory"`), `model_tier` (enum `fast` | `smart`, default `"fast"`).
- **Response:** `SendMessageResponse` — `session_id`, `session_title`, `user_message` (MessageOut), `assistant_message` (MessageOut), `citations` (`CitationOut[]`), optional `pace`, `mode`, `model_tier_used`.

`MessageOut`: `id`, `session_id`, `role` (`user` | `assistant`), `content`, `citations` (`CitationOut[]`), `created_at`.

## Tutor questions

### POST /api/tutor/questions

- **Body (JSON):** `TutorRequestSchema` — `session_id` (required), `document_id` (required), `question` (required), `language` (default `"en"`), `level` (default `"beginner"`), `learning_preference` (optional).
- **Response:** `TutorResponseOut` — `answer`, `language`, `source_references` (`SourceReferenceOut[]`: `chunk_id`, `page_number`), optional `follow_up_question`, optional `concept_check`.

## Quizzes

### POST /api/quizzes

- **Body (JSON):** `QuizRequest` — `session_id` (required), `document_id` (required), `language` (default `"en"`), `level` (default `"beginner"`), `question_count` (default 5), `topic` (optional), `concept_ids` (optional).
- **Response:** `QuizPublicOut` — `quiz_id`, `session_id`, `document_id`, `language`, `level`, `questions` (`QuizQuestionPublicOut[]`: `question_id`, `question`, `options` (list of strings), `difficulty`).

### POST /api/quizzes/{quiz_id}/submit

- **Path params:** `quiz_id` (required).
- **Body (JSON):** `QuizSubmitRequest` — `quiz_id` (required), `session_id` (required), `document_id` (required), `answers` (array of `QuizAnswerSubmit`: `question_id` (required), `selected_option_id` (required)).
- **Response:** `QuizEvaluationResultOut` — `attempt_id`, `quiz_id`, `session_id`, `document_id`, `total_questions`, `score`, `percentage`, `question_results` (`QuizQuestionResultOut[]`: `question_id`, `selected_option_id`, `is_correct`, `correct_option_id`, `concept_id`, `explanation`, `source_references[]`), `incorrect_concept_ids`, `created_at`.

## Adaptive

### GET /api/adaptive/weak-concepts

- **Query (all required):** `session_id`, `document_id`.
- **Response:** `WeakConceptsResponse` — `session_id`, `document_id`, `weak_concepts` (`WeakConceptOut[]`): `concept_id`, `concept_title`, `status`, `recent_accuracy`, `total_attempts`, `priority`, `tutor_signals`, `evidence[]`, `confidence`.

### POST /api/adaptive/relearn

- **Body (JSON):** `RelearnRequest` — `session_id` (required), `document_id` (required), `concept_id` (required), `language` (default `"en"`), `level` (default `"beginner"`), `learning_preference` (optional).
- **Response:** `RelearnResponse` — `concept_id`, `concept_title`, `explanation`, `analogy`, `worked_example`, `key_points[]`, `understanding_check`, `source_references[]`, optional `previous_explanation_summary`.

### POST /api/adaptive/targeted-quiz

- **Body (JSON):** `TargetedQuizRequest` — `session_id` (required), `document_id` (required), `concept_ids` (required, array of concept ids), `language` (default `"en"`), `level` (default `"beginner"`), `question_count` (optional).

### GET /api/adaptive/improvement

- **Query (all required):** `session_id`, `document_id`, `concept_id`.
- **Response:** `ImprovementTrackingOut` — `concept_id`, `attempts_before`, `attempts_after`, `previous_accuracy?`, `latest_accuracy?`, `improvement_note`, `status` (enum: `improved`, `declined`, `unchanged`, `insufficient_data`).

### GET /api/adaptive/analyze

- **Query (required):** `session_id`, `document_id`.
- **Response:** `ConceptAnalysisResponse` — `session_id`, `document_id`, `analyses` (`ConceptPerformanceAnalysisOut[]`): `session_id`, `document_id`, `concept_id`, `concept_title`, `total_attempts`, `correct_attempts`, `incorrect_attempts`, `accuracy`, `recent_attempts`, `recent_correct`, `recent_accuracy`, `status`, `most_recent_attempt_at?`.

## Progress

### GET /api/progress

- **Query:** `learner_id` (optional, default `"default"`).
- **Response:** `{learner_id, topics[]}`.

## Health

### GET /api/health

- **Response:** `{status: "ok", service: "shikshasetu-ai-backend", db_tables: <int>, gemini_configured: <bool>}`.
