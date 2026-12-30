# ENVIRONMENT_SETUP

Complete local setup guide for the ShikshaSetu AI project (backend + frontend).
Each developer configures their own `.env` files from the `.env.example`
templates; **never commit `.env` files or real credentials**.

## 1. Prerequisites

- Python 3.11+
- Node.js 20+ (frontend)
- PostgreSQL 15+ with the `pgvector` extension (local, Docker, or Supabase)
- A Google Gemini API key (see section 3.1)
- (Optional) MinIO for S3-compatible PDF storage

## 2. Backend setup (from the repository root)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

cp .env.example .env                 # then fill in your own values
```

Minimum required values in `backend/.env`:

```
GEMINI_API_KEY=your_gemini_api_key_here
DATABASE_URL=your_postgresql_connection_url_here
```

### 3.1 Getting your own Gemini API key

1. Go to https://aistudio.google.com/apikey
2. Create an API key in your own Google account.
3. Paste it into `backend/.env` as `GEMINI_API_KEY=...`.

This key is **individual** — do not share it and do not commit it.

### 3.2 Getting a database

`DATABASE_URL` uses the asyncpg driver format:

```
postgresql+asyncpg://user:password@host:5432/database_name
```

Options:

- **Your own local PostgreSQL:** create a database and enable pgvector
  (`CREATE EXTENSION IF NOT EXISTS vector;`), then use
  `postgresql+asyncpg://postgres:postgres@localhost:5432/shikshasetu_ai`.
- **A team Supabase project:** ask the project admin for the
  connection string (never hardcode it in the repo). Use the
  "Session pooler" / direct connection string and switch the scheme to
  `postgresql+asyncpg://`.
- **Your own Supabase project:** create a project, copy its connection
  string into `DATABASE_URL` (change `postgres://` to `postgresql+asyncpg://`).

Supabase is **not** assumed to be available to every developer — any
PostgreSQL with pgvector works.

### 3.3 Database schema

- Local development: the FastAPI lifespan calls `init_db()` which creates
  the application tables automatically.
- Production / shared databases: apply Alembic migrations:

```bash
cd backend
alembic upgrade head
```

Migration versions live in `backend/alembic/versions/`.

### 3.4 Full environment variable reference

All variables are documented in `backend/.env.example`. Summary:

| Variable | Required | Purpose | Safe placeholder / default |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Gemini API key | `your_gemini_api_key_here` |
| `DATABASE_URL` | Yes | PostgreSQL/Supabase asyncpg URL | `your_postgresql_connection_url_here` |
| `GEMINI_TUTOR_MODEL` | No | Tutor model | `gemini-3.5-flash-lite` |
| `GEMINI_HELPER_MODEL` | No | Helper model | `gemini-3.5-flash-lite` |
| `GEMINI_SMART_MODEL` | No | Smart-tier model | `gemini-3.5-flash` |
| `GEMINI_FALLBACK_MODEL` | No | Fallback model | `gemini-3.1-flash-lite` |
| `GEMINI_MODEL_ID` | No | AI subsystem provider model | `gemini-3.8-flash` |
| `GEMINI_EMBED_MODEL` | No | Embedding model for RAG embedding call | `gemini-embedding-001` |
| `GEMINI_TIMEOUT_SECONDS` | No | Gemini request timeout | `30` |
| `GEMINI_MAX_RETRIES` | No | Gemini retry count | `2` |
| `CLIENT_ORIGINS` | No | Allowed CORS origins (comma-separated) | `http://localhost:5173,http://127.0.0.1:5173` |
| `EMBEDDING_MODEL_ID` | No | Local sentence-transformers model | `intfloat/multilingual-e5-small` |
| `AI_DEVICE` | No | Embedding device | `cpu` |
| `AI_TOP_K` | No | Retrieved chunks for RAG/quiz | `5` |
| `MAX_PDF_SIZE_MB` | No | Max PDF size | `15` |
| `MAX_PDF_PAGES` | No | Max PDF pages | `500` |
| `CHUNK_SIZE` | No | Chunk size | `500` |
| `CHUNK_OVERLAP` | No | Chunk overlap | `75` |
| `STORAGE_DRIVER` | No | `local` or `minio` | `local` |
| `UPLOAD_DIR` | No | Local upload directory | `data/uploads` |
| `MINIO_ENDPOINT` | No | MinIO endpoint (when `STORAGE_DRIVER=minio`) | `http://127.0.0.1:9000` |
| `MINIO_BUCKET` | No | MinIO bucket | `shikshasetu-pdfs` |
| `MINIO_ACCESS_KEY` | No | MinIO access key | `your_minio_access_key_here` |
| `MINIO_SECRET_KEY` | No | MinIO secret key | `your_minio_secret_key_here` |
| `MINIO_REGION` | No | MinIO region | `us-east-1` |
| `SARVAM_API_KEY` | No | Indian-language TTS/STT key (optional; not used by active routes) | empty |
| `DATABASE_PATH` | No | Legacy; not used at runtime | `data/shikshasetu.db` |

### 3.5 Start the backend

```bash
cd backend
uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8000
```

- Interactive API docs: http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/api/health

## 4. Frontend setup

```bash
cd frontend
npm install
cp .env.example .env
# set VITE_API_URL if your backend is not on http://localhost:8000
npm run dev
```

- `VITE_API_URL` is the only frontend environment variable (no secrets
  belong in frontend variables).
- Dev server: http://localhost:5173
- Production build: `npm run build` (output in `frontend/dist`).

## 5. Tests

```bash
cd backend
python -m pytest -q
```

The suite is fully mocked (no real Gemini calls).

## 6. Credentials: individual vs shared

- **Individual:** your own `GEMINI_API_KEY`. Each developer should create
  their own; never share or commit keys.
- **Shared infrastructure (with authorisation):** a team Supabase /
  PostgreSQL database. Use the connection string provided by the admin
  and keep it only in your local `.env`.
- **Never:** commit `.env`, API keys, passwords, or connection strings.
  `.gitignore` excludes `.env` files and `.env.*` (except `.env.example`).
