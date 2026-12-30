# ShikshaSetu AI

Accessible AI-powered learning platform: upload a study PDF, get simplified
lessons, ask a grounded tutor, take quizzes, and follow adaptive,
weak-concept-driven practice.

> Hackathon context: AnitaB.org India Hackathon — Problem Statement 2:
> Accessible Learning.

## What it does

- **PDF study library** — upload PDFs (text extraction, page reading,
  in-PDF search, chunk embeddings for retrieval).
- **Personalised lessons** — document-grounded lessons with sections,
  examples, key points, glossary, and source references.
- **RAG tutor** — ask questions about the selected document; answers use
  the document context and session memory.
- **Quizzes** — generate document-grounded multiple-choice quizzes and get
  deterministic evaluation (per-question correctness, explanations, source
  references, concept ids).
- **Adaptive learning** — weak-concept analysis (quiz performance +
  tutor confusion signals), relearning material, targeted quizzes,
  improvement tracking, and progress overview.

## Main features

| Feature | Description |
| --- | --- |
| PDF upload + status | Async upload; ingestion runs in the background (`processing_status`: completed/failed) |
| Lesson generation | Multilingual, level-aware lessons with source references |
| Grounded tutor | RAG answer with citations; memory or stateless mode |
| Quiz generation + evaluation | Deterministic evaluation; variant quiz ids on repeats |
| Weak concepts / relearning | Dual-signal analysis; targeted practice |
| Improvement tracking / progress | Per-concept improvement and learner progress |
| Multilingual UI | English / Hindi (Hinglish) responses from the tutor and AI features |

## Technology stack

- **Frontend:** React 19, Vite 6, Tailwind CSS 4, react-pdf, react-markdown,
  Mermaid, lucide-react.
- **Backend:** FastAPI, Uvicorn, SQLAlchemy 2 (async), Pydantic v2,
  python-multipart, PyMuPDF (PDF text extraction), FSRS (spaced repetition).
- **Database:** PostgreSQL / Supabase with **pgvector** for chunk
  embeddings; Alembic migrations.
- **AI:** Google Gemini (google-genai) for tutor, lessons, quizzes,
  explanations, and the embedding call; local sentence-transformers model
  (`intfloat/multilingual-e5-small`) for chunk embeddings.
- **Storage:** local disk (default) or MinIO (S3-compatible).

## High-level architecture

```
React frontend (Vite)
        │  HTTP/JSON (VITE_API_URL)
        ▼
FastAPI backend (app.main:app)
  ├─ /api/pdfs, /api/lessons, /api/sessions, /api/tutor, /api/quizzes,
  │  /api/adaptive, /api/progress, /api/health
  ├─ Gemini API (google-genai)        — tutor, lessons, quizzes, explanations
  ├─ PostgreSQL + pgvector (async)     — persistence + vector retrieval
  ├─ Local embedding model             — document chunk embeddings
  └─ Local storage / MinIO             — PDF binaries
```

## Project structure

```
ShikshaSetu-AI-main/
├── README.md
├── ENVIRONMENT_SETUP.md
├── API_REFERENCE.md
├── BACKEND_INTEGRATION_GUIDE.md
├── backend/
│   ├── app/            # FastAPI app, routes, schemas, services, config
│   ├── ai/             # AI modules: ingestion, embeddings, vector, lessons,
│   │                   # tutor, quizzes, adaptive, memory
│   ├── alembic/        # database migrations
│   ├── tests/          # pytest suite (mocked, no real AI calls)
│   ├── scripts/        # maintenance scripts (e.g. backfill_summaries.py)
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/            # React pages, components, services
    ├── package.json
    └── .env.example
```

## Prerequisites

- Python 3.11+
- Node.js 20+ (for the frontend)
- PostgreSQL 15+ with the `pgvector` extension (local, Docker, or Supabase)
- A Google Gemini API key (each developer should obtain their own)
- (Optional) MinIO for S3-compatible PDF storage

## Installation and startup

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                # then edit .env with your credentials
# DATABASE_URL=postgresql+asyncpg://user:password@host:5432/database
# GEMINI_API_KEY=your_gemini_api_key_here

# Optional (production): apply migrations
# alembic upgrade head

uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8000
```

- API docs (interactive): http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/api/health

### Frontend

```bash
cd frontend
npm install
cp .env.example .env                # set VITE_API_URL if the backend URL differs
npm run dev                         # http://localhost:5173
```

### Tests

```bash
cd backend
python -m pytest -q
```

## Documentation

- [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) — full setup, environment
  variables and database access.
- [API_REFERENCE.md](API_REFERENCE.md) — complete HTTP API contract.
- [BACKEND_INTEGRATION_GUIDE.md](BACKEND_INTEGRATION_GUIDE.md) — how any
  frontend integrates with the backend.

## Team workflow

1. Pull the latest `main`.
2. Create a feature branch: `git checkout -b feat/<your-feature>`.
3. Commit and push your branch, then open a Pull Request into `main`.
