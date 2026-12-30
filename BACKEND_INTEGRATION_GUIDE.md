# BACKEND_INTEGRATION_GUIDE

This guide explains how a new frontend (or any HTTP client) integrates
with the ShikshaSetu AI backend. It documents the architecture, setup,
environment, API contracts (see [API_REFERENCE.md](API_REFERENCE.md)),
session/document lifecycle, error handling, deployment/CORS, and
troubleshooting.

Supporting documents:

- [API_REFERENCE.md](API_REFERENCE.md) — complete HTTP API contract.
- [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) — setup instructions.
- `backend/.env.example` — environment template.

## A. Architecture overview

The backend is a FastAPI application (entry point: `app.main:app`).
It is independent of any frontend: all integration happens over HTTP.
The temporary React frontend is not required to use the backend.

### A.1 How the frontend talks to the backend

The frontend calls the FastAPI app over HTTP (default base URL
`http://127.0.0.1:8000`). CORS is enabled with the origins configured
in `CLIENT_ORIGINS` (default `http://localhost:5173,
http://127.0.0.1:5173`). The backend holds all credentials (Gemini,
database, storage) and must not expose them to the frontend.

### A.2 How the backend talks to external services

- **Gemini (google-genai):** LLM calls for tutor answers, lessons,
  quizzes, relearning material, concept explanations, and the embedder
  (`GEMINI_EMBED_MODEL`). Model names are configurable via
  `GEMINI_TUTOR_MODEL`, `GEMINI_HELPER_MODEL`, `GEMINI_SMART_MODEL`,
  `GEMINI_FALLBACK_MODEL`, `GEMINI_EMBED_MODEL`.
- **PostgreSQL / Supabase:** all persistence goes through an async
  SQLAlchemy engine (`app/db.py`), configured from `DATABASE_URL`
  (asyncpg driver).
- **pgvector:** document chunk embeddings are stored in the
  `ai_document_chunks` table (pgvector extension).
- **MinIO or local disk:** uploaded PDF binaries (`STORAGE_DRIVER=local`
  by default; `minio` selects S3-compatible storage).

### A.3 Responsibilities of major backend modules

- `app.main` — FastAPI app, CORS, lifespan (DB init), `/api/health`.
- `app.routes.*` — HTTP routers (pdfs, lessons, sessions, tutor,
  quizzes, adaptive, progress).
- `app.schemas.*`, `ai/*/schemas.py` — Pydantic request/response models.
- `app.services.*` — business logic (pdf storage/reading/search,
  session/message handling, LLM provider factory, RAG, study service).
- `ai.*` — AI domain services: ingestion/chunking/embeddings/vector
  store (`ai.ingestion`, `ai.chunking`, `ai.embeddings`, `ai.vector`),
  lessons (`ai.lessons`), tutor (`ai.tutor`), quizzes
  (`ai.quizzes`), adaptive learning (`ai.adaptive`), memory
  (`ai.memory`), dual-signal confusion detection
  (`ai.adaptive.dual_signal`).
- `alembic/` — schema migrations (production).

## B. Installation and setup

See [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) for exact commands.
In short: create a venv, `pip install -r requirements.txt`,
`cp .env.example .env`, set `DATABASE_URL` and `GEMINI_API_KEY`,
(optionally) `alembic upgrade head`, then
`uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8000`.

## C. Environment configuration

Copy `backend/.env.example` to `backend/.env` (see
[ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) for a full table).

Required variables:

- `GEMINI_API_KEY` — your own Gemini API key.
- `DATABASE_URL` — PostgreSQL/Supabase asyncpg URL, e.g.
  `postgresql+asyncpg://user:password@localhost:5432/db`.

Optional variables (safe placeholders/defaults in `.env.example`):

- Gemini model overrides: `GEMINI_TUTOR_MODEL`, `GEMINI_HELPER_MODEL`,
  `GEMINI_SMART_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_MODEL_ID`,
  `GEMINI_EMBED_MODEL`; request behaviour: `GEMINI_TIMEOUT_SECONDS`,
  `GEMINI_MAX_RETRIES`.
- Embeddings: `EMBEDDING_MODEL_ID`, `AI_DEVICE`, `AI_TOP_K`.
- PDF processing / chunking: `MAX_PDF_SIZE_MB`, `MAX_PDF_PAGES`,
  `CHUNK_SIZE`, `CHUNK_OVERLAP`.
- CORS: `CLIENT_ORIGINS` (comma-separated allowed frontend origins).
- Storage: `STORAGE_DRIVER` (`local` | `minio`), `UPLOAD_DIR` (local disk
  directory), `MINIO_ENDPOINT`, `MINIO_BUCKET`, `MINIO_ACCESS_KEY`,
  `MINIO_SECRET_KEY`, `MINIO_REGION` (only when `STORAGE_DRIVER=minio`).
- Speech/TTS: `SARVAM_API_KEY` (optional; not used by active routes).
- Legacy: `DATABASE_PATH` (not used at runtime).

Frontend: `VITE_API_URL` (see `frontend/.env.example`). Never put API keys
in frontend variables. Never commit `.env`; the backend loads
`backend/.env` automatically.

## D. API integration reference

Complete endpoint documentation: [API_REFERENCE.md](API_REFERENCE.md).

## E. Frontend integration examples

Base URL (configurable per deployment):

```js
const BASE = "http://127.0.0.1:8000";
```

### Upload a PDF

```js
const form = new FormData();
form.append("file", fileInput.files[0]);
form.append("learner_id", "default");
await fetch(`${BASE}/api/pdfs/upload`, { method: "POST", body: form });
```

### Poll PDF processing status

```js
const pdfs = await (await fetch(`${BASE}/api/pdfs?learner_id=default`)).json();
// pick the pdf with processing_status !== "completed", then:
const detail = await (await fetch(`${BASE}/api/pdfs/${pdfId}`)).json();
```

### Retrieve the document ID

The PDF detail includes `document_id` once AI ingestion completed
(derived document id for the PDF). Session detail includes `pdf_id`
when the session is bound to a PDF.

### Generate a lesson

```js
const res = await fetch(`${BASE}/api/lessons`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ document_id: docId, language: "en", level: "beginner" }),
});
const lesson = await res.json(); // lesson_id, title, sections, examples, key_points, glossary, summary, source_references
```

### Ask the tutor a question

```js
const res = await fetch(`${BASE}/api/tutor/questions`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ session_id, document_id, question: "What is a lever?" }),
});
const { answer, source_references, follow_up_question } = await res.json();
```

### Retrieve conversation history or summary

```js
const sess = await (await fetch(`${BASE}/api/sessions/${sessionId}`)).json();
// sess.summary_json (object), sess.messages[] (MessageOut[]), sess.pace?
```

### Generate and submit a quiz

```js
const quiz = await (await fetch(`${BASE}/api/quizzes`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ session_id, document_id, question_count: 5 }),
})).json();
// quiz.questions[]: [{question_id, question, options[], difficulty}]
const submit = await fetch(`${BASE}/api/quizzes/${quiz.quiz_id}/submit`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    quiz_id: quiz.quiz_id,
    session_id,
    document_id,
    answers: quiz.questions.map((q, i) => ({
      question_id: q.question_id,
      selected_option_id: q.options[i], // replace with the student's selection
    })),
  }),
});
```

### Retrieve weak concepts

```js
const weak = await (await fetch(
  `${BASE}/api/adaptive/weak-concepts?session_id=${encodeURIComponent(sessionId)}&document_id=${encodeURIComponent(documentId)}`,
)).json();
// weak.weak_concepts[]: concept_id, concept_title, status, recent_accuracy, total_attempts, priority, ...
```

### Trigger relearning and targeted quizzes

```js
// Relearning for a concept
await fetch(`${BASE}/api/adaptive/relearn`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ session_id, document_id, concept_id: "lever_classes" }),
});

// Targeted quiz for given concept ids
await fetch(`${BASE}/api/adaptive/targeted-quiz`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ session_id, document_id, concept_ids: ["lever_classes"] }),
});
```

### Display progress

```js
const progress = await (await fetch(`${BASE}/api/progress?learner_id=default`)).json();
// progress.topics[]
```

## F. Session and document lifecycle

- **Sessions** are created via `POST /api/sessions` with an optional
  `pdf_id` binding. Session ids are opaque hex strings.
- **PDFs** are uploaded via `POST /api/pdfs/upload`. The PDF gets an
  `id` (hex string). If the upload specifies a `session_id`, the
  session is bound to that PDF.
- **Document identity:** for AI features, the canonical document id is
  the `documents.document_id` value (a hex uuid). The reliable
  mapping is `documents.session_id = sessions.id`; `sessions.pdf_id`
  is a different id space (the pdf id). Frontend code should use the
  `document_id` returned in quiz/weak-concepts/analyze responses, and
  the `pdf_id`/`session_id` for PDF and session operations.
- **Quiz history, tutor memory and adaptive learning are scoped** to
  the document (for adaptive endpoints, pass both `session_id` and
  `document_id`). Switching documents (selecting another PDF/session)
  shows that document's own data only.
- **New conversation:** `POST /api/sessions` creates a fresh session
  (optionally bound to a PDF); messages accumulate in the session;
  the memory-mode summary is updated from the messages.
- **Limitations:** there is no authentication; all endpoints are
  effectively single-tenant (learner id defaults to `"default"`).
  Session isolation between different learners is by `learner_id`.

## G. Error handling

Common error shapes:

- Validation (422): `{"detail": [{"type": "missing", "loc": ["body", "content"], "msg": "..."}]}`.
- HTTP errors: `{"detail": "message"}`.
- Domain/LLM errors may surface as 400/409/500 with a `detail` string.

Handle:

- Invalid PDFs (unreadable): upload succeeds but processing_status
  becomes `failed`; check `GET /api/pdfs/{pdf_id}`.
- Scanned PDFs requiring OCR: the current extractor is text-based;
  scanned (image-only) PDFs may extract no text (chunks may be empty).
- Processing failures: poll the PDF detail; status `failed`.
- Missing documents/sessions: `404 {"detail": "..."}`.
- Gemini quota limits / authentication failures: surfaced as 5xx/503
  with a logged error (LLMNotConfiguredError → 503).
- Network timeouts: the frontend should use fetch timeouts/abort
  controllers.
- Insufficient quiz attempts for adaptive analysis: endpoints return
  `insufficient_data` status/fields rather than inventing data.

## H. Deployment and CORS

- CORS: `app.main` adds `CORSMiddleware` with `allow_origins=settings.CLIENT_ORIGINS`, `allow_credentials=True`, all methods/headers allowed.
- Configure `CLIENT_ORIGINS` in `backend/.env` for your frontend origin(s).
- Keep API keys (Gemini, MinIO, SupABASE) exclusively on the backend.
- Local dev: backend on `127.0.0.1:8000`, frontend dev server on
  `http://localhost:5173`.
- Production: set `DATABASE_URL` to the production Supabase/Postgres
  URL, keep `GEMINI_API_KEY` in the backend environment, and set
  `CLIENT_ORIGINS` to the production frontend origin(s).

## I. Troubleshooting

- `DATABASE_URL is not configured` — set `DATABASE_URL` in
  `backend/.env`.
- No tables: run `alembic upgrade head` (or restart the app to trigger
  `init_db()` create-all in local dev).
- `uvicorn` cannot import `app.main` — run from the `backend` directory
  or pass `--app-dir .`.
- Endpoints return 422 on missing fields — check required fields in
  API_REFERENCE.md.
- 404 on ids — verify the id (session id, pdf id, document id) from
  the corresponding list/detail endpoints.
- Gemini calls fail — check `GEMINI_API_KEY` and model env overrides.

## Handoff summary

1. **Files created or modified**
   - Created: `BACKEND_INTEGRATION_GUIDE.md`, `API_REFERENCE.md`,
     `ENVIRONMENT_SETUP.md`, `backend/.env.example` (rewritten complete
     and safe).
   - Modified: none to backend code (this round was documentation and
     audit only).
2. **Backend architecture summary**
   - FastAPI app (`app.main:app`) with CORS; routers for pdfs, lessons,
     sessions, tutor, quizzes, adaptive, progress; `/api/health`.
   - Async SQLAlchemy (PostgreSQL/Supabase via `DATABASE_URL`) with
     Alembic migrations (4 versions) plus dev-time `create_all`.
   - Gemini (google-genai) for tutor/lesson/quiz/relearning/
     explanation/embedding-model calls; pgvector for chunk embeddings;
     MinIO or local disk for PDF binaries.
3. **Total endpoints documented**
   - 24 API endpoints (see `API_REFERENCE.md` summary table) plus
     `/openapi.json`, `/docs`, `/redoc`.
4. **Setup instructions verified**
   - Backend import check (`from app.main import app`) passed.
   - Route registration check listed all 24 API endpoints.
   - Alembic configuration present (4 migration versions).
   - Existing backend regression tests: 121 passed / 0 failed.
   - Frontend production build: succeeded (pre-existing chunk-size
     warnings only).
   - OpenAPI schema generation check: `GET /openapi.json` returned a
     valid OpenAPI 3.1 schema.
5. **Environment variables required**
   - Required: `DATABASE_URL`, `GEMINI_API_KEY`.
   - Optional (all with safe placeholders in `backend/.env.example`):
     `GEMINI_TUTOR_MODEL`, `GEMINI_HELPER_MODEL`, `GEMINI_SMART_MODEL`,
     `GEMINI_FALLBACK_MODEL`, `GEMINI_EMBED_MODEL`, `CLIENT_ORIGINS`,
     `SARVAM_API_KEY`, `STORAGE_DRIVER`, `MINIO_ENDPOINT`,
     `MINIO_BUCKET`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`,
     `MINIO_REGION`, `DATABASE_PATH`, `UPLOAD_DIR`.
6. **Frontend integration dependencies**
   - HTTP client (fetch/XMLHttpRequest) calling the FastAPI base URL.
   - Multipart upload for PDFs; JSON for everything else.
   - No React dependency on the backend; the backend does not import
     any React module.
7. **Remaining frontend/backend coupling**
   - The backend has no authentication; all requests are effectively
     single-tenant (learner id defaults to `"default"`).
   - Session/document identity rules are documented in the guide
     (`documents.session_id = sessions.id`; canonical document id is
     `documents.document_id`).
   - The temporary React frontend remains the only known consumer, but
     nothing in the backend depends on it.
8. **Known limitations**
   - No authentication; learner isolation is by `learner_id`.
   - PDF ingestion is text-extraction based (scanned PDFs may yield no
     text).
   - Legacy `chunks` rows contain concatenated multi-vector data
     (pre-existing).
   - Duplicate question texts remain in the DB from before the
     duplicate-check feature was added (history preserved).
9. **Another developer can integrate the backend without depending on
   the temporary frontend**
   Yes. The backend is a standalone FastAPI service; all contracts
   are in `API_REFERENCE.md`, setup in `ENVIRONMENT_SETUP.md`, and
   environment variables in `backend/.env.example`.
